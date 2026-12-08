import {
	applyNativeAttributes,
	applyNativeContainers,
	applyNativeMedia,
	applyNativePresentation,
	applyTableBorders,
	applyTableWidths,
	extractNativeNumbering,
	type NumberingRule,
	numberDocumentHtml,
	reportToolLoaded,
} from "@tp/tp-utilities";
import {
	findWebComponentDirectives,
	findWebComponentRoles,
} from "./extensions/web-component.js";
import type { LoadPyodide, PyodideInterface } from "./pyodide.types.js";
import { CONVERT_PYTHON } from "./python.js";

const DEFAULT_PYODIDE_VERSION = "v0.29.3";
const DEFAULT_INDEX_URL = `https://cdn.jsdelivr.net/pyodide/${DEFAULT_PYODIDE_VERSION}/full/`;
const DEFAULT_PYODIDE_URL = `${DEFAULT_INDEX_URL}pyodide.js`;

export interface TpRestructuredTextNode {
	type: string;
	attributes: Record<string, unknown>;
	source?: string;
	children?: TpRestructuredTextNode[];
}

export interface TpRestructuredTextResult {
	html: string;
	ast: TpRestructuredTextNode;
	doctest?: TpRestructuredTextDoctestResult;
}

export interface TpRestructuredTextDoctestBlockResult {
	index: number;
	attempted: number;
	passed: number;
	failed: number;
	output: string;
}

export interface TpRestructuredTextDoctestResult {
	attempted: number;
	passed: number;
	failed: number;
	blocks: TpRestructuredTextDoctestBlockResult[];
}

export interface TpRestructuredTextOptions {
	/** Document-local display equation numbering. A source directive overrides this default. */
	equationNumbering?: NumberingRule;
	/** Maximum initialization wait in milliseconds; defaults to 60 seconds. */
	initializationTimeout?: number;
	/** Maximum package-loading wait in milliseconds; defaults to 60 seconds. */
	packageTimeout?: number;
	pyodideUrl?: string;
	indexURL?: string;
	packages?: string[];
	settings?: Record<string, unknown>;
	webComponents?: boolean;
	doctest?: boolean;
}

let scriptPromise: Promise<void> | undefined;
let runtimePromise: Promise<PyodideInterface> | undefined;
let conversionQueue = Promise.resolve();
let packageRetry = 0;

/** Bound each script request so a stalled CDN cannot block the conversion queue forever. */
const SCRIPT_LOAD_TIMEOUT = 15_000;

function requestScript(url: string): Promise<void> {
	return new Promise((resolve, reject) => {
		const script = document.createElement("script");
		const finish = (error?: Error) => {
			clearTimeout(timer);
			script.removeEventListener("load", loaded);
			script.removeEventListener("error", failed);
			if (error) {
				script.remove();
				reject(error);
			} else resolve();
		};
		const loaded = () => finish();
		const failed = () =>
			finish(new Error(`Unable to load Pyodide from ${url}.`));
		const timer = setTimeout(
			() => finish(new Error(`Timed out loading Pyodide from ${url}.`)),
			SCRIPT_LOAD_TIMEOUT,
		);
		script.src = url;
		script.addEventListener("load", loaded);
		script.addEventListener("error", failed);
		document.head.append(script);
	});
}

function loadScript(url: string): Promise<void> {
	if (typeof document === "undefined") {
		return Promise.reject(new Error("Pyodide requires a browser document."));
	}
	if (window.loadPyodide !== undefined) return Promise.resolve();
	if (scriptPromise !== undefined) return scriptPromise;

	scriptPromise = requestScript(url)
		.catch(() => {
			// A late first response may already have installed the factory.
			if (window.loadPyodide !== undefined) return;
			// WebKit can coalesce a second script with the still-pending first request.
			const retryUrl = new URL(url, document.baseURI);
			retryUrl.searchParams.set("tp-retry", String(Date.now()));
			return requestScript(retryUrl.href);
		})
		.catch((error: unknown) => {
			scriptPromise = undefined;
			throw error;
		});
	return scriptPromise;
}

async function getRuntime(
	options: TpRestructuredTextOptions,
): Promise<PyodideInterface> {
	if (runtimePromise !== undefined) return runtimePromise;

	runtimePromise = (async () => {
		await loadScript(options.pyodideUrl ?? DEFAULT_PYODIDE_URL);
		const loadPyodide = window.loadPyodide as LoadPyodide | undefined;
		if (loadPyodide === undefined)
			throw new Error("Pyodide did not initialize.");
		const timeout = options.initializationTimeout ?? 60_000;
		if (!Number.isFinite(timeout) || timeout <= 0)
			throw new RangeError(
				"initializationTimeout must be a positive finite duration.",
			);
		const initializing = loadPyodide({
			indexURL: options.indexURL ?? DEFAULT_INDEX_URL,
		});
		// Pyodide 0.29.3 can log a WASM network error without settling initialization.
		// Do not retain that pending promise as the shared runtime indefinitely.
		const runtime = await new Promise<PyodideInterface>((resolve, reject) => {
			const timer = setTimeout(
				() =>
					reject(
						new Error(
							`Pyodide initialization timed out after ${timeout} ms. Check the connection and retry the conversion.`,
						),
					),
				timeout,
			);
			initializing.then(
				(value) => {
					clearTimeout(timer);
					resolve(value);
				},
				(error) => {
					clearTimeout(timer);
					reject(error);
				},
			);
		});
		reportToolLoaded("pyodide", "Pyodide", runtime.version);
		return runtime;
	})().catch((error: unknown) => {
		// A transient initialization failure must not poison subsequent conversions.
		runtimePromise = undefined;
		throw error;
	});

	return runtimePromise;
}

/** Fetch retry archives independently of a still-pending browser request. */
async function loadRequiredPackages(
	runtime: PyodideInterface,
	options: TpRestructuredTextOptions,
	controller: AbortController,
): Promise<void> {
	const signal = controller.signal;
	const required = ["docutils", "pygments"];
	if (packageRetry === 0 || runtime.lockfile === undefined) {
		await runtime.loadPackage([...required, ...(options.packages ?? [])]);
		return;
	}
	const installed = new Set(
		Object.keys(runtime.loadedPackages ?? {}).map((name) => name.toLowerCase()),
	);
	const urls: string[] = [];
	const release = () => {
		for (const url of urls) URL.revokeObjectURL(url);
	};
	signal.addEventListener("abort", release, { once: true });
	try {
		const archives = await Promise.all(
			required
				.filter((name) => !installed.has(name))
				.map(async (name) => {
					const entry = runtime.lockfile?.packages[name];
					if (!entry || !/^[a-f0-9]{64}$/i.test(entry.sha256))
						throw new Error(`Missing integrity metadata for ${name}.`);
					const base = new URL(
						options.indexURL ?? DEFAULT_INDEX_URL,
						document.baseURI,
					).href;
					const url = new URL(
						entry.file_name,
						base.endsWith("/") ? base : `${base}/`,
					);
					const filename = url.pathname.split("/").at(-1);
					if (!filename?.endsWith(".whl"))
						throw new Error(`Invalid wheel filename for ${name}.`);
					url.searchParams.set("tp-retry", `${Date.now()}-${packageRetry}`);
					const digest =
						entry.sha256
							.match(/../g)
							?.map((byte) => Number.parseInt(byte, 16)) ?? [];
					const response = await fetch(url.href, {
						signal,
						integrity: `sha256-${btoa(String.fromCharCode(...digest))}`,
					});
					if (!response.ok)
						throw new Error(
							`Unable to download ${name}: HTTP ${response.status}.`,
						);
					const bytes = await response.arrayBuffer();
					signal.throwIfAborted();
					const blobUrl = URL.createObjectURL(
						new Blob([bytes], { type: "application/zip" }),
					);
					urls.push(blobUrl);
					// Pyodide recognizes the wheel name after the fragment's slash; fetch
					// ignores the fragment and reads the already integrity-checked bytes.
					return `${blobUrl}#/${filename}`;
				}),
		);
		signal.throwIfAborted();
		await runtime.loadPackage([
			...archives,
			...(options.packages ?? []).filter((name) => !required.includes(name)),
		]);
	} catch (error) {
		controller.abort();
		throw error;
	} finally {
		signal.removeEventListener("abort", release);
		release();
	}
}

function readPythonString(value: unknown): string {
	if (typeof value === "string") return value;
	if (
		typeof value === "object" &&
		value !== null &&
		"toJs" in value &&
		typeof value.toJs === "function"
	) {
		const converted = value.toJs();
		if ("destroy" in value && typeof value.destroy === "function")
			value.destroy();
		if (typeof converted === "string") return converted;
	}
	throw new TypeError("Docutils conversion did not return a JSON string.");
}

/** Browser parser and HTML renderer backed by Pyodide and Docutils. */
export class TpRestructuredTextParser {
	public options: TpRestructuredTextOptions;

	public constructor(options: TpRestructuredTextOptions = {}) {
		this.options = { ...options };
	}

	public configure(options: TpRestructuredTextOptions): void {
		this.options = { ...this.options, ...options };
	}

	private async process(source: string): Promise<TpRestructuredTextResult> {
		const numbering = extractNativeNumbering(source, "restructuredtext");
		numbering.config.equation ??= this.options.equationNumbering;
		source = numbering.source;
		const options = this.options;
		const operation = conversionQueue.then(async () => {
			const pyodide = await getRuntime(options);
			const timeout = options.packageTimeout ?? 60_000;
			if (!Number.isFinite(timeout) || timeout <= 0)
				throw new RangeError(
					"packageTimeout must be a positive finite duration.",
				);
			const generation = runtimePromise;
			const controller = new AbortController();
			const loading = loadRequiredPackages(pyodide, options, controller);
			await new Promise<void>((resolve, reject) => {
				const timer = setTimeout(() => {
					// The old loader can retain its lock and continue modifying its filesystem.
					// Retry on a fresh runtime, never concurrently on that same instance.
					if (runtimePromise === generation) {
						runtimePromise = undefined;
						packageRetry++;
					}
					controller.abort();
					reject(
						new Error(
							`Python package loading timed out after ${timeout} ms. Check the connection and retry the conversion.`,
						),
					);
				}, timeout);
				loading.then(
					() => {
						clearTimeout(timer);
						resolve();
					},
					(error) => {
						clearTimeout(timer);
						reject(error);
					},
				);
			});
			// loadPackage may resolve after reporting a failed download. Do not import
			// Docutils before Pygments is installed: it caches the missing colorizer.
			const installed = new Set(
				Object.keys(pyodide.loadedPackages ?? {}).map((name) =>
					name.toLowerCase(),
				),
			);
			const missing = ["docutils", "pygments"].filter(
				(name) => pyodide.loadedPackages !== undefined && !installed.has(name),
			);
			if (missing.length > 0)
				throw new Error(
					`Unable to load Python packages: ${missing.join(", ")}. Check the connection and retry the conversion.`,
				);
			for (const name of ["docutils", "pygments", ...(options.packages ?? [])])
				reportToolLoaded(`python-${name}`, name);
			const settings = {
				report_level: 2,
				halt_level: 5,
				raw_enabled: true,
				file_insertion_enabled: false,
				syntax_highlight: "none",
				math_output:
					"MathJax https://cdn.jsdelivr.net/npm/mathjax@4/tex-svg.js",
				...options.settings,
			};
			const componentNames =
				options.webComponents === false
					? []
					: findWebComponentDirectives(source);
			const componentRoleNames =
				options.webComponents === false ? [] : findWebComponentRoles(source);

			pyodide.globals.set("tp_rst_source", source);
			pyodide.globals.set("tp_rst_settings", JSON.stringify(settings));
			pyodide.globals.set(
				"tp_rst_component_names",
				JSON.stringify(componentNames),
			);
			pyodide.globals.set(
				"tp_rst_component_role_names",
				JSON.stringify(componentRoleNames),
			);
			pyodide.globals.set("tp_rst_doctest", options.doctest === true);
			pyodide.globals.set("tp_rst_result", "");

			try {
				await pyodide.runPythonAsync(CONVERT_PYTHON);
				const result = readPythonString(pyodide.globals.get("tp_rst_result"));
				const converted = JSON.parse(result) as TpRestructuredTextResult;
				converted.html = applyNativeAttributes(
					applyNativeMedia(
						applyNativeContainers(
							applyNativePresentation(
								applyTableBorders(applyTableWidths(converted.html)),
							),
						),
					),
				);
				converted.html = numberDocumentHtml(converted.html, numbering.config);
				return converted;
			} finally {
				pyodide.globals.delete("tp_rst_source");
				pyodide.globals.delete("tp_rst_settings");
				pyodide.globals.delete("tp_rst_component_names");
				pyodide.globals.delete("tp_rst_component_role_names");
				pyodide.globals.delete("tp_rst_doctest");
				pyodide.globals.delete("tp_rst_result");
			}
		});

		conversionQueue = operation.then(
			() => undefined,
			() => undefined,
		);
		return operation;
	}

	/** Converts source and returns its HTML, syntax tree, and optional doctest result. */
	public async renderDocument(
		source: string,
	): Promise<TpRestructuredTextResult> {
		return this.process(source);
	}

	/** Parses source into a JSON-compatible Docutils syntax tree. */
	public async parse(source: string): Promise<TpRestructuredTextNode> {
		return (await this.process(source)).ast;
	}

	/** Converts source to an HTML5 document fragment. */
	public async render(source: string): Promise<string> {
		return (await this.process(source)).html;
	}

	/** Alias of render. */
	public async convert(source: string): Promise<string> {
		return this.render(source);
	}
}
