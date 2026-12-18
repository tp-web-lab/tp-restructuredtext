import { DICTIONARY } from "./dictionary.js";

/** Docutils directive using the same vocabulary and Mulberry32 stream as tp-asciidoc. */
export const LOREM_PYTHON = String.raw`
import random

class Lorem(Directive):
    optional_arguments = 1
    option_spec = dict.fromkeys(
        ("type", "length", "wordspersentence", "words-per-sentence",
         "sentencesperparagraph", "sentences-per-paragraph"), directives.unchanged_required
    )
    option_spec["seed"] = int
    dictionary = ${JSON.stringify(DICTIONARY)}

    @staticmethod
    def seeded(state):
        mask = 0xffffffff
        while True:
            state = (state + 0x6d2b79f5) & mask
            value = ((state ^ (state >> 15)) * (state | 1)) & mask
            value ^= (value + ((value ^ (value >> 7)) * (value | 61))) & mask
            yield (value ^ (value >> 14)) / 4294967296

    def run(self):
        opts = self.options
        kind = self.arguments[0] if self.arguments else opts.get("type", "p")
        words = opts.get("wordspersentence", opts.get("words-per-sentence", "4-16"))
        sentences = opts.get("sentencesperparagraph", opts.get("sentences-per-paragraph", "3-6"))
        # Reuse the fragment when Docutils reads the source again for HTML.
        key = (self.lineno, self.block_text)
        if key in lorem_fragments:
            return [nodes.raw("", lorem_fragments[key], format="html")]
        draw = self.seeded(opts["seed"]).__next__ if "seed" in opts else random.random
        remaining = 100000

        def count(spec):
            nonlocal remaining
            match = re.fullmatch(r"(\d+)\s*-\s*(\d+)", spec)
            if match:
                low, high = sorted(map(int, match.groups()))
                size = low + int(draw() * (high - low + 1))
            else:
                size = max(0, int(spec)) if re.fullmatch(r"-?\d+", spec) else 1
            remaining -= size
            if remaining < 0:
                raise self.error("Lorem output exceeds the generation limit.")
            return range(size)

        def sample(spec):
            return [self.dictionary[int(draw() * len(self.dictionary))] for _ in count(spec)]

        def title(spec):
            return " ".join(word.capitalize() for word in sample(spec))

        def sentence():
            return " ".join(sample(words)).capitalize() + "."

        if kind == "sentence":
            result = sentence()
        elif kind == "title":
            result = title(words)
        else:
            items = count(opts.get("length", "3-5"))
            if kind in ("ol", "ul"):
                body = "\n".join(f"<li>{sentence()}</li>" for _ in items)
                result = f"<{kind}>\n{body}\n</{kind}>"
            elif kind == "dl":
                body = "\n".join(f"<dt>{title('1-3')}</dt>\n<dd>{sentence()}</dd>" for _ in items)
                result = f"<dl>\n{body}\n</dl>"
            else:
                result = "\n".join("<p>" + " ".join(sentence() for _ in count(sentences)) + "</p>" for _ in items)
        lorem_fragments[key] = result
        return [nodes.raw("", result, format="html")]

lorem_fragments = {}
directives.register_directive("lorem", Lorem)
`;
