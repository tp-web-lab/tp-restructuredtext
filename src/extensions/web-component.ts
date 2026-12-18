const HTML_ELEMENTS = new Set([
	"a",
	"abbr",
	"address",
	"area",
	"article",
	"aside",
	"audio",
	"b",
	"base",
	"bdi",
	"bdo",
	"blockquote",
	"body",
	"button",
	"canvas",
	"caption",
	"cite",
	"code",
	"col",
	"colgroup",
	"data",
	"datalist",
	"dd",
	"del",
	"details",
	"dfn",
	"dialog",
	"div",
	"dl",
	"dt",
	"em",
	"embed",
	"fieldset",
	"figcaption",
	"figure",
	"footer",
	"form",
	"h1",
	"h2",
	"h3",
	"h4",
	"h5",
	"h6",
	"header",
	"head",
	"hgroup",
	"i",
	"iframe",
	"ins",
	"kbd",
	"label",
	"legend",
	"li",
	"main",
	"map",
	"mark",
	"menu",
	"meter",
	"nav",
	"object",
	"ol",
	"optgroup",
	"option",
	"output",
	"p",
	"picture",
	"pre",
	"progress",
	"q",
	"rp",
	"rt",
	"ruby",
	"s",
	"samp",
	"search",
	"script",
	"section",
	"select",
	"slot",
	"small",
	"span",
	"strong",
	"sub",
	"summary",
	"sup",
	"table",
	"tbody",
	"td",
	"template",
	"textarea",
	"tfoot",
	"th",
	"thead",
	"time",
	"tr",
	"u",
	"ul",
	"var",
	"video",
	"input",
	"img",
	"br",
	"hr",
	"html",
	"link",
	"meta",
	"noscript",
	"param",
	"source",
	"style",
	"track",
	"title",
	"wbr",
]);

const INLINE_HTML_ELEMENTS = new Set([
	"a",
	"abbr",
	"audio",
	"b",
	"bdi",
	"bdo",
	"br",
	"button",
	"canvas",
	"cite",
	"code",
	"data",
	"datalist",
	"del",
	"dfn",
	"em",
	"embed",
	"i",
	"iframe",
	"img",
	"input",
	"ins",
	"kbd",
	"label",
	"map",
	"mark",
	"meter",
	"noscript",
	"object",
	"output",
	"picture",
	"progress",
	"q",
	"rp",
	"rt",
	"ruby",
	"s",
	"samp",
	"select",
	"slot",
	"small",
	"source",
	"span",
	"strong",
	"sub",
	"sup",
	"template",
	"textarea",
	"time",
	"track",
	"u",
	"var",
	"video",
	"wbr",
]);

// These names belong to Docutils. Some are also valid HTML elements or contain
// a hyphen, so they must not be replaced by the generic component directive.
const DOCUTILS_DIRECTIVES = new Set([
	"heading-level",
	"heading-levels",
	"list-options",
	"media",
	"admonition",
	"attention",
	"caution",
	"class",
	"code",
	"code-block",
	"compound",
	"container",
	"contents",
	"csv-table",
	"danger",
	"date",
	"default-role",
	"epigraph",
	"error",
	"figure",
	"footer",
	"header",
	"highlights",
	"hint",
	"image",
	"important",
	"include",
	"line-block",
	"list-table",
	"math",
	"meta",
	"note",
	"parsed-literal",
	"pull-quote",
	"raw",
	"replace",
	"role",
	"rubric",
	"sectnum",
	"section-numbering",
	"sidebar",
	"table",
	"tip",
	"title",
	"topic",
	"unicode",
	"warning",
]);

const DOCUTILS_ROLES = new Set([
	"abbreviation",
	"ab",
	"acronym",
	"ac",
	"code",
	"emphasis",
	"literal",
	"math",
	"pep-reference",
	"pep",
	"rfc-reference",
	"rfc",
	"strong",
	"subscript",
	"sub",
	"superscript",
	"sup",
	"title-reference",
	"title",
	"t",
	"raw",
]);

const DIRECTIVE_PATTERN = /^\s*\.\.\s+([a-z][a-z\d.-]*)::/gim;
const ROLE_PATTERN = /:([a-z][a-z\d.-]*):`/gi;
const ROLE_DEFINITION_PATTERN =
	/^\s*\.\.\s+role::\s+[a-z][a-z\d.-]*\(([a-z][a-z\d.-]*)\)/gim;

/** Accept supported HTML and custom element names while reserving Docutils directives. */
function isWebComponentName(name: string): boolean {
	return (
		!DOCUTILS_DIRECTIVES.has(name) &&
		(HTML_ELEMENTS.has(name) || name.includes("-"))
	);
}

/** Recognize inline HTML and custom element names without replacing built-in roles. */
function isInlineWebComponentName(name: string): boolean {
	return (
		!DOCUTILS_ROLES.has(name) &&
		(INLINE_HTML_ELEMENTS.has(name) || name.includes("-"))
	);
}

/**
 * Find HTML and custom element directives outside the reserved Docutils names.
 * @param source reStructuredText source, including any document directives.
 * @returns Unique lower-case directive names in order of appearance.
 */
export function findWebComponentDirectives(source: string): string[] {
	const names = new Set<string>();

	for (const match of source.matchAll(DIRECTIVE_PATTERN)) {
		const name = match[1]?.toLowerCase();
		if (name !== undefined && isWebComponentName(name)) {
			names.add(name);
		}
	}

	return [...names];
}

/**
 * Find inline HTML and custom element roles, including base roles in role definitions.
 * @param source reStructuredText source, including any document directives.
 * @returns Unique lower-case element names, excluding built-in Docutils roles.
 */
export function findWebComponentRoles(source: string): string[] {
	const names = new Set<string>();

	for (const pattern of [ROLE_PATTERN, ROLE_DEFINITION_PATTERN]) {
		for (const match of source.matchAll(pattern)) {
			const name = match[1]?.toLowerCase();
			if (name !== undefined && isInlineWebComponentName(name)) names.add(name);
		}
	}

	return [...names];
}
