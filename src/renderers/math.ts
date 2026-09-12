/** Renders Docutils TeX formulas with the MathJax 4 SVG runtime shared with Markdown. */
export async function renderRestructuredTextMath(
	root: ParentNode,
): Promise<void> {
	const formulas = root.querySelectorAll<HTMLElement>(".math");
	if (formulas.length === 0) return;
	for (const formula of formulas) {
		if (
			formula.hasAttribute("data-mathjax-tex") ||
			formula.querySelector("math, mjx-container")
		)
			continue;
		const source = formula.textContent?.trim() ?? "";
		formula.setAttribute(
			"data-mathjax-tex",
			source.replace(/^\\[([]|\\[)\]]$/g, ""),
		);
		formula.setAttribute(
			"data-mathjax-display",
			String(formula.localName === "div"),
		);
		formula.replaceChildren();
	}
	const { default: math } = await import(
		"@tp/tp-markdown/markdown/renderers/math"
	);
	await math.render(root);
}
