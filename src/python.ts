import { LOREM_PYTHON } from "./extensions/lorem.js";

export const CONVERT_PYTHON = `
import html
import json
import re
import doctest
from io import StringIO
from types import SimpleNamespace

from docutils import nodes, utils
from docutils.core import publish_doctree, publish_parts
from docutils.writers.html5_polyglot import HTMLTranslator, Writer
from docutils.parsers.rst import Directive, directives, roles
from docutils.parsers.rst.directives.body import MathBlock

from docutils.parsers.rst.directives.tables import ListTable, RSTTable

${LOREM_PYTHON}

def cell_alignments(value):
    result = {}
    for entry in value.split(";"):
        match = re.fullmatch(r" *([1-9][0-9]*), *([1-9][0-9]*) *= *(left|center|right)/(top|middle|bottom) *", entry)
        if not match:
            raise ValueError("cell-alignments expects row,column=horizontal/vertical entries separated by semicolons")
        row, column, horizontal, vertical = match.groups()
        coordinate = (int(row), int(column))
        if coordinate in result:
            raise ValueError("Duplicate cell alignment coordinate")
        result[coordinate] = (horizontal, vertical)
    return result

class TableOptions:
    def run(self):
        result = super().run()
        for root in result:
            for table in ([root] if isinstance(root, nodes.table) else root.findall(nodes.table)):
                for key in ("column-widths", "table-width", "table-layout", "cell-borders"):
                    if key in self.options:
                        table[key] = self.options[key]
                if "cell-alignments" in self.options:
                    tgroup = next(child for child in table.children if isinstance(child, nodes.tgroup))
                    rows = [row for group in tgroup.children if isinstance(group, (nodes.thead, nodes.tbody)) for row in group.children if isinstance(row, nodes.row)]
                    occupied, origins = set(), {}
                    for row_index, row in enumerate(rows, 1):
                        column = 1
                        for cell in row.children:
                            while (row_index, column) in occupied:
                                column += 1
                            origins[(row_index, column)] = cell
                            for y in range(row_index, row_index + cell.get("morerows", 0) + 1):
                                for x in range(column, column + cell.get("morecols", 0) + 1):
                                    occupied.add((y, x))
                            column += cell.get("morecols", 0) + 1
                    for coordinate, alignment in self.options["cell-alignments"].items():
                        if coordinate not in origins:
                            raise self.error("Cell alignment must identify an existing cell's top-left origin")
                        origins[coordinate]["tp-cell-alignment"] = alignment
        return result

class TpListTable(TableOptions, ListTable):
    option_spec = {**ListTable.option_spec, **dict.fromkeys(("column-widths", "table-width", "table-layout", "cell-borders"), directives.unchanged_required), "cell-alignments": cell_alignments}

class TpGridTable(TableOptions, RSTTable):
    option_spec = {**RSTTable.option_spec, **dict.fromkeys(("column-widths", "table-width", "table-layout", "cell-borders"), directives.unchanged_required), "cell-alignments": cell_alignments}

directives.register_directive("list-table", TpListTable)
directives.register_directive("table", TpGridTable)

from docutils.parsers.rst.states import Body
if "tp_original_nested_parse" not in globals():
    tp_original_nested_parse = Body.nested_parse
def tp_nested_parse(self, block, input_offset, node, *args, **kwargs):
    if not any(str(line).lstrip().startswith((".. heading-level::", ".. heading-levels::")) for line in block):
        return tp_original_nested_parse(self, block, input_offset, node, *args, **kwargs)
    if args: args = (True, *args[1:])
    else: kwargs["match_titles"] = True
    styles, level = self.memo.title_styles, self.memo.section_level
    self.memo.title_styles, self.memo.section_level = [], 0
    try:
        return tp_original_nested_parse(self, block, input_offset, node, *args, **kwargs)
    finally:
        self.memo.title_styles, self.memo.section_level = styles, level
Body.nested_parse = tp_nested_parse

class HeadingLevel(Directive):
    required_arguments = 1
    has_content = False
    def run(self):
        if self.arguments[0] not in ("1", "2", "3", "4", "5", "6"):
            raise self.error("heading-level expects an integer from 1 to 6")
        self.state.document.settings.initial_header_level = int(self.arguments[0])
        self.state.document.settings.doctitle_xform = False
        return []

directives.register_directive("heading-level", HeadingLevel)


class HeadingLevels(Directive):
    required_arguments = 1
    final_argument_whitespace = True
    has_content = False
    def run(self):
        values = [part.strip() for part in self.arguments[0].split(",")]
        if not values or any(value not in ("1", "2", "3", "4", "5", "6") for value in values):
            raise self.error("heading-levels expects comma-separated levels from 1 to 6")
        self.state.document.settings.tp_heading_levels = [int(value) for value in values]
        self.state.document.settings.doctitle_xform = False
        return []
directives.register_directive("heading-levels", HeadingLevels)

from docutils.parsers.rst.directives.body import CodeBlock
class LiteralCode(CodeBlock):
    option_spec = {**CodeBlock.option_spec, "literal-indent": directives.nonnegative_int, "literal-lines": directives.nonnegative_int}
    def run(self):
        authored_classes = list(self.options.get("class", []))
        if "literal-indent" not in self.options:
            result = super().run()
            if getattr(self.state.document.settings, "tp_pivot", False):
                for node in result:
                    if isinstance(node, nodes.literal_block):
                        node["tp-authored-classes"] = authored_classes
            return result
        original = tp_rst_source.split("\\n")
        directive_line = original[self.lineno - 1]
        prefix = len(directive_line) - len(directive_line.lstrip(" ")) + self.options["literal-indent"]
        count = self.options.get("literal-lines", len(self.content))
        lines = original[self.content_offset:self.content_offset + count]
        if len(lines) != count or any(line.strip() and not line.startswith(" " * prefix) for line in lines):
            raise self.error("literal-indent does not match the code block indentation")
        text = "\\n".join(line[prefix:] if line.strip() else line[prefix:] for line in lines)
        language = self.arguments[0] if self.arguments else "plaintext"
        node = nodes.literal_block(text, text)
        node["tp-authored-classes"] = authored_classes
        node["classes"] = ["code", language, *self.options.get("class", [])]
        if "number-lines" in self.options:
            node["tp-number-start"] = str(self.options["number-lines"] or 1)
        return [node]
directives.register_directive("code", LiteralCode)
directives.register_directive("code-block", LiteralCode)

from docutils.parsers.rst.directives.images import Image, Figure

IMAGE_OPTIONS = ("image-angle", "image-scale", "image-trim", "image-clip", "image-fit", "image-origin", "image-transform", "image-attributes")
LIST_OPTIONS = ("list-label", "list-start", "list-itemsep", "list-topsep", "list-leftmargin", "list-resume", "list-item-labels", "list-item-markup", "list-item-html")
class ImageOptions:
    def run(self):
        result = super().run()
        for root in result:
            for image in ([root] if isinstance(root, nodes.image) else root.findall(nodes.image)):
                for key in IMAGE_OPTIONS:
                    if key in self.options: image[key] = self.options[key]
        return result
class TpImage(ImageOptions, Image):
    option_spec = {**Image.option_spec, **dict.fromkeys(IMAGE_OPTIONS, directives.unchanged_required)}
class TpFigure(ImageOptions, Figure):
    option_spec = {**Figure.option_spec, **dict.fromkeys(IMAGE_OPTIONS, directives.unchanged_required), "figure-layout": directives.unchanged_required}
    def run(self):
        if "figure-layout" not in self.options: return super().run()
        from urllib.parse import unquote
        parts = self.options.pop("figure-layout").split(";")
        match = re.fullmatch(r"([0-9]+):([0-9]+):(inline|blocks)", parts[0])
        if not match: raise self.error("Invalid figure-layout")
        layout = {"index": int(match[1]), "count": int(match[2]), "inline": match[3] == "inline", "attributes": {}, "caption": {}}
        for part in parts[1:]:
            option = re.fullmatch(r"(figure|caption)\\.([^=]+)=(.*)", part)
            if not option or not ATTRIBUTE_NAME.fullmatch(option[2]): raise self.error("Invalid figure-layout attribute")
            layout["attributes" if option[1] == "figure" else "caption"][option[2]] = unquote(option[3])
        images = Image.run(self)
        if len(images) != 1 or not isinstance(images[0], nodes.image): return images
        image = images[0]
        for key in IMAGE_OPTIONS:
            if key in self.options: image[key] = self.options[key]
        figure = nodes.figure()
        figure += image
        self.state.nested_parse(self.content, self.content_offset, figure)
        index, count = layout["index"], layout["count"]
        if not isinstance(index, int) or not isinstance(count, int) or index < 0 or count < 0 or index + count > len(figure):
            raise self.error("Invalid figure caption range")
        if count:
            caption = nodes.caption()
            selected = figure.children[index:index+count]
            if layout.get("inline") and len(selected) == 1 and isinstance(selected[0], nodes.paragraph):
                selected = selected[0].children
            caption.extend(selected)
            caption["tp-native-attributes"] = layout.get("caption", {})
            figure[index:index+count] = [caption]
        figure["tp-native-attributes"] = layout.get("attributes", {})
        if layout.get("attributes", {}).get("id"): figure["ids"] = [layout["attributes"]["id"]]
        return [figure]
class ListOptions(Directive):
    has_content = True
    option_spec = dict.fromkeys(LIST_OPTIONS, directives.unchanged)
    def run(self):
        container = nodes.container()
        self.state.nested_parse(self.content, self.content_offset, container)
        if len(container.children) != 1 or not isinstance(container[0], (nodes.bullet_list, nodes.enumerated_list)):
            raise self.error("list-options expects exactly one native list")
        for key, value in self.options.items(): container[0][key] = value
        if "list-item-markup" in self.options:
            from urllib.parse import unquote
            labels = []
            for entry in self.options["list-item-markup"].split(";"):
                index, source = entry.strip().split("=", 1)
                if not index.isdigit() or int(index) < 1: raise self.error("Invalid list-item-markup")
                children, messages = self.state.inline_text(unquote(source), self.lineno)
                inline = nodes.inline()
                inline.extend(children)
                labels.append((index, inline))
            container[0]["tp-rich-labels"] = labels
            del container[0]["list-item-markup"]
        return container.children

directives.register_directive("image", TpImage)
directives.register_directive("figure", TpFigure)
from docutils.parsers.rst.directives.body import Container
class TpContainer(Container):
    option_spec = {**Container.option_spec, "figure-layout": directives.unchanged_required}
    def run(self):
        if "figure-layout" not in self.options: return super().run()
        layout = self.options.pop("figure-layout")
        container = nodes.container()
        self.state.nested_parse(self.content, self.content_offset, container, match_titles=True)
        return [nodes.raw("", '<tp-native-figure figure-layout="' + html.escape(layout, quote=True) + '">', format="html"), *container.children, nodes.raw("", "</tp-native-figure>", format="html")]
directives.register_directive("container", TpContainer)

directives.register_directive("list-options", ListOptions)


class Media(Directive):
    required_arguments = 1
    has_content = True
    option_spec = dict.fromkeys(("src", "controls", "autoplay", "loop", "muted", "preload", "poster", "aria-label", "width", "height", "id", "sources", "tracks", "fallback-inline", "children-order", "fallback-unwrap", "tp-attributes"), directives.unchanged)
    def run(self):
        if self.arguments[0] not in ("audio", "video"):
            raise self.error("media expects audio or video")
        attrs = {"media": self.arguments[0], **self.options}
        text = "".join(' ' + key + '="' + html.escape(str(value), quote=True) + '"' for key, value in attrs.items())
        container = nodes.container()
        self.state.nested_parse(self.content, self.content_offset, container)
        return [nodes.raw("", "<tp-native-media" + text + ">", format="html"), *container.children, nodes.raw("", "</tp-native-media>", format="html")]
directives.register_directive("media", Media)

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
            value = " ".join(value) if isinstance(value, (list, tuple)) else str(value)
        if not ATTRIBUTE_NAME.fullmatch(name):
            continue
        escaped_name = html.escape(name, quote=True)
        if value is True:
            attributes.append(escaped_name)
        else:
            escaped_value = html.escape(str(value), quote=True)
            attributes.append(f'{escaped_name}="{escaped_value}"')
    return " " + " ".join(attributes) if attributes else ""


# Metadata applies to the next native block, without replacing its structure.
from docutils.transforms import Transform, universal
from docutils.readers.standalone import Reader

class NativeAttributesTransform(Transform):
    default_priority = 215
    def apply(self):
        pending = self.startnode
        parent = pending.parent
        index = parent.index(pending)
        target = next((node for node in parent.children[index + 1:] if isinstance(node, nodes.Element) and not isinstance(node, (nodes.comment, nodes.target, nodes.pending))), None)
        # A directive immediately before a sibling heading belongs to the section
        # being closed in Docutils' tree. Continue in document order across sections.
        scope = parent
        while target is None and isinstance(scope, nodes.section):
            previous = scope
            scope = scope.parent
            if scope is None: break
            offset = scope.index(previous)
            target = next((node for node in scope.children[offset + 1:] if isinstance(node, nodes.Element) and not isinstance(node, (nodes.comment, nodes.target, nodes.pending))), None)
        if target is None:
            raise ValueError("attributes requires a following native block")
        if isinstance(target, nodes.section):
            if "id" in pending.details:
                previous_ids = list(target.get("ids", []))
                for identifier in previous_ids: self.document.ids.pop(identifier, None)
                for name, identifier in list(self.document.nameids.items()):
                    if identifier in previous_ids: self.document.nameids[name] = pending.details["id"]
                target["ids"] = []
            target = target[0]
        target["tp-native-attributes"] = dict(pending.details)
        if "id" in pending.details:
            identifier = pending.details["id"]
            if not isinstance(identifier, str) or not identifier:
                raise ValueError("attributes id requires a nonempty identifier")
            if identifier in self.document.ids and self.document.ids[identifier] is not target:
                raise ValueError("Duplicate attributes id: " + identifier)
            target["ids"] = [identifier]
            self.document.ids[identifier] = target
            self.document.nameids[nodes.fully_normalize_name(identifier)] = identifier
        parent.remove(pending)

class NativeAttributes(Directive):
    has_content = False
    option_spec = AnyOptionSpec()
    def run(self):
        pending = nodes.pending(NativeAttributesTransform, dict(self.options))
        self.state.document.note_pending(pending)
        return [pending]

directives.register_directive("attributes", NativeAttributes)

def native_inline_role(name, rawtext, text, lineno, inliner, options=None, content=None):
    values = dict(options or {})
    classes = values.pop("classes", [])
    if classes is True: classes = []
    if isinstance(classes, str): classes = classes.split()
    node = nodes.inline(rawtext, classes=classes)
    from docutils.parsers.rst.states import Inliner
    nested = Inliner()
    nested.init_customizations(inliner.document.settings)
    memo = SimpleNamespace(document=inliner.document, reporter=inliner.reporter, language=inliner.language)
    children, messages = nested.parse(text.replace(chr(0) + chr(92), chr(92)).replace(chr(0) + chr(96), chr(96)), lineno, memo, node)
    empty = values.pop("tp-empty", "false") == "true"
    if not empty: node.extend(children)
    node["tp-native-attributes"] = values
    return [node], messages
native_inline_role.options = AnyOptionSpec()
roles.generic_custom_role = native_inline_role

# Keep reference names distinct until Docutils has resolved them. HTML IDs are
# restored by ExactTargets before reference resolution, not inferred from casing.
if "tp_original_note_target" not in globals():
    tp_original_note_target = nodes.document.note_explicit_target
tp_exact_names = {}
def exact_note_target(document, target, *args, **kwargs):
    raw = target.rawsource or ""
    match = re.match(r"^\\.\\. _(?:\`([^\`]+)\`|([^:]+)):\\s*$", raw.strip())
    if match and not target.get("refuri") and not target.get("refname"):
        exact = match.group(1) or match.group(2)
        if re.fullmatch(r"[A-Za-z_][A-Za-z0-9_.-]*", exact):
            internal = tp_exact_names.setdefault(exact, "tp-exact-target-" + str(len(tp_exact_names)))
            target["names"] = [internal]
    return tp_original_note_target(document, target, *args, **kwargs)
nodes.document.note_explicit_target = exact_note_target

class ExactTargets(Transform):
    default_priority = 249
    def apply(self):
        for reference in self.document.findall(nodes.reference):
            if "refname" not in reference: continue
            raw = reference.rawsource.rstrip("_").strip("\`")
            nested = re.search(r"<([^<>]+)_>$", raw)
            exact = nested.group(1) if nested else raw
            candidates = [name for name in tp_exact_names if nodes.fully_normalize_name(name) == reference["refname"]]
            if exact not in tp_exact_names:
                if len(candidates) == 1: exact = candidates[0]
                elif len(candidates) > 1: raise ValueError("Ambiguous target reference: " + raw)
            if exact in tp_exact_names:
                reference["refname"] = tp_exact_names[exact]
                self.document.note_refname(reference)
        for target in self.document.findall(nodes.target):
            raw = target.rawsource or ""
            if not raw and target.line:
                raw = tp_rst_source.splitlines()[target.line - 1].strip()
            match = re.match(r"^\\.\\. _(?:\`([^\`]+)\`|([^:]+)):\\s*$", raw.strip())
            if not match or target.get("refuri") or target.get("refname"): continue
            exact = match.group(1) or match.group(2)
            if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_.-]*", exact): continue
            siblings = target.parent.children
            following = next((item for item in siblings[siblings.index(target) + 1:] if not isinstance(item, (nodes.target, nodes.comment, nodes.pending))), None)
            if isinstance(following, nodes.section):
                for identifier in following.get("ids", []):
                    self.document.ids.pop(identifier, None)
                following["ids"] = []
            previous = list(target.get("ids", []))
            existing = self.document.ids.get(exact)
            if existing is not None and existing is not target:
                if isinstance(existing, nodes.section) and nodes.fully_normalize_name(exact) in existing.get("names", []) and not existing.get("tp-native-attributes"):
                    existing["ids"] = [value for value in existing.get("ids", []) if value != exact]
                    self.document.ids.pop(exact, None)
                else:
                    raise ValueError("Duplicate exact target: " + exact)
            for identifier in previous:
                self.document.ids.pop(identifier, None)
            target["ids"] = [exact]
            self.document.ids[exact] = target
            for name, identifier in list(self.document.nameids.items()):
                if identifier in previous: self.document.nameids[name] = exact

# A heading with an exact authored ID owns the target instead of its section.
# Docutils Contents still expects section IDs while building its references.
from docutils.transforms import parts
if not hasattr(parts.Contents, "tp_original_build_contents"):
    parts.Contents.tp_original_build_contents = parts.Contents.build_contents
    def build_contents_with_heading_ids(self, node, *args, **kwargs):
        patched = []
        for section in node.findall(nodes.section):
            if not section.get("ids") and len(section) and isinstance(section[0], nodes.title) and section[0].get("ids"):
                patched.append(section)
                section["ids"] = list(section[0]["ids"])
        try:
            return self.tp_original_build_contents(node, *args, **kwargs)
        finally:
            for section in patched: section["ids"] = []
    parts.Contents.build_contents = build_contents_with_heading_ids

class FragmentReader(Reader):
    def get_transforms(self):
        # A rendered fragment can begin/end with a native transition.
        return [transform for transform in super().get_transforms() if transform.__name__ != "Transitions"] + [ExactTargets]

class WebComponentDirective(Directive):
    has_content = True
    optional_arguments = 0
    final_argument_whitespace = False
    option_spec = AnyOptionSpec()

    def run(self):
        tag_name = self.name.lower()
        # Explicit alias leaves the native Docutils table directive untouched.
        if tag_name in {"html-table", "html-figure", "html-header", "html-footer"}:
            tag_name = tag_name[5:]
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
        if tag_name in {"p", "h1", "h2", "h3", "h4", "h5", "h6"}:
            children = [item for child in content.children for item in (child.children if isinstance(child, nodes.paragraph) else [child])]
            return [opening, *children, closing]
        return [opening, *content.children, closing]


for component_name in component_names:
    if component_name not in ("attributes", "heading-level", "heading-levels", "list-options", "media", "code", "code-block"):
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
    # Explicit aliases preserve native Docutils roles while allowing HTML attributes.
    if tag_name in {"html-strong", "html-code", "html-sub", "html-sup"}:
        tag_name = tag_name[5:]
    def web_component_role(
        name,
        rawtext,
        text,
        lineno,
        inliner,
        options=None,
        content=None,
    ):
        if tag_name in {"strong", "b", "em", "i"}:
            # Parse nested inline content instead of exposing role markup as text.
            node, messages = native_inline_role(name, rawtext, text, lineno, inliner, options, content)
            original = node[0]
            result = (nodes.strong if tag_name in {"strong", "b"} else nodes.emphasis)(rawtext)
            result.attributes.update(original.attributes)
            result.extend(original.children)
            return [result], messages
        values = dict(options or {})
        if values.pop("tp-empty", "false") == "true": text = ""
        attributes = serialize_attributes(values)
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
    def starttag(self, node, tagname, suffix="\\n", empty=False, **attributes):
        native = node.get("tp-native-attributes", {})
        if native:
            if native.get("id"): node["ids"] = [str(native["id"])]
            attributes.update({key: ("" if value is True else value) for key, value in native.items() if key != "id" and ATTRIBUTE_NAME.fullmatch(key)})
        if getattr(self.settings, "tp_pivot", False):
            authored = list(node.get("tp-authored-classes", node.get("classes", [])))
            provenance = {key: ("" if value is True else value) for key, value in native.items()}
            if authored: provenance["class"] = " ".join(authored)
            if provenance: attributes["data-tp-pivot-authored"] = json.dumps(provenance)
        return super().starttag(node, tagname, suffix, empty, **attributes)

    def visit_raw(self, node):
        if not getattr(self.settings, "tp_pivot", False) or "html" not in node.get("format", ""):
            return super().visit_raw(node)
        from html.parser import HTMLParser
        text = node.astext()
        offsets = [0]
        for line in text.splitlines(keepends=True):
            offsets.append(offsets[-1] + len(line))
        class RawMarkers(HTMLParser):
            def __init__(self):
                super().__init__(convert_charrefs=False)
                self.positions = []
            def handle_starttag(self, tag, attrs):
                line, column = self.getpos()
                raw = self.get_starttag_text()
                position = offsets[line - 1] + column + len(raw) - (2 if raw.endswith("/>") else 1)
                self.positions.append(position)
        parser = RawMarkers()
        parser.feed(text)
        for position in reversed(parser.positions):
            text = text[:position] + " data-tp-pivot-authored=" + chr(39) + json.dumps({"*": "true"}) + chr(39) + text[position:]
        self.body.append(text)
        raise nodes.SkipNode

    def visit_figure(self, node):
        self.body.append(self.starttag(node, "figure"))
    def depart_figure(self, node):
        self.body.append("</figure>\\n")
    def visit_caption(self, node):
        self.body.append(self.starttag(node, "figcaption", ""))
    def depart_caption(self, node):
        self.body.append("</figcaption>\\n")

    def visit_literal(self, node):
        self.body.append(self.starttag(node, "code", "") + self.encode(node.astext()) + "</code>")
        raise nodes.SkipNode

    def visit_title(self, node):
        levels = getattr(self.document.settings, "tp_heading_levels", [])
        if not levels or not isinstance(node.parent, nodes.section):
            return super().visit_title(node)
        index = getattr(self, "tp_title_index", 0)
        if index >= len(levels):
            raise ValueError("Not enough heading-levels entries")
        self.tp_title_index = index + 1
        saved = self.initial_header_level
        self.initial_header_level = levels[index] - self.section_level + 1
        try:
            return super().visit_title(node)
        finally:
            self.initial_header_level = saved

    def visit_image(self, node):
        offset = len(self.body)
        super().visit_image(node)
        self.add_options(offset, "img", node, IMAGE_OPTIONS)
    def visit_bullet_list(self, node):
        offset = len(self.body)
        super().visit_bullet_list(node)
        self.add_options(offset, "ul", node, LIST_OPTIONS)
    def visit_enumerated_list(self, node):
        offset = len(self.body)
        super().visit_enumerated_list(node)
        self.add_options(offset, "ol", node, LIST_OPTIONS)
    def add_options(self, offset, tag, node, keys):
        if "tp-rich-labels" in node:
            from urllib.parse import quote
            labels = []
            for index, label in node["tp-rich-labels"]:
                begin = len(self.body)
                label.walkabout(self)
                rendered = "".join(self.body[begin:])
                del self.body[begin:]
                labels.append(index + "=" + quote(rendered, safe=""))
            node["list-item-html"] = ";".join(labels)
        attributes = "".join(' ' + key + '="' + html.escape(str(node[key]), quote=True) + '"' for key in keys if key in node)
        for index in range(offset, len(self.body)):
            self.body[index] = self.body[index].replace("<" + tag, "<" + tag + attributes, 1)

    def visit_entry(self, node):
        offset = len(self.body)
        super().visit_entry(node)
        if "tp-cell-alignment" in node:
            horizontal, vertical = node["tp-cell-alignment"]
            for index in range(offset, len(self.body)):
                self.body[index] = re.sub(r"<(td|th)(?=[ >])", lambda match: match.group(0) + ' style="text-align:' + horizontal + ';vertical-align:' + vertical + '"', self.body[index], count=1)

    def visit_table(self, node):
        offset = len(self.body)
        super().visit_table(node)
        attributes = "".join(' data-tp-' + key + '="' + html.escape(node[key], quote=True) + '"' for key in ("column-widths", "table-width", "table-layout", "cell-borders") if key in node)
        if attributes:
            for index in range(offset, len(self.body)):
                self.body[index] = self.body[index].replace("<table", "<table" + attributes, 1)

    def visit_literal_block(self, node):
        numbers = [item for item in node.findall(nodes.inline) if "ln" in item.get("classes", [])]
        if not numbers and "tp-number-start" not in node:
            return super().visit_literal_block(node)
        start = node.get("tp-number-start") or numbers[0].astext().strip()
        literal = node.deepcopy()
        for item in list(literal.findall(nodes.inline)):
            if "ln" in item.get("classes", []):
                item.parent.remove(item)
        language = next((value for value in node.get("classes", []) if value not in ("code", "tp-dark", "tp-light")), "plaintext")
        theme = next((value for value in node.get("classes", []) if value in ("tp-dark", "tp-light")), "")
        self.body.append('<tp-code-editor' + (' class="' + theme + '"' if theme else '') + ' readonly line-numbers line-number-start="' + html.escape(start, quote=True)
                         + '" language="' + html.escape(language, quote=True)
                         + '" value="' + html.escape(literal.astext(), quote=True) + '"></tp-code-editor>')
        raise nodes.SkipNode

    def depart_document(self, node):
        super().depart_document(node)
        # Omit only the document wrapper appended by Docutils. Keep titles,
        # document information, decorations, and any author-provided main tag.
        self.html_body = (
            [f'<span id="{html.escape(identifier, quote=True)}"></span>' for identifier in node.get("ids", [])]
            + self.body_prefix[1:-1] + self.body_pre_docinfo + self.docinfo
            + self.body + self.body_suffix[1:-1]
        )


fragment_writer = Writer()
fragment_writer.translator_class = FragmentHTMLTranslator
document = publish_doctree(source=source, reader=FragmentReader(), settings_overrides=settings)
html_output = publish_parts(
    source=source,
    writer=fragment_writer,
    reader=FragmentReader(),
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
