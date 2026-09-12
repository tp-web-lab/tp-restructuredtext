// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import { renderRestructuredTextMath } from "./math.js";

const render = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@tp/tp-markdown/markdown/renderers/math", () => ({
	default: { render },
}));
beforeEach(() => render.mockClear());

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
