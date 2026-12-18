# @tp/tp-restructuredtext

**tp-restructuredtext** runs [Docutils](https://docutils.sourceforge.io/) in
the browser with [Pyodide](https://pyodide.org/). It converts reStructuredText
to [**semantic HTML**](https://developer.mozilla.org/en-US/curriculum/core/semantic-html/)
and gives you access to the document tree.

**tp-restructuredtext** is CSS-agnostic. You can keep the browser’s default
styles, write your own CSS or use [Water.css](https://watercss.kognise.dev/),
[Simple.css](https://simplecss.org/) or [matcha.css](https://matcha.mizu.sh/).
These stylesheets work with standard HTML elements without extra classes.

**tp-restructuredtext** supports [**standard HTML custom elements**](https://developer.mozilla.org/en-US/docs/Web/API/Web_components/Using_custom_elements).
Use directives for blocks and interpreted text roles for inline elements.
Custom elements can use the light DOM or a shadow DOM. To use a component
that exists only in a framework’s virtual DOM, first expose it as a custom element.

**tp-restructuredtext** is published under the [European Union Public Licence (EUPL) 1.2](./LICENSE).

**Documentation** : [https://tp-web-lab.github.io/tp-docs/restructuredtext/](https://tp-web-lab.github.io/tp-docs/restructuredtext/)

## Quick start

Import the package in a browser module. The first call downloads Pyodide,
Docutils and Pygments. Later calls share the initialized Python runtime.

```js
import { parse, convert } from "@tp/tp-restructuredtext";

const source = "Hello, **Docutils**!";
const tree = await parse(source);
console.log(tree.type); // document

const html = await convert(source);
console.log(html); // <p>Hello, <strong>Docutils</strong>!</p>
```

## Choosing a function

| Result | Call |
| --- | --- |
| Document tree | `parse(source)` |
| HTML fragment | `convert(source)` or `render(source)` |
| Both in one pass | `parser.renderDocument(source)` |

Create a parser to customize Docutils settings or reuse both results.

```js
import { TpRestructuredTextParser } from "@tp/tp-restructuredtext";

const parser = new TpRestructuredTextParser();
const { ast, html } = await parser.renderDocument("Hello, **Docutils**!");
```

## Interactive viewer

Use the `rstviewer` directive to show source alongside its rendering.
After inserting the HTML, initialize the viewers in the containing element.

```js
import { convert, renderRstViewers } from "@tp/tp-restructuredtext";

const root = document.querySelector("main");
root.innerHTML = await convert(".. rstviewer::\n\n   Hello, **Docutils**!");
await renderRstViewers(root);
```

Only render trusted documents directly. Raw HTML is enabled by default.
Python doctests and scripts inside viewers require explicit opt-in.
