# @tp/tp-restructuredtext

Asynchronous reStructuredText parser for the browser, built on Pyodide and
Docutils.

The HTML result is an embeddable fragment without Docutils' automatic `<main>`
wrapper. Document titles, subtitles and content are preserved; an explicit
`main` directive written by the author is preserved too.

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
