// Just enough XML for packages.xml, without losing a byte: every element
// keeps its tags as written and the text between elements stays as it is, so
// what is not changed is written back exactly as it was read.  The device
// and the TAHUNA Tool read the file; neither should see more change than
// the entries of the map at hand.

export type Node = string | Element;

export class Element {
  parent: Element | null = null;
  children: Node[] = [];

  constructor(
    readonly tag: string,
    readonly open: string, // the start tag as written, '' for the document
    public close: string, // the end tag as written, '' when self-closing
  ) {}

  // child elements, all or by tag
  elements(tag?: string): Element[] {
    return this.children.filter((c): c is Element => c instanceof Element && (!tag || c.tag === tag));
  }

  element(tag: string): Element | undefined {
    return this.elements(tag)[0];
  }

  // all elements below this one with the tag, in document order
  find(tag: string): Element[] {
    return this.elements().flatMap((e) => [...(e.tag === tag ? [e] : []), ...e.find(tag)]);
  }

  // the text of a child element ('' if there is none)
  get(tag: string): string {
    return this.element(tag)?.text ?? '';
  }

  get text(): string {
    return this.children.map((c) => (typeof c === 'string' ? decode(c) : c.text)).join('');
  }

  set text(t: string) {
    this.children = [encode(t)];
  }

  // the line break the file uses ('\r\n' or '\n')
  get nl(): string {
    let root: Element = this;
    while (root.parent) root = root.parent;
    return root.toString().includes('\r\n') ? '\r\n' : '\n';
  }

  // the whitespace in front of this element on its line
  get indent(): string {
    const p = this.parent;
    const before = p?.children[p.children.indexOf(this) - 1];
    return typeof before === 'string' ? (/[ \t]*$/.exec(before)?.[0] ?? '') : '';
  }

  // Put `e` on a line of its own after the last child, `indent` in front.
  append(e: Element, indent: string) {
    const last = this.children.at(-1);
    const nl = this.nl;
    e.parent = this;
    if (typeof last === 'string' && /^\s*$/.test(last) && last.includes('\n'))
      this.children.splice(-1, 0, nl + indent, e);
    else this.children.push(nl + indent, e, nl + this.indent);
  }

  // Put `e` on a line of its own after this element.
  after(e: Element) {
    const p = this.parent;
    if (!p) throw new Error('no parent');
    e.parent = p;
    p.children.splice(p.children.indexOf(this) + 1, 0, this.nl + this.indent, e);
  }

  // Take this element out together with its line: the indent in front of it
  // and the line break behind it.
  remove() {
    const p = this.parent;
    if (!p) return;
    const i = p.children.indexOf(this);
    const before = p.children[i - 1];
    const next = p.children[i + 1];
    if (typeof before === 'string') p.children[i - 1] = before.replace(/[ \t]*$/, '');
    if (typeof next === 'string') p.children[i + 1] = next.replace(/^[ \t]*\r?\n?/, '');
    p.children.splice(i, 1);
    this.parent = null;
  }

  toString(): string {
    return this.open + this.children.join('') + this.close;
  }
}

const decode = (s: string) =>
  s.replace(
    /&(lt|gt|quot|apos|amp);/g,
    (_, e) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[e as 'lt'],
  );
const encode = (s: string) =>
  s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c as '&']);

const TOKEN =
  /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<(\/?)([A-Za-z_][\w.:-]*)[^>]*?(\/?)>|[^<]+|</g;

// The document as an element without tags of its own; its children are the
// declaration, the root element and the whitespace around them.
export function parse(xml: string): Element {
  const doc = new Element('', '', '');
  let at = doc;
  for (const m of xml.matchAll(TOKEN)) {
    const [tok, end, tag, self] = m;
    if (!tag) {
      if (tok === '<') throw new Error(`packages.xml: stray '<' at ${m.index}`);
      at.children.push(tok);
    } else if (end) {
      if (at.tag !== tag) throw new Error(`packages.xml: </${tag}> at ${m.index} closes <${at.tag || '?'}>`);
      at.close = tok;
      at = at.parent as Element;
    } else {
      const e = new Element(tag, tok, '');
      e.parent = at;
      at.children.push(e);
      if (!self) at = e;
    }
  }
  if (at !== doc) throw new Error(`packages.xml: <${at.tag}> is not closed`);
  return doc;
}

// An element from text, e.g. a <file> entry to be put into a <content>.
export function element(xml: string): Element {
  const e = parse(xml).elements()[0];
  if (!e) throw new Error('no element');
  e.parent = null;
  return e;
}
