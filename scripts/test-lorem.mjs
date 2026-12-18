// Run after the build with Python 3 and Docutils installed.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { CONVERT_PYTHON } from "../dist/python.js";

function convert(source) {
	const input = {
		tp_rst_source: source,
		tp_rst_component_names: "[]",
		tp_rst_component_role_names: "[]",
		tp_rst_settings: "{}",
		tp_rst_doctest: false,
	};
	return execFileSync("python3", ["-c", [
		"import sys, json",
		"globals().update(json.load(sys.stdin))",
		CONVERT_PYTHON,
		'print(json.loads(tp_rst_result)["html"])',
	].join("\n")], { input: JSON.stringify(input), encoding: "utf8" }).trim();
}

const defaults = convert(".. lorem::");
assert.match(defaults, /^(<p>([A-Z][a-z]+( [a-z]+){3,15}\. ?){3,6}<\/p>\s*){3,5}$/);
const options = "\n   :seed: 42\n   :wordsPerSentence: 4-6\n   :sentences-per-paragraph: 1-2\n   :length: 2-3";
for (const [type, start] of Object.entries({
	p: "<p>Optio curae magni elit nobis sociosqu.</p>",
	ol: "<ol>\n<li>Sequi optio curae magni elit.</li>",
	ul: "<ul>\n<li>Sequi optio curae magni elit.</li>",
	dl: "<dl>\n<dt>Sequi Optio</dt>\n<dd>Magni elit nobis sociosqu.</dd>",
	sentence: "Inventore sequi optio curae magni.",
	title: "Inventore Sequi Optio Curae Magni",
})) {
	const result = convert(".. lorem:: " + type + "\n   :type: ul" + options);
	assert.ok(result.startsWith(start), result);
	assert.equal(convert(".. lorem::\n   :type: " + type + options.replace("wordsPerSentence", "words-per-sentence").replace("sentences-per-paragraph", "sentencesPerParagraph")), result);
}
