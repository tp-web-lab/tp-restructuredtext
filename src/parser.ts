import { reportToolLoaded } from "@tp/tp-utilities";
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

function loadScript(url: string): Promise<void> {
	if (typeof document === "undefined") {
		return Promise.reject(new Error("Pyodide requires a browser document."));
	}
	if (window.loadPyodide !== undefined) return Promise.resolve();
	if (scriptPromise !== undefined) return scriptPromise;

	scriptPromise = new Promise((resolve, reject) => {
		const script = document.createElement("script");
		script.src = url;
		script.addEventListener("load", () => resolve(), { once: true });
		script.addEventListener(
			"error",
			() => reject(new Error(`Unable to load Pyodide from ${url}.`)),
			{ once: true },
		);
		document.head.append(script);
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
		const runtime = await loadPyodide({
			indexURL: options.indexURL ?? DEFAULT_INDEX_URL,
		});
		reportToolLoaded("pyodide", "Pyodide", runtime.version);
		return runtime;
	})();

	return runtimePromise;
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
		const options = this.options;
		const operation = conversionQueue.then(async () => {
			const pyodide = await getRuntime(options);
			await pyodide.loadPackage([
				"docutils",
				"pygments",
				...(options.packages ?? []),
			]);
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

			try {
				await pyodide.runPythonAsync(CONVERT_PYTHON);
				const result = readPythonString(pyodide.globals.get("tp_rst_result"));
				return JSON.parse(result) as TpRestructuredTextResult;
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
