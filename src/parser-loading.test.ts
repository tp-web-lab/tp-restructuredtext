import { afterEach, expect, it, vi } from "vitest";

class Script extends EventTarget {
	src = "";
	remove = vi.fn();
}

function setup() {
	vi.resetModules();
	const scripts: Script[] = [];
	const globals = new Map<string, unknown>();
	const runtime = {
		globals,
		loadPackage: vi.fn(async () => {}),
		runPythonAsync: vi.fn(async () => {
			globals.set(
				"tp_rst_result",
				JSON.stringify({
					html: "<p>Ready</p>",
					ast: { type: "document", attributes: {} },
				}),
			);
		}),
	};
	const window: { loadPyodide?: ReturnType<typeof vi.fn> } = {};
	vi.stubGlobal("window", window);
	vi.stubGlobal("document", {
		createElement: () => new Script(),
		head: { append: (script: Script) => scripts.push(script) },
	});
	return { scripts, window, runtime };
}

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

it("retries a stalled script once and shares initialization between queued conversions", async () => {
	vi.useFakeTimers();
	const { scripts, window, runtime } = setup();
	const { TpRestructuredTextParser } = await import("./parser.js");
	const parser = new TpRestructuredTextParser();
	const results = Promise.all([
		parser.render("First"),
		parser.render("Second"),
	]);
	await vi.advanceTimersByTimeAsync(15_000);
	expect(scripts).toHaveLength(2);
	expect(scripts[1].src).not.toBe(scripts[0].src);
	expect(new URL(scripts[1].src).searchParams.has("tp-retry")).toBe(true);
	expect(scripts[0].remove).toHaveBeenCalledOnce();
	window.loadPyodide = vi.fn(async () => runtime);
	scripts[1].dispatchEvent(new Event("load"));
	expect(await results).toEqual(["<p>Ready</p>", "<p>Ready</p>"]);
	expect(window.loadPyodide).toHaveBeenCalledOnce();
	expect(vi.getTimerCount()).toBe(0);
});

it("reports two stalled requests and permits another attempt instead of blocking the queue", async () => {
	vi.useFakeTimers();
	const { scripts, window, runtime } = setup();
	const { TpRestructuredTextParser } = await import("./parser.js");
	const parser = new TpRestructuredTextParser();
	const rejected = expect(parser.render("First")).rejects.toThrow(
		"Timed out loading Pyodide",
	);
	await vi.advanceTimersByTimeAsync(30_000);
	await rejected;
	expect(scripts).toHaveLength(2);
	const next = parser.render("Retry");
	await vi.advanceTimersByTimeAsync(0);
	expect(scripts).toHaveLength(3);
	window.loadPyodide = vi.fn(async () => runtime);
	scripts[2].dispatchEvent(new Event("load"));
	expect(await next).toBe("<p>Ready</p>");
});

it("retries a script network error", async () => {
	vi.useFakeTimers();
	const { scripts, window, runtime } = setup();
	const { TpRestructuredTextParser } = await import("./parser.js");
	const result = new TpRestructuredTextParser().render("Ready");
	await vi.advanceTimersByTimeAsync(0);
	scripts[0].dispatchEvent(new Event("error"));
	await vi.advanceTimersByTimeAsync(0);
	expect(scripts).toHaveLength(2);
	window.loadPyodide = vi.fn(async () => runtime);
	scripts[1].dispatchEvent(new Event("load"));
	await result;
});

it("does not cache a rejected runtime initialization", async () => {
	const { window, runtime } = setup();
	window.loadPyodide = vi
		.fn()
		.mockRejectedValueOnce(new Error("WASM download failed"))
		.mockResolvedValue(runtime);
	const { TpRestructuredTextParser } = await import("./parser.js");
	const parser = new TpRestructuredTextParser();
	await expect(parser.render("First")).rejects.toThrow("WASM download failed");
	expect(await parser.render("Retry")).toBe("<p>Ready</p>");
	expect(window.loadPyodide).toHaveBeenCalledTimes(2);
});

it("releases the queue after stalled initialization and ignores a late runtime", async () => {
	vi.useFakeTimers();
	const { window, runtime } = setup();
	let completeOld: (value: typeof runtime) => void = () => {};
	const oldRuntime = { ...runtime, loadPackage: vi.fn(async () => {}) };
	window.loadPyodide = vi
		.fn()
		.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					completeOld = resolve;
				}),
		)
		.mockResolvedValue(runtime);
	const { TpRestructuredTextParser } = await import("./parser.js");
	const parser = new TpRestructuredTextParser();
	const first = expect(parser.render("Interrupted")).rejects.toThrow(
		"initialization timed out after 60000 ms",
	);
	const next = parser.render("Retry");
	await vi.advanceTimersByTimeAsync(60_000);
	await first;
	expect(await next).toBe("<p>Ready</p>");
	completeOld(oldRuntime);
	await vi.advanceTimersByTimeAsync(0);
	expect(await parser.render("Still using the successful runtime")).toBe(
		"<p>Ready</p>",
	);
	expect(oldRuntime.loadPackage).not.toHaveBeenCalled();
	expect(window.loadPyodide).toHaveBeenCalledTimes(2);
	expect(vi.getTimerCount()).toBe(0);
});

it("allows a longer initialization deadline for slower networks", async () => {
	vi.useFakeTimers();
	const { window, runtime } = setup();
	window.loadPyodide = vi.fn(
		() => new Promise((resolve) => setTimeout(() => resolve(runtime), 70_000)),
	);
	const { TpRestructuredTextParser } = await import("./parser.js");
	const result = new TpRestructuredTextParser({
		initializationTimeout: 90_000,
	}).render("Slow");
	await vi.advanceTimersByTimeAsync(70_000);
	expect(await result).toBe("<p>Ready</p>");
	expect(vi.getTimerCount()).toBe(0);
});

it.each(["docutils", "pygments"])(
	"does not run Python after a silently failed %s download and retries on the same runtime",
	async (name) => {
		const { window, runtime } = setup();
		const loadedPackages: Record<string, string> = {
			docutils: "default channel",
			Pygments: "default channel",
		};
		const registryName = name === "pygments" ? "Pygments" : name;
		delete loadedPackages[registryName];
		runtime.loadPackage
			.mockImplementationOnce(async () => {})
			.mockImplementation(async () => {
				loadedPackages[registryName] = "default channel";
			});
		window.loadPyodide = vi.fn(async () => ({ ...runtime, loadedPackages }));
		const { TpRestructuredTextParser } = await import("./parser.js");
		const parser = new TpRestructuredTextParser();
		await expect(parser.render("Interrupted")).rejects.toThrow(
			`Unable to load Python packages: ${name}`,
		);
		expect(runtime.runPythonAsync).not.toHaveBeenCalled();
		expect(await parser.render("Recovered")).toBe("<p>Ready</p>");
		expect(window.loadPyodide).toHaveBeenCalledOnce();
		expect(runtime.loadPackage).toHaveBeenCalledTimes(2);
	},
);

it("releases a stuck package loader and retries on a fresh runtime, ignoring late completion", async () => {
	vi.useFakeTimers();
	const { window, runtime } = setup();
	let finishOld: () => void = () => {};
	const oldRuntime = {
		...runtime,
		loadPackage: vi.fn(
			() =>
				new Promise<void>((resolve) => {
					finishOld = resolve;
				}),
		),
		runPythonAsync: vi.fn(async () => {}),
	};
	window.loadPyodide = vi
		.fn()
		.mockResolvedValueOnce(oldRuntime)
		.mockResolvedValue(runtime);
	const { TpRestructuredTextParser } = await import("./parser.js");
	const parser = new TpRestructuredTextParser();
	const first = expect(parser.render("Stalled")).rejects.toThrow(
		"package loading timed out after 60000 ms",
	);
	const next = parser.render("Recovered");
	await vi.advanceTimersByTimeAsync(60_000);
	await first;
	expect(await next).toBe("<p>Ready</p>");
	finishOld();
	await vi.advanceTimersByTimeAsync(0);
	expect(await parser.render("Again")).toBe("<p>Ready</p>");
	expect(oldRuntime.runPythonAsync).not.toHaveBeenCalled();
	expect(window.loadPyodide).toHaveBeenCalledTimes(2);
	expect(vi.getTimerCount()).toBe(0);
});

it("allows a longer package deadline without discarding a healthy slow runtime", async () => {
	vi.useFakeTimers();
	const { window, runtime } = setup();
	runtime.loadPackage.mockImplementation(
		() => new Promise((resolve) => setTimeout(resolve, 70_000)),
	);
	window.loadPyodide = vi.fn(async () => runtime);
	const { TpRestructuredTextParser } = await import("./parser.js");
	const result = new TpRestructuredTextParser({
		packageTimeout: 90_000,
	}).render("Slow package");
	await vi.advanceTimersByTimeAsync(70_000);
	expect(await result).toBe("<p>Ready</p>");
	expect(window.loadPyodide).toHaveBeenCalledOnce();
	expect(vi.getTimerCount()).toBe(0);
});

it.each([false, true])(
	"uses distinct integrity-checked retry archives (initial fetch failure: %s)",
	async (failDownload) => {
		vi.useFakeTimers();
		const { window, runtime } = setup();
		const oldRuntime = {
			...runtime,
			loadPackage: vi.fn(() => new Promise<void>(() => {})),
		};
		const loadedPackages: Record<string, string> = {};
		const lockfile = {
			packages: Object.fromEntries(
				["docutils", "pygments"].map((name) => [
					name,
					{
						file_name: `${name}-1.0-py3-none-any.whl`,
						sha256: "ab".repeat(32),
					},
				]),
			),
		};
		runtime.loadPackage.mockImplementation(async () => {
			loadedPackages.docutils = "archive";
			loadedPackages.pygments = "archive";
		});
		window.loadPyodide = vi
			.fn()
			.mockResolvedValueOnce(oldRuntime)
			.mockResolvedValue({ ...runtime, loadedPackages, lockfile });
		const fetchArchive = vi.fn(async () => new Response("verified archive"));
		if (failDownload)
			fetchArchive.mockRejectedValueOnce(new Error("Integrity mismatch"));
		vi.stubGlobal("fetch", fetchArchive);
		const { TpRestructuredTextParser } = await import("./parser.js");
		const parser = new TpRestructuredTextParser({
			indexURL: "https://example.test/runtime",
		});
		const first = expect(parser.render("Stalled")).rejects.toThrow(
			"package loading timed out",
		);
		await vi.advanceTimersByTimeAsync(60_000);
		await first;
		if (failDownload) {
			await expect(parser.render("Bad archive")).rejects.toThrow(
				"Integrity mismatch",
			);
			expect(runtime.loadPackage).not.toHaveBeenCalled();
			expect(runtime.runPythonAsync).not.toHaveBeenCalled();
		}
		expect(await parser.render("Recovered")).toBe("<p>Ready</p>");
		const calls = fetchArchive.mock.calls as unknown as [string, RequestInit][];
		for (const [url, options] of calls) {
			expect(url).toMatch(
				/^https:\/\/example.test\/runtime\/(docutils|pygments)-1.0-py3-none-any.whl\?tp-retry=/,
			);
			expect(options.integrity).toBe(
				`sha256-${btoa(String.fromCharCode(...Array(32).fill(171)))}`,
			);
			expect(options.signal).toBeInstanceOf(AbortSignal);
		}
		if (failDownload) expect(calls[0][1].signal?.aborted).toBe(true);
		const archives = runtime.loadPackage.mock.calls[0] as unknown as [string[]];
		expect(archives[0]).toHaveLength(2);
		for (const url of archives[0])
			expect(url).toMatch(
				/^blob:.*#\/(docutils|pygments)-1.0-py3-none-any.whl$/,
			);
		const fetchCount = fetchArchive.mock.calls.length;
		expect(await parser.render("Again")).toBe("<p>Ready</p>");
		expect(fetchArchive).toHaveBeenCalledTimes(fetchCount);
		expect(window.loadPyodide).toHaveBeenCalledTimes(2);
	},
);
