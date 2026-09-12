import { afterEach, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());

it.each([
	[undefined, "MathJax https://cdn.jsdelivr.net/npm/mathjax@4/tex-svg.js"],
	[{ math_output: "MathML" }, "MathML"],
])(
	"passes complete math settings to Docutils while preserving overrides",
	async (settings, expected) => {
		vi.resetModules();
		const globals = new Map<string, unknown>();
		let received: Record<string, unknown> = {};
		vi.stubGlobal("document", {});
		vi.stubGlobal("window", {
			loadPyodide: async () => ({
				globals,
				loadPackage: async () => {},
				runPythonAsync: async () => {
					received = JSON.parse(String(globals.get("tp_rst_settings")));
					globals.set(
						"tp_rst_result",
						JSON.stringify({
							html: "<p>Math</p>",
							ast: { type: "document", attributes: {} },
						}),
					);
				},
			}),
		});
		const { TpRestructuredTextParser } = await import("./parser.js");
		await new TpRestructuredTextParser({ settings }).render(":math:`x^2`");
		expect(received.math_output).toBe(expected);
	},
);
