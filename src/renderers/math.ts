/**
 * Typeset Docutils math nodes with MathJax 4 and SVG output.
 * @param root DOM subtree containing the converted fragment.
 * @returns A promise that resolves after typesetting, or immediately if no formulas are present.
 */
export async function renderRestructuredTextMath(
	root: ParentNode,
): Promise<void> {
	const formulas = root.querySelectorAll<HTMLElement>(
		".math, [data-mathjax-tex], [data-mathjax-asciimath]",
	);
	if (formulas.length === 0) return;
	for (const formula of formulas) {
		if (
			formula.hasAttribute("data-mathjax-tex") ||
			formula.hasAttribute("data-mathjax-asciimath") ||
			formula.querySelector("math, mjx-container")
		)
			continue;
		const source = formula.textContent?.trim() ?? "";
		formula.setAttribute(
			"data-mathjax-tex",
			source
				.replace(/^\\[([]|\\[)\]]$/g, "")
				.replace(
					/^\\begin\{equation\*\}\s*([\s\S]*?)\s*\\end\{equation\*\}$/,
					"$1",
				),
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
