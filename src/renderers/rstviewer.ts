import { TpRestructuredTextParser } from "../parser.js";
import { renderRestructuredTextMath } from "./math.js";

/** Settings for initializing embedded reStructuredText viewers. */
export interface RstViewerRuntimeOptions {
	/** Parser shared by the viewers. Omit to create a parser with default settings. */
	parser?: TpRestructuredTextParser;
}

/** A selectable source example in an embedded viewer. */
export interface RstViewerExample {
	/** Title displayed in the example selector. */
	label: string;
	/** Dedented reStructuredText content. */
	source: string;
}

const STYLE_ID = "tp-rstviewer-styles";
const CSS = `
.tp-rstviewer {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 0.5rem;
  margin-block: 1rem;
  overflow: visible;
  align-items: start;
}
.tp-rstviewer-toolbar {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.5rem;
  align-items: end;
}
.tp-rstviewer-toolbar label,
.tp-rstviewer-start-controls label { display: grid; gap: 0.15rem; margin: 0; }
.tp-rstviewer-toolbar select,
.tp-rstviewer-start-controls select { width: 100%; height: 2.25rem; box-sizing: border-box; }
.tp-rstviewer-start,
.tp-rstviewer-end,
.tp-rstviewer-source-output,
.tp-rstviewer-output { min-inline-size: 0; max-inline-size: 100%; box-sizing: border-box; }
.tp-rstviewer-start,
.tp-rstviewer-end { grid-row: 2; align-self: start; }
.tp-rstviewer-start,
.tp-rstviewer-end {
  display: grid;
  gap: 0.5rem;
  align-content: start;
  border: 1px solid #d0d7de;
  border-radius: 0.75rem;
  background: #fff;
  overflow: hidden;
  padding: 0.5rem;
}
.tp-rstviewer-start-controls:empty { display: none; }
.tp-rstviewer pre { max-inline-size: 100%; margin: 0; overflow: auto; padding: 0; border-radius: 0.75rem; }
.tp-rstviewer pre,
.tp-rstviewer code { white-space: pre; }
.tp-rstviewer pre code { display: block; min-inline-size: max-content; white-space: inherit; }
.tp-rstviewer[data-rstviewer-layout='source'] { grid-template-columns: 1fr; }
.tp-rstviewer[data-rstviewer-layout='source'] .tp-rstviewer-end { display: none; }
.tp-rstviewer[data-rstviewer-layout='source'] .tp-rstviewer-start { grid-column: 1 / -1; inline-size: 100%; }
.tp-rstviewer[data-rstviewer-layout='output'] { grid-template-columns: 1fr; }
.tp-rstviewer[data-rstviewer-layout='output'] .tp-rstviewer-start { display: none; }
.tp-rstviewer[data-rstviewer-layout='output'] .tp-rstviewer-end { grid-column: 1 / -1; inline-size: 100%; }
@media (max-width: 60rem) {
  .tp-rstviewer { grid-template-columns: 1fr; }
  .tp-rstviewer-toolbar { grid-template-columns: 1fr; }
}
`;

/**
 * Initialize viewer placeholders after inserting converted HTML into the DOM.
 * @param root Parent of the viewer placeholders.
 * @param options Settings for the parser used to render the examples.
 * @returns A promise that resolves once the initial previews are ready.
 */
export async function renderRstViewers(
	root: ParentNode,
	options: RstViewerRuntimeOptions = {},
): Promise<void> {
	ensureStyles(root);
	const parser = options.parser ?? new TpRestructuredTextParser();
	for (const candidate of root.querySelectorAll(".tp-rstviewer")) {
		if (candidate instanceof HTMLElement) await hydrate(candidate, parser);
	}
}

/** Initialize an embedded viewer once and connect its controls. */
async function hydrate(
	element: HTMLElement,
	parser: TpRestructuredTextParser,
): Promise<void> {
	if (element.dataset.rstviewerRendered === "true") return;
	const template = element.querySelector(".tp-rstviewer-source");
	const controls = element.querySelector(".tp-rstviewer-start-controls");
	const sourcePane = element.querySelector(".tp-rstviewer-source-output");
	const outputPane = element.querySelector(".tp-rstviewer-output");
	const layout = element.querySelector(".tp-rstviewer-layout");
	const mode = element.querySelector(".tp-rstviewer-mode");
	if (
		!(template instanceof HTMLTemplateElement) ||
		!(controls instanceof HTMLElement) ||
		!(sourcePane instanceof HTMLElement) ||
		!(outputPane instanceof HTMLElement) ||
		!(layout instanceof HTMLSelectElement) ||
		!(mode instanceof HTMLSelectElement)
	)
		return;

	element.dataset.rstviewerRendered = "true";
	const source = template.content.textContent ?? "";
	const examples = extractRstViewerExamples(source);
	let current = examples[0] ?? { label: "Example", source };
	if (examples.length > 1) {
		const select = createExampleSelect(examples);
		controls.append(select);
		select.addEventListener("change", () => {
			const selected = examples[Number(select.value)];
			if (selected !== undefined) {
				current = selected;
				void update();
			}
		});
	}

	/** Refresh the selected source and output panes. */
	const update = async (): Promise<void> => {
		sourcePane.replaceChildren(
			createCodeBlock(current.source, "restructuredtext"),
		);
		const html = await parser.render(current.source);
		if (mode.value === "html") {
			outputPane.replaceChildren(createCodeBlock(html, "html"));
		} else {
			const template = document.createElement("template");
			template.innerHTML = html;
			await renderRestructuredTextMath(template.content);
			outputPane.replaceChildren(template.content);
			if (element.dataset.rstviewerAllowScript === "true")
				executeScripts(outputPane);
		}
	};

	layout.addEventListener("change", () => {
		element.dataset.rstviewerLayout = readLayout(layout.value);
	});
	mode.addEventListener("change", () => void update());
	element.dataset.rstviewerLayout = readLayout(layout.value);
	await update();
}

/**
 * Split viewer content at named example directives.
 * @param source Verbatim body of an rstviewer directive.
 * @returns Labeled examples, or one example containing the entire trimmed source.
 */
export function extractRstViewerExamples(source: string): RstViewerExample[] {
	const lines = source.split("\n");
	const examples: RstViewerExample[] = [];
	let index = 0;
	while (index < lines.length) {
		const match = (lines[index] ?? "").match(/^\.\.\s+example::\s*(.+?)\s*$/);
		if (match === null) {
			index += 1;
			continue;
		}
		const body: string[] = [];
		index += 1;
		while (
			index < lines.length &&
			!/^\.\.\s+example::/.test(lines[index] ?? "")
		) {
			body.push(lines[index] ?? "");
			index += 1;
		}
		examples.push({ label: match[1] ?? "Example", source: dedent(body) });
	}
	return examples.length > 0
		? examples
		: [{ label: "Example", source: source.trim() }];
}

/** Remove indentation common to the nonempty lines of an example. */
function dedent(lines: string[]): string {
	while (lines[0]?.trim() === "") lines.shift();
	while (lines.at(-1)?.trim() === "") lines.pop();
	const indent = Math.min(
		...lines
			.filter((line) => line.trim() !== "")
			.map((line) => line.match(/^\s*/)?.[0].length ?? 0),
	);
	return lines
		.map((line) => line.slice(Math.min(indent, line.length)))
		.join("\n");
}

/** Build a menu of the named examples in document order. */
function createExampleSelect(examples: RstViewerExample[]): HTMLSelectElement {
	const select = document.createElement("select");
	select.className = "tp-rstviewer-example";
	select.setAttribute("aria-label", "Example");
	for (const [index, example] of examples.entries()) {
		const option = document.createElement("option");
		option.value = String(index);
		option.textContent = example.label;
		select.append(option);
	}
	return select;
}

/** Display the source as literal text in a language-tagged code block. */
function createCodeBlock(source: string, language: string): HTMLElement {
	const pre = document.createElement("pre");
	const code = document.createElement("code");
	code.className = `language-${language}`;
	code.textContent = source;
	pre.append(code);
	return pre;
}

/** Activate scripts in the rendered output when explicitly enabled. */
function executeScripts(root: ParentNode): void {
	for (const previous of root.querySelectorAll("script")) {
		if (previous.type.trim().toLowerCase().startsWith("tp/")) continue;
		const script = document.createElement("script");
		for (const attribute of previous.attributes)
			script.setAttribute(attribute.name, attribute.value);
		const content = previous.textContent ?? "";
		script.textContent =
			script.type === "module" ? content : `{\n${content}\n}`;
		previous.replaceWith(script);
	}
}

/** Install the viewer stylesheet once per document. */
function ensureStyles(root: ParentNode): void {
	const ownerDocument =
		root instanceof Document ? root : (root.ownerDocument ?? document);
	if (ownerDocument.getElementById(STYLE_ID) !== null) return;
	const style = ownerDocument.createElement("style");
	style.id = STYLE_ID;
	style.textContent = CSS;
	ownerDocument.head.append(style);
}

/** Resolve the visible panes, defaulting to both. */
function readLayout(value: string): "both" | "source" | "output" {
	return value === "source" || value === "output" ? value : "both";
}
