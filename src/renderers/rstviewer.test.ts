import { describe, expect, it } from "vitest";

import { extractRstViewerExamples } from "./rstviewer.js";

describe("extractRstViewerExamples", () => {
	it("extracts and dedents named examples", () => {
		const source = `.. example:: Basic usage

   A **basic** example.

.. example:: Advanced example

   .. tp-callout::
      :variant: info

      Advanced content.
`;

		expect(extractRstViewerExamples(source)).toEqual([
			{ label: "Basic usage", source: "A **basic** example." },
			{
				label: "Advanced example",
				source: ".. tp-callout::\n   :variant: info\n\n   Advanced content.",
			},
		]);
	});
});
