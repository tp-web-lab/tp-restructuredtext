// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import { renderRestructuredTextMath } from "./math.js";

const render = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@tp/tp-markdown/markdown/renderers/math", () => ({
	default: { render },
}));
beforeEach(() => render.mockClear());

it("renders standalone inline and block AsciiMath without converting it to TeX", async () => {
	const root = document.createElement("template");
	root.innerHTML =
		'<span data-mathjax-asciimath="sqrt(x)" data-mathjax-display="false"></span><div data-mathjax-asciimath="1/(cos(x))^2" data-mathjax-display="true"></div>';
	await renderRestructuredTextMath(root.content);
	expect(render).toHaveBeenCalledWith(root.content);
	expect(root.content.querySelector("[data-mathjax-tex]")).toBeNull();
	expect(
		root.content.querySelector("span")?.getAttribute("data-mathjax-asciimath"),
	).toBe("sqrt(x)");
	expect(
		root.content.querySelector("div")?.getAttribute("data-mathjax-display"),
	).toBe("true");
	await renderRestructuredTextMath(root.content);
	expect(
		root.content.querySelector("span")?.getAttribute("data-mathjax-asciimath"),
	).toBe("sqrt(x)");
});

it("passes pre-normalized TeX markers to the shared renderer without requiring a math class", async () => {
	const root = document.createElement("div");
	root.innerHTML =
		'<span data-mathjax-tex="x^2" data-mathjax-display="false"></span>';
	await renderRestructuredTextMath(root);
	expect(render).toHaveBeenCalledWith(root);
	expect(root.firstElementChild?.getAttribute("data-mathjax-tex")).toBe("x^2");
});

it("renders Docutils inline and display formulas through the shared MathJax 4 runtime", async () => {
	const root = document.createElement("template");
	root.innerHTML =
		'<span class="math">\\(x^2\\)</span><div class="math">\\[x^2\\]</div>';
	await renderRestructuredTextMath(root.content);
	expect(
		root.content.querySelector("span")?.getAttribute("data-mathjax-display"),
	).toBe("false");
	expect(
		root.content.querySelector("div")?.getAttribute("data-mathjax-display"),
	).toBe("true");
	expect(
		root.content.querySelector("span")?.getAttribute("data-mathjax-tex"),
	).toBe("x^2");
	expect(render).toHaveBeenCalledWith(root.content);
	await renderRestructuredTextMath(root.content);
	expect(
		root.content.querySelector("span")?.getAttribute("data-mathjax-tex"),
	).toBe("x^2");
});

it("leaves explicit MathML output intact and skips documents without formulas", async () => {
	const root = document.createElement("div");
	await renderRestructuredTextMath(root);
	expect(render).not.toHaveBeenCalled();
	root.innerHTML = '<span class="math"><math><mi>x</mi></math></span>';
	await renderRestructuredTextMath(root);
	expect(root.querySelector("math mi")?.textContent).toBe("x");
	expect(root.querySelector("[data-mathjax-tex]")).toBeNull();
});

// Docutils wraps display directives in equation*, even when their source
// already contains a complete AMS environment. MathJax must receive only one.
it.each([
	"equation",
	"align",
	"alignat",
	"flalign",
	"gather",
	"multline",
	"equation*",
])(
	"unwraps Docutils around the %s environment and preserves tags and anchors",
	async (environment) => {
		const source = `\\begin{${environment}}x=y\\tag{3}\\end{${environment}}`;
		const root = document.createElement("div");
		const formula = document.createElement("div");
		formula.className = "math";
		formula.id = "equation-3";
		formula.textContent = `\\begin{equation*}\n${source}\n\\end{equation*}`;
		root.append(formula);
		await renderRestructuredTextMath(root);
		expect(formula.getAttribute("data-mathjax-tex")).toBe(source);
		expect(formula.getAttribute("data-mathjax-display")).toBe("true");
		expect(formula.id).toBe("equation-3");
	},
);

it("keeps equation numbers outside the formula when preparing Docutils math for MathJax", async () => {
	const { extractNativeNumbering, numberDocumentHtml } = await import(
		"@tp/tp-utilities"
	);
	const { config, source } = extractNativeNumbering(
		".. equation-numbering::\n   :prefix: 2.\n\n.. math:: x=y",
		"restructuredtext",
	);
	expect(source.trim()).toBe(".. math:: x=y");
	const root = document.createElement("div");
	root.innerHTML = numberDocumentHtml(
		'<span class="math">x</span><div class="math unnumbered">y</div><div class="math">x=y</div>',
		config,
	);
	await renderRestructuredTextMath(root);
	const marker = root.querySelector('[data-object-number="equation"]');
	expect(marker?.textContent).toBe("(2.1)");
	expect(marker?.previousElementSibling?.getAttribute("data-mathjax-tex")).toBe(
		"x=y",
	);
	expect(root.querySelectorAll('[data-object-number="equation"]')).toHaveLength(
		1,
	);
});
