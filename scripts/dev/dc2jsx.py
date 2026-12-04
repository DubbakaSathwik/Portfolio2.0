"""
Dev tool (not shipped): converts a Design Component template (<x-dc> markup with {{vals}},
<sc-for>, <sc-if>) into JSX text, so the design's exact markup and class names can be ported by
hand into typed React components. Usage:
  python3 -I scripts/dev/dc2jsx.py design/handoff/design-source/Main.dc.html > /tmp/main.jsx
"""
import re
import sys

VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'}
RENAME = {'class': 'className', 'for': 'htmlFor', 'tabindex': 'tabIndex', 'readonly': 'readOnly', 'maxlength': 'maxLength',
          'autocomplete': 'autoComplete', 'xlink:href': 'xlinkHref', 'xml:space': 'xmlSpace', 'enterkeyhint': 'enterKeyHint',
          'inputmode': 'inputMode', 'spellcheck': 'spellCheck', 'autofocus': 'autoFocus', 'colspan': 'colSpan',
          'rowspan': 'rowSpan', 'srcset': 'srcSet', 'crossorigin': 'crossOrigin', 'novalidate': 'noValidate'}
VAL = re.compile(r'\{\{\s*([^}]+?)\s*\}\}')


def camel(name):
    if name.startswith('aria-') or name.startswith('data-'):
        return name
    if name in RENAME:
        return RENAME[name]
    return re.sub(r'-([a-z])', lambda m: m.group(1).upper(), name)


def expr(v):
    """{{a.b}} → v.a.b, unless it starts with a loop variable."""
    v = v.strip()
    head = re.split(r'[.\[]', v)[0]
    if head in LOOP_VARS or head in ('true', 'false') or re.match(r'^[\d"\']', head):
        return v
    return 'v.' + v


LOOP_VARS = []


def attr_value(name, raw):
    if raw is None:
        return '{true}'
    if name == 'style':
        return style_obj(raw)
    parts = VAL.split(raw)
    if len(parts) == 3 and parts[0] == '' and parts[2] == '':
        return '{' + expr(parts[1]) + '}'
    if len(parts) > 1:
        out = ''
        for i, p in enumerate(parts):
            out += ('${' + expr(p) + '}') if i % 2 else p.replace('`', '\\`')
        return '{`' + out + '`}'
    return '"' + raw.replace('"', '&quot;') + '"'


def style_obj(raw):
    m = VAL.fullmatch(raw.strip())
    if m:
        return '{css(' + expr(m.group(1)) + ')}'
    decls = [d for d in raw.split(';') if d.strip()]
    items = []
    for d in decls:
        if ':' not in d:
            continue
        k, val = d.split(':', 1)
        k = k.strip()
        key = k if k.startswith('--') else re.sub(r'-([a-z])', lambda m: m.group(1).upper(), k)
        val = val.strip()
        parts = VAL.split(val)
        if len(parts) > 1:
            s = ''.join(('${' + expr(p) + '}') if i % 2 else p for i, p in enumerate(parts))
            items.append("'%s': `%s`" % (key, s))
        else:
            items.append("'%s': '%s'" % (key, val.replace("'", "\\'")))
    return '{{' + ', '.join(items) + '}}'


TOKEN = re.compile(r'<!--.*?-->|<[^>]+>|[^<]+', re.S)
ATTR = re.compile(r'([^\s=/>]+)(?:\s*=\s*"([^"]*)")?')


def convert(src):
    out = []
    for tok in TOKEN.findall(src):
        if tok.startswith('<!--'):
            out.append('{/*' + tok[4:-3] + '*/}')
        elif tok.startswith('</'):
            name = tok[2:-1].strip()
            if name == 'sc-for':
                LOOP_VARS.pop()
                out.append('</Fragment>))}')
            elif name == 'sc-if':
                out.append('</>)}')
            else:
                out.append(tok)
        elif tok.startswith('<'):
            self_close = tok.endswith('/>')
            body = tok[1:-2] if self_close else tok[1:-1]
            name = body.split(None, 1)[0]
            attrs = ATTR.findall(body[len(name):])
            if name == 'sc-for':
                a = {k: v for k, v in attrs}
                lst = VAL.search(a['list']).group(1)
                var = a.get('as', 'item')
                out.append('{(' + expr(lst) + ' ?? []).map((' + var + ', ' + var + 'I) => (<Fragment key={' + var + 'I}>')
                LOOP_VARS.append(var)
                continue
            if name == 'sc-if':
                a = {k: v for k, v in attrs}
                cond = VAL.search(a['value']).group(1)
                out.append('{' + expr(cond) + ' && (<>')
                continue
            parts = [name]
            for k, v in attrs:
                if k.startswith('hint-'):
                    continue
                raw = v if '="' in body[body.find(k):body.find(k) + len(k) + 3] else (v or None)
                parts.append(camel(k) + '=' + attr_value(k, raw))
            closing = ' />' if (self_close or name in VOID) else '>'
            out.append('<' + ' '.join(parts) + closing)
        else:
            text = VAL.sub(lambda m: '{' + expr(m.group(1)) + '}', tok)
            out.append(text.replace('{{', '{').replace('}}', '}'))
    return ''.join(out)


if __name__ == '__main__':
    s = open(sys.argv[1], encoding='utf8').read()
    i, j = s.index('</helmet>') + len('</helmet>'), s.index('</x-dc>')
    print(convert(s[i:j]))
