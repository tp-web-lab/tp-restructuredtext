# @tp/tp-restructuredtext

Asynchronous reStructuredText parser for the browser, built on Pyodide and
Docutils.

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
