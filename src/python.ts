export const CONVERT_PYTHON = `
import html
import json
import re
import doctest
from io import StringIO

from docutils import nodes, utils
from docutils.core import publish_doctree, publish_parts
from docutils.writers.html5_polyglot import HTMLTranslator, Writer
from docutils.parsers.rst import Directive, directives, roles
from docutils.parsers.rst.directives.body import MathBlock

source = tp_rst_source
settings = json.loads(tp_rst_settings)
component_names = json.loads(tp_rst_component_names)
component_role_names = json.loads(tp_rst_component_role_names)

# Keep native Docutils semantics (including MathML overrides) for LaTeX.
roles.register_local_role("latexmath", roles.math_role)
directives.register_directive("latexmath", MathBlock)


def asciimath_node(rawtext, text, display, options):
    tag = "div" if display else "span"
    options = dict(options)
    if "class" in options:
        options["classes"] = options.pop("class")
    attributes = serialize_attributes({
        **options,
        "data-mathjax-asciimath": text,
        "data-mathjax-display": str(display).lower(),
    })
    return nodes.raw(rawtext, f"<{tag}{attributes}></{tag}>", format="html")


def asciimath_role(name, rawtext, text, lineno, inliner, options=None, content=None):
    return [asciimath_node(rawtext, utils.unescape(text, restore_backslashes=True), False, options or {})], []


asciimath_role.options = {"class": directives.class_option}
roles.register_local_role("asciimath", asciimath_role)


class AsciiMathDirective(Directive):
    has_content = True
    optional_arguments = 1
    final_argument_whitespace = True
    option_spec = {"class": directives.class_option}

    def run(self):
        if not self.arguments:
            self.assert_has_content()
        text = "\\n".join(self.arguments + list(self.content))
        return [asciimath_node(self.block_text, text, True, self.options)]


directives.register_directive("asciimath", AsciiMathDirective)

VOID_ELEMENTS = {
    "area", "base", "br", "col", "embed", "hr", "img", "input", "link",
    "meta", "param", "source", "track", "wbr",
}
RAW_TEXT_ELEMENTS = {"script", "style", "textarea", "template"}
ATTRIBUTE_NAME = re.compile(r"^[A-Za-z_:][A-Za-z0-9_.:-]*$")


def option_value(argument):
    return True if argument is None else argument


class AnyOptionSpec(dict):
    def __bool__(self):
        return True

    def __contains__(self, key):
        return True

    def __getitem__(self, key):
        return option_value


def serialize_attributes(options):
    attributes = []
    for name, value in options.items():
        if name == "classes":
            name = "class"
            value = " ".join(value)
        if not ATTRIBUTE_NAME.fullmatch(name):
            continue
        escaped_name = html.escape(name, quote=True)
        if value is True:
            attributes.append(escaped_name)
        else:
            escaped_value = html.escape(str(value), quote=True)
            attributes.append(f'{escaped_name}="{escaped_value}"')
    return " " + " ".join(attributes) if attributes else ""


class WebComponentDirective(Directive):
    has_content = True
    optional_arguments = 0
    final_argument_whitespace = False
    option_spec = AnyOptionSpec()

    def run(self):
        tag_name = self.name.lower()
        suffix = serialize_attributes(self.options)
        opening = nodes.raw("", f"<{tag_name}{suffix}>", format="html")

        if tag_name in VOID_ELEMENTS:
            return [opening]

        if tag_name in RAW_TEXT_ELEMENTS:
            source_text = "\\n".join(self.content)
            content = nodes.raw("", source_text, format="html")
            closing = nodes.raw("", f"</{tag_name}>", format="html")
            return [opening, content, closing]

        content = nodes.container()
        self.state.nested_parse(self.content, self.content_offset, content)
        closing = nodes.raw("", f"</{tag_name}>", format="html")
        return [opening, *content.children, closing]


for component_name in component_names:
    directives.register_directive(component_name, WebComponentDirective)


class RstViewerDirective(Directive):
    has_content = True
    option_spec = {
        "allow-script": directives.flag,
        "data-tp-source": directives.unchanged,
        "label": directives.unchanged,
        "layout": directives.unchanged,
    }

    def run(self):
        layout = self.options.get("layout", "both")
        if layout not in {"both", "source", "output"}:
            layout = "both"
        allow_script = "allow-script" in self.options
        source_context = self.options.get("data-tp-source", "")
        label = self.options.get("label", "")
        source_text = "\\n".join(self.content)
        source_attribute = (
            ' data-tp-source="' + html.escape(source_context, quote=True) + '"'
            if source_context else ""
        )

        output = (
            '<div class="tp-rstviewer"'
            + ' data-rstviewer-layout="' + layout + '"'
            + ' data-rstviewer-allow-script="' + str(allow_script).lower() + '"'
            + ' data-rstviewer-label="' + html.escape(label, quote=True) + '"'
            + source_attribute
            + '>'
            + '<template class="tp-rstviewer-source">'
            + html.escape(source_text)
            + '</template>'
            + '<div class="tp-rstviewer-toolbar">'
            + '<label><select class="tp-rstviewer-layout" aria-label="Layout">'
            + '<option value="both"' + (' selected' if layout == 'both' else '') + '>Both</option>'
            + '<option value="source"' + (' selected' if layout == 'source' else '') + '>Source only</option>'
            + '<option value="output"' + (' selected' if layout == 'output' else '') + '>Output only</option>'
            + '</select></label>'
            + '<label><select class="tp-rstviewer-mode" aria-label="Output mode">'
            + '<option value="render">Rendered HTML</option>'
            + '<option value="html">HTML code</option>'
            + '</select></label></div>'
            + '<div class="tp-rstviewer-start">'
            + '<div class="tp-rstviewer-start-controls"></div>'
            + '<div class="tp-rstviewer-source-output"></div></div>'
            + '<div class="tp-rstviewer-end">'
            + '<div class="tp-rstviewer-output"></div></div></div>'
        )
        return [nodes.raw("", output, format="html")]


directives.register_directive("rstviewer", RstViewerDirective)


def create_web_component_role(tag_name):
    def web_component_role(
        name,
        rawtext,
        text,
        lineno,
        inliner,
        options=None,
        content=None,
    ):
        attributes = serialize_attributes(options or {})
        if tag_name in VOID_ELEMENTS:
            output = f"<{tag_name}{attributes}>"
        else:
            escaped_text = html.escape(text)
            output = f"<{tag_name}{attributes}>{escaped_text}</{tag_name}>"
        return [nodes.raw(rawtext, output, format="html")], []

    web_component_role.options = AnyOptionSpec()
    return web_component_role


for component_role_name in component_role_names:
    roles.register_local_role(
        component_role_name,
        create_web_component_role(component_role_name),
    )


def node_to_data(node):
    if isinstance(node, nodes.Text):
        return {"type": node.__class__.__name__, "source": str(node)}
    data = {
        "type": node.__class__.__name__,
        "attributes": dict(node.attributes),
    }
    children = [node_to_data(child) for child in node.children]
    if children:
        data["children"] = children
    if not children and node.astext():
        data["source"] = node.astext()
    return data


class FragmentHTMLTranslator(HTMLTranslator):
    def depart_document(self, node):
        super().depart_document(node)
        # Omit only the document wrapper appended by Docutils. Keep titles,
        # document information, decorations, and any author-provided main tag.
        self.html_body = (
            self.body_prefix[1:-1] + self.body_pre_docinfo + self.docinfo
            + self.body + self.body_suffix[1:-1]
        )


fragment_writer = Writer()
fragment_writer.translator_class = FragmentHTMLTranslator
document = publish_doctree(source=source, settings_overrides=settings)
html_output = publish_parts(
    source=source,
    writer=fragment_writer,
    settings_overrides={**settings, "output_encoding": "unicode"},
)["html_body"]

doctest_result = None
if tp_rst_doctest:
    doctest_globals = {}
    block_results = []
    for index, block in enumerate(document.findall(nodes.doctest_block)):
        output = StringIO()
        test = doctest.DocTestParser().get_doctest(
            block.astext(), doctest_globals, f"block-{index + 1}", "<restructuredtext>", 0
        )
        runner = doctest.DocTestRunner(verbose=False)
        result = runner.run(test, out=output.write, clear_globs=False)
        block_results.append({
            "index": index,
            "attempted": result.attempted,
            "passed": result.attempted - result.failed,
            "failed": result.failed,
            "output": output.getvalue(),
        })

    attempted = sum(block["attempted"] for block in block_results)
    failed = sum(block["failed"] for block in block_results)
    doctest_result = {
        "attempted": attempted,
        "passed": attempted - failed,
        "failed": failed,
        "blocks": block_results,
    }

result_data = {
    "html": html_output,
    "ast": node_to_data(document),
}
if doctest_result is not None:
    result_data["doctest"] = doctest_result

tp_rst_result = json.dumps(result_data, default=str)
`;
