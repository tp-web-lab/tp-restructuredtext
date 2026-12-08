# @tp/tp-restructuredtext

Asynchronous reStructuredText parser for the browser, built on Pyodide and
Docutils.

The HTML result is an embeddable fragment without Docutils' automatic `<main>`
wrapper. Document titles, subtitles and content are preserved; an explicit
`main` directive written by the author is preserved too. Inline literals use native `<code>` elements without presentation styles, so they inherit the same host styles and brand colors as inline code from other markup languages.

Mathematics uses the MathJax 4 SVG runtime shared with `@tp/tp-markdown`.
The parser emits TeX formulas by default
(`math_output: "MathJax https://cdn.jsdelivr.net/npm/mathjax@4/tex-svg.js"`);
explicit Docutils settings, including MathML output, remain supported.
Call `await renderRestructuredTextMath(root)` after inserting the generated HTML,
or on a template's content before connecting custom elements. This function is
exported by `@tp/tp-restructuredtext`; the built-in RST viewer calls it automatically.

Use `math` or `latexmath` for LaTeX, and `asciimath` for AsciiMath. All three
names are available as inline roles and block directives; no extension flag is
required. `latexmath` is an alias of the native Docutils math role/directive,
so explicit Docutils math-output settings remain supported for LaTeX.
AsciiMath uses the shared MathJax renderer and is not converted by Docutils.

```rst
Inline LaTeX: :latexmath:`\frac{1}{\cos^2(x)}`.
Inline AsciiMath: :asciimath:`1/(cos(x))^2`.

.. latexmath::

   f'(x) = \frac{1}{\cos^2(x)}

.. asciimath::

   f'(x) = 1/(cos(x))^2
```

```ts
import { TpRestructuredTextParser } from '@tp/tp-restructuredtext';

const parser = new TpRestructuredTextParser();
const html = await parser.render('Hello, **Docutils**!');
```

HTML elements and custom elements can be written as direct directives:

```rst
.. tp-callout::
   :variant: info
   :heading: Native reStructuredText directive
   :closable:

   Content parsed as **reStructuredText**.

   .. tp-badge::
      :variant: success
      :pill:

      Ready
```

An option without a value is emitted as a boolean HTML attribute. Standard
Docutils directives retain their usual meaning.

Inline components are available as interpreted-text roles:

```rst
A direct component: :tp-badge:`Ready`.

.. role:: success-badge(tp-badge)
   :variant: success
   :pill:

A configured component: :success-badge:`Ready`.
```

Multiple editable-style examples can be presented with `rstviewer`:

```rst
.. rstviewer::
   :allow-script:
   :label: reStructuredText

   .. example:: Paragraph

      A paragraph with **strong text**.

   .. example:: Component

      .. tp-callout::
         :variant: info

         Rendered from the second example.
```

### HTML tables

Use `.. html-table::` with nested `.. tr::`, `.. th::` and `.. td::` directives when per-cell HTML attributes or styles are needed. The native `.. table::` directive retains its Docutils meaning. Use `.. html-header::` and `.. html-footer::` to preserve in-place HTML containers without invoking Docutils page decorations. Inline role classes remain whole CSS class names, including when supplied as a string.

## Native syntax adaptations

These built-in TP extensions preserve semantic HTML and explicit author properties during conversion. They are not claims of support by unmodified upstream parsers. Default presentation belongs to the shared TP stylesheet.

| Feature | TP options and behavior |
| --- | --- |
| Native table dimensions | `column-widths`, `table-width`, `table-layout`; absolute lengths, percentages, `auto`, `*` and weighted shares such as `2*`. One width per logical column. |
| Cell borders | `cell-borders="1,1/border-bottom=2px solid #356a87"`; one-based cell origins, including headers and merged cells. Sides, widths, supported colors and line styles are retained. |
| List markers and spacing | `list-label`, `list-start`, `list-resume`, `list-itemsep`, `list-topsep`, `list-leftmargin`; counter templates `@1`, `@a`, `@A`, `@i`, `@I`, and `@@` for a literal at sign. |
| Individual list markers | `list-item-labels="1=Special; 3=!"`; one-based positions, percent-encoded separators. Markers contain plain text. |
| Image transformations | `image-angle`, `image-scale`, `image-trim` (left, bottom, right, top), `image-clip`, `image-fit=contain`, `image-origin="left top"` or `"25% 75%"`. |
| Semantic media | Controls, autoplay, loop, muted, preload, poster, accessible label, dimensions and ID. `sources` is a JSON array of src/type/media; `tracks` is a JSON array of src/kind/srclang/label/default. |

Put table options on native `list-table` or `table` directives. `cell-alignments` uses one-based cell origins, for example `2,3=right/middle`; values are left/center/right and top/middle/bottom. Native adjacent targets retain aliases.

Wrap one native list in `.. list-options::`; image, figure and image-substitution directives accept the image options. Inline images use native substitutions.

`.. media:: audio` or `.. media:: video` takes indented media options, including JSON `sources` and `tracks`. Omit src when using only child sources. This is a semantic TP directive, not a standard Docutils directive.

`.. heading-level:: 2` sets the first heading level for a contiguous hierarchy; `.. heading-levels:: 2,4,3,6` retains a noncontiguous sequence. Both disable document-title promotion; levels must be 1–6.

Native `code` and `code-block` accept `number-lines`, `class: tp-dark` or `class: tp-light`. `literal-indent` removes only the specified structural indentation from the original source; `literal-lines` retains exactly that many lines, including tabs and final blank lines. These conversion options preserve whitespace that Docutils would otherwise normalize.

The complete guide and editable examples are maintained in [`@tp/tp-docs`, restructuredtext](https://github.com/tp-web-lab/tp-docs/tree/main/packages/restructuredtext/public/docs). Tables, list markers, image transformations, media, and literal code each have dedicated examples.

Limits: rich list markers, complex figures, arbitrary CSS transformations and unsupported author attributes may still require an explicit representation. The converter’s native-syntax audit distinguishes these limits from the supported cases.

### Conversion integration

The internal setting `settings: { tp_pivot: true }` annotates author-provided classes and raw HTML with temporary `data-tp-pivot-authored` provenance. The markup converter consumes and removes it while distinguishing authored attributes from Docutils presentation classes. Leave this setting disabled for ordinary rendering; consumers enabling it must restore protected attributes and remove the metadata before publishing their HTML.

## Native language scopes and attributes

The TP `.. attributes::` metadata directive applies its options to the next native block. It does not wrap or replace that block. A title receives the attributes on its heading element. Separate the directive from a following indented quotation with an empty comment (`..`) so the quotation is not parsed as directive content. Generic `.. role::` declarations accept named and boolean HTML attributes; an empty `:class:` suppresses the default role-name class. Explicit native targets preserve case and underscores, such as `.. _Part_A:`. Native transitions may begin or end a rendered fragment. These are TP extensions to Docutils fragment rendering.

```restructuredtext
.. heading-level:: 2

.. attributes::
   :id: Part_A
   :class: note
   :lang: en
   :data-kind: example

A multilingual heading
----------------------

.. role:: english
   :class:
   :lang: en

.. attributes::
   :lang: fr

Bonjour :english:`world`.

.. attributes::
   :lang: en
   :cite: https://example.org

..

    A quotation with **emphasis**.

`Back to the heading <#Part_A>`__

----
```


## Compound native structures

The TP figure-layout option groups native content into a semantic figure. Its value starts with caption-index:count:inline or caption-index:count:blocks. The index is zero-based among the figure children, including the leading content blocks; count is the number of caption blocks. Optional figure.NAME=VALUE and caption.NAME=VALUE entries follow, separated by semicolons. Attribute values are percent-encoded. Content stays in native image, paragraph and list syntax; the option contains no HTML. The image-led form remains available; general figures and mixed captions use the native container forms described below.

Rich per-item markers use list-item-markup instead of list-item-labels. Each value contains inline markup in the current language, percent-encoded when needed to protect attribute syntax (for example, Markdown bold uses 1=%2A%2AA%2A%2A). The marker is rendered by the same parser as the list. Plain labels remain literal. Positions are one-based, and nested lists have independent labels.

Use `:figure-layout:` on the native `.. figure::` directive. Explicit targets preserve exact case, underscores and hyphens. Distinct `Part_A` and `part_a` targets resolve independently; references use their exact spelling. A non-exact case-insensitive reference is accepted only when unambiguous. Duplicate exact IDs and ambiguous references are rejected.


## General figures, multiline attributes and media replacement content

Nested and empty figures are supported, including an empty caption at its original position. In figure-layout, caption-present=true distinguishes an empty caption from no caption. Nested compound blocks retain independent caption ranges. In LaTeX, nested figure environments preserve the HTML structure; they do not implement TeX float placement.

The sources and tracks JSON options accept valid HTML attribute names with string values; track default is boolean. Attribute line breaks are preserved. The children-order option lists each source (s0, s1), track (t0, t1) and replacement-content group (b0, b1) in its original order. Indices are zero-based within each group. Every child must occur exactly once; missing, duplicate and out-of-range references are rejected when the complete body is rendered. The optional fallback-unwrap list identifies native paragraphs whose inline content belongs directly inside the media element. These options contain grouping metadata, not HTML content. The parser consumes all grouping metadata.

General figures can start with a code block, a list or another native block instead of an image. Mixed captions retain both phrasing content and paragraphs. The figure-layout option keeps the caption range; unwrap=N,M identifies temporary paragraph positions whose phrasing content must remain directly inside the figure or caption. These are TP options on native structures, not raw HTML payloads. Default presentation remains the responsibility of the host styles.

The tp-attributes option carries a percent-encoded JSON object when an attribute contains line breaks or tabs. This preserves LF, CRLF, blank lines and tabs exactly; the option is consumed by the parser and does not remain in the HTML pivot. Ordinary single-line attributes keep their usual native notation. The same envelope preserves additional attributes on native audio/video elements. It contains attribute values only, never document content.

Native headings retain their levels and attributes inside quotations and list items. AsciiDoc uses discrete titles in these contexts. RST explicitly marked heading contexts have independent title-adornment scopes; heading-levels preserves the document-wide sequence. Duplicate exact anchors and ambiguous references remain errors.

Native audio/video can retain rich replacement content: text, links, emphasis, paragraphs and lists. The replacement body is parsed in the source language. It is not automatically used as the accessible label or poster. Source and track children keep their existing validated options.

General figures use native `.. container::` with `:figure-layout:` and indented native content. The existing `.. media:: audio` or `video` directive accepts an indented replacement body; `:fallback-inline: true` keeps an inline replacement body without an extra paragraph.

## Compound image transformations and attributes

Compound 2D image transformations use `image-transform="translate(12px, -4px) rotate(20deg) scale(0.8, 1.2) skewX(10deg)"`. The order is preserved; `matrix`, translate/scale/skew (including X/Y forms) and rotate are supported. Do not combine this option with image-scale or image-angle. The `image-attributes` option carries a URI-encoded JSON object of explicit image attributes, including title, id, class, loading, decoding, fetchpriority, srcset, sizes, ARIA and data attributes. This metadata contains attributes only. These TP options decorate native images, including inline images and images inside tables; they are not standard upstream syntax. Ordered 2D and 3D transforms are supported, including matrix3d, perspective, rotateX/Y/Z, rotate3d, translate3d and scale3d. Arguments may use balanced calc(), min(), max(), clamp() and var() expressions. Expressions are preserved, not evaluated; custom properties must exist in the destination page or provide a fallback. This is a restricted transform grammar, not arbitrary CSS: other style properties and important declarations still require an explicit representation.


Nested interpreted roles preserve three levels of attributed quotations. Each surrounding role adds one escaping layer to the inner backslashes and backticks; the parser removes one layer before parsing its nested inline content. Literal escapes other than those nesting delimiters remain intact.

### Empty attributed inline spans

The TP `tp-empty=true` option on an inline span/role consumes its required source placeholder without rendering text or retaining the option as an HTML attribute. Other attributes remain on the empty span. This preserves invisible occurrence markers during markup conversions. It is a TP extension, not standard syntax of the underlying parser.

## Automatic numbering and conversion

Automatic numbering retains document-local decimal section, figure, table and code counters during conversion. New headings and captioned objects are numbered from the retained counters. Convert back to Markdown to recover editable counter settings. Object series restart at each h1 by default. Set `within` to a heading level (1–6) or to `false` for one sequence per page.

See the Automatic numbering section in the language documentation for native declarations and TP options. The semantic HTML includes a non-visible `template[data-tp-numbering]` and identifiable generated labels. Conversion retains the rules; HTML exports include a standalone runtime. Labels typed as ordinary text are never inferred to be automatic.

Supported declaration example:

```rst
.. sectnum::
   :depth: 3
   :start-at: 2.3

.. figure-numbering::
   :start: 7
   :prefix: 2.
   :label: Figure

.. heading-level:: 2

Results
-------

Detail
~~~~~~
```

Exercise and example counters are also supported. Their semantic targets use `data-numbering="exercise"` or `data-numbering="example"`. Defaults are labels `Exercise` and `Example`, start `1` and no prefix. They are independent, opt-in counters. Conversions retain their rules and stable IDs; interactive questions retain component syntax.

## Browser initialization and recovery

Pyodide and Docutils are initialized lazily and shared by conversions in the same document. The Pyodide script request has a 15-second deadline and is retried once after a network error or a timeout. The retry adds a `tp-retry` query parameter to prevent browsers from reusing the still-pending request; custom bootstrap URLs must allow this parameter. After two failed attempts the conversion rejects with the script URL, allowing the host component to display an error rather than leaving its conversion queue pending indefinitely. A subsequent conversion can try again. A rejected runtime initialization is not cached permanently either.

Runtime initialization, including WebAssembly loading and compilation, has a separate 60-second deadline. Set `initializationTimeout` (a positive finite duration in milliseconds) in parser options for slower networks, for example `new TpRestructuredTextParser({ initializationTimeout: 120_000 })`. An initialization timeout rejects the conversion and frees the queue; a new conversion retries initialization on the same parser. A late result from the old attempt is ignored. This bounds the caller’s wait; it does not cancel the internal Pyodide operation or guarantee that its remaining requests stop. The package batch has its own 60-second deadline, configurable with `packageTimeout` in milliseconds (positive and finite). For example, `new TpRestructuredTextParser({ packageTimeout: 120_000 })` allows slower downloads. A package timeout discards the shared runtime: the next conversion on the same parser initializes a fresh runtime and reloads the packages, so it cannot be blocked by the old installer lock. After a package timeout, retry downloads for missing Docutils and Pygments use distinct URLs with a `tp-retry` query parameter to avoid reusing a pending browser response. The browser verifies their SHA-256 against the runtime lockfile before installation through temporary Blob URLs. Custom package servers must accept that query parameter. Controlled retry downloads are aborted on failure or deadline expiry and temporary URLs are released. The old internal download is not cancelled; its late completion or rejection does not execute conversion code or replace the new runtime. Their duration still depends on the network, browser and cache. Removing a timed-out script is not a guarantee that the browser cancels its network request; a late factory is reused before starting another request. This recovery does not rerun arbitrary Python code or doctests.

Before executing any Docutils conversion, the parser verifies that both `docutils` and `pygments` appear in Pyodide’s public installed-package registry (package names are compared case-insensitively, including `Pygments`). Pyodide can resolve `loadPackage()` after a failed download. Such failures now reject the conversion with the missing package name, before Docutils can cache an unavailable colorizer. After a settled download error, retrying the same parser loads the missing package and preserves the usable runtime and packages already installed. After a package timeout, the retry uses a fresh runtime instead.

### Automatic equation numbering

Place the TP directive before your display math blocks:

```rst
.. equation-numbering::

.. math:: E = mc^2

.. math:: F = ma
```

The equations receive (1) and (2). Each document has its own counter. The directive accepts `:start:`, `:prefix:` and `:label:`. JavaScript callers can supply `{ equationNumbering: { enabled: true } }` to the parser constructor. An explicit directive takes precedence. Inline math, blocks marked `unnumbered` and formulas with an explicit TeX tag are skipped.

### Author-defined numbering series

To number every musical score in document order, declare a series once:

```rst
.. tp-numbering:: {"score":{"label":"Partition","selector":"tp-abc-music"}}
```

Each series has its own counter. Use a CSS selector to match objects automatically or mark individual objects with `data-numbering="score"`. See the [shared numbering rules](https://github.com/tp-web-lab/tp-utilities#automatic-document-numbering) for captions, exclusions and built-in series.
