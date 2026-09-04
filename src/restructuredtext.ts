export {
	findWebComponentDirectives,
	findWebComponentRoles,
} from "./extensions/web-component.js";
export {
	type TpRestructuredTextNode,
	type TpRestructuredTextOptions,
	TpRestructuredTextParser,
	type TpRestructuredTextDoctestBlockResult,
	type TpRestructuredTextDoctestResult,
	type TpRestructuredTextResult,
} from "./parser.js";
export {
	extractRstViewerExamples,
	type RstViewerExample,
	type RstViewerRuntimeOptions,
	renderRstViewers,
} from "./renderers/rstviewer.js";

import { TpRestructuredTextParser } from "./parser.js";

const defaultParser = new TpRestructuredTextParser();

/** Converts reStructuredText source to HTML in the browser. */
export async function render(source: string): Promise<string> {
	return defaultParser.render(source);
}

/** Alias of render. */
export async function convert(source: string): Promise<string> {
	return defaultParser.convert(source);
}

/** Parses reStructuredText source into a JSON-compatible Docutils tree. */
export async function parse(source: string) {
	return defaultParser.parse(source);
}
