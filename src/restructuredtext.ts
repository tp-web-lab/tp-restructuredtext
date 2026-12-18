export {
	findWebComponentDirectives,
	findWebComponentRoles,
} from "./extensions/web-component.js";
export {
	type TpRestructuredTextDoctestBlockResult,
	type TpRestructuredTextDoctestResult,
	type TpRestructuredTextNode,
	type TpRestructuredTextOptions,
	TpRestructuredTextParser,
	type TpRestructuredTextResult,
} from "./parser.js";
export {
	extractRstViewerExamples,
	type RstViewerExample,
	type RstViewerRuntimeOptions,
	renderRstViewers,
} from "./renderers/rstviewer.js";

import { TpRestructuredTextParser } from "./parser.js";

export { renderRestructuredTextMath } from "./renderers/math.js";

const defaultParser = new TpRestructuredTextParser();

/**
 * Render the source with the same settings as {@link convert}.
 * @param source reStructuredText source, including any document directives.
 * @returns The rendered HTML fragment.
 * @throws If the Python runtime or a required package cannot load, or conversion fails.
 * @example
 * ```ts
 * import { render } from "@tp/tp-restructuredtext";
 * const html = await render("Hello, **Docutils**!");
 * console.log(html);
 * ```
 */
export async function render(source: string): Promise<string> {
	return defaultParser.render(source);
}

/**
 * Convert the source to an HTML5 fragment.
 * @param source reStructuredText source, including any document directives.
 * @returns The HTML fragment for insertion into the host page.
 * @throws If the Python runtime or a required package cannot load, or conversion fails.
 * @example
 * ```ts
 * import { convert } from "@tp/tp-restructuredtext";
 * const html = await convert("Hello, **Docutils**!");
 * console.log(html);
 * ```
 */
export async function convert(source: string): Promise<string> {
	return defaultParser.convert(source);
}

/**
 * Parse the source into a JSON-compatible Docutils tree.
 * @param source reStructuredText source, including any document directives.
 * @returns The root document node with its descendants.
 * @throws If the Python runtime or a required package cannot load, or conversion fails.
 * @example
 * ```ts
 * import { parse } from "@tp/tp-restructuredtext";
 * const tree = await parse("Hello, **Docutils**!");
 * console.log(tree.type);
 * ```
 */
export async function parse(source: string) {
	return defaultParser.parse(source);
}
