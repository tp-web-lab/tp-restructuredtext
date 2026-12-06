import { describe, expect, it } from "vitest";

import {
	findWebComponentDirectives,
	findWebComponentRoles,
} from "./web-component.js";

describe("findWebComponentDirectives", () => {
	it("recognizes the HTML table alias without overriding Docutils table", () => {
		expect(
			findWebComponentDirectives(".. table:: Caption\n\n.. html-table::\n"),
		).toEqual(["html-table"]);
	});
	it("finds standard HTML and custom-element directives", () => {
		const source = `
.. div::
   :class: card

.. script::
   :type: tp/restructuredtext

   A raw reStructuredText source.

.. tp-markdown::
   :boolattr:

.. note:: Native Docutils directive
`;

		expect(findWebComponentDirectives(source)).toEqual([
			"div",
			"script",
			"tp-markdown",
		]);
	});

	it("deduplicates and normalizes names", () => {
		expect(findWebComponentDirectives(".. TP-CARD::\n\n.. tp-card::")).toEqual([
			"tp-card",
		]);
	});

	it("finds document, metadata, and raw-text HTML elements", () => {
		const source = `
.. html::

.. head::

.. link::

.. script::

.. style::

.. textarea::

.. template::

.. body::
`;

		expect(findWebComponentDirectives(source)).toEqual([
			"html",
			"head",
			"link",
			"script",
			"style",
			"textarea",
			"template",
			"body",
		]);
	});

	it("preserves native Docutils directives when their names overlap HTML", () => {
		const source = `
.. code-block:: javascript

.. list-table:: Languages

.. csv-table:: Languages

.. figure:: image.png

.. table:: Values

.. meta::
   :description lang=en: Demo

.. section-numbering::

.. code:: python

.. header:: Header

.. footer:: Footer

.. title:: Document title
`;

		expect(findWebComponentDirectives(source)).toEqual([]);
	});
});

describe("findWebComponentRoles", () => {
	it("preserves native interpreted roles and their derived roles", () => {
		const source =
			":title-reference:`A book` :pep-reference:`287` :rfc-reference:`2822` :code:`x`\n.. role:: js(code)\n   :language: javascript";
		expect(findWebComponentRoles(source)).toEqual([]);
	});

	it("finds direct roles and component bases in role definitions", () => {
		const source = `
:tp-badge:\`Ready\`

.. role:: success(tp-badge)
   :variant: success

:success:\`Configured\`
:strong:\`Native inline element\`
`;

		expect(findWebComponentRoles(source)).toEqual(["tp-badge"]);
	});

	it("finds phrasing, embedded, ruby, and void HTML roles", () => {
		const source = `
:mark:\`highlight\`
:img:\`ignored\`
:ruby:\`漢\`
:rp:\`(\`
:rt:\`kan\`
:input:\`ignored\`
`;

		expect(findWebComponentRoles(source)).toEqual([
			"mark",
			"img",
			"ruby",
			"rp",
			"rt",
			"input",
		]);
	});
});
