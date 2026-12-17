import { DOMParser, XMLSerializer, type Document, type Element, type Node } from '@xmldom/xmldom';

export type { Document, Element, Node };

const ELEMENT_NODE = 1;
const TEXT_NODE = 3;

/**
 * Lê um XML estrito: qualquer aviso ou erro de leitura vira exceção.
 * (O `.als` do Live é XML bem formado; o que não for, não é um projeto utilizável.)
 */
export function parseXml(text: string): Document {
  const parser = new DOMParser({
    onError: (level, message) => {
      throw new Error(`${level}: ${message}`);
    },
  });
  return parser.parseFromString(text, 'text/xml');
}

export function serializeXml(document: Document): string {
  return new XMLSerializer().serializeToString(document);
}

function isElement(node: Node): node is Element {
  return node.nodeType === ELEMENT_NODE;
}

/** Elementos filhos diretos (não os descendentes), opcionalmente de uma só tag. */
export function childElements(parent: Element, tag?: string): Element[] {
  const found: Element[] = [];
  for (let node = parent.firstChild; node !== null; node = node.nextSibling) {
    if (isElement(node) && (tag === undefined || node.tagName === tag)) found.push(node);
  }
  return found;
}

export function childElement(parent: Element, tag: string): Element | undefined {
  for (let node = parent.firstChild; node !== null; node = node.nextSibling) {
    if (isElement(node) && node.tagName === tag) return node;
  }
  return undefined;
}

/** Desce por uma sequência de tags filhas; `undefined` se algum passo não existir. */
export function descend(parent: Element, ...path: string[]): Element | undefined {
  let current: Element | undefined = parent;
  for (const tag of path) {
    if (current === undefined) return undefined;
    current = childElement(current, tag);
  }
  return current;
}

/** O atributo `Value` de um filho direto (o padrão do Ableton: `<Tag Value="..." />`). */
export function valueOf(parent: Element, tag: string): string | undefined {
  return childElement(parent, tag)?.getAttribute('Value') ?? undefined;
}

/** Descendentes (em qualquer nível) com a tag dada, em ordem de documento. */
export function descendants(root: Element, tag: string): Element[] {
  const found: Element[] = [];
  const list = root.getElementsByTagName(tag);
  for (let i = 0; i < list.length; i++) {
    const item = list.item(i);
    if (item !== null) found.push(item);
  }
  return found;
}

/**
 * Forma canônica de um nó para comparar documentos pela estrutura, não pelo texto: ignora
 * indentação e o estilo de aspas/auto-fechamento, mas mantém ordem de elementos e atributos.
 */
export function canonicalXml(node: Node): string {
  if (isElement(node)) {
    const attributes: string[] = [];
    for (let i = 0; i < node.attributes.length; i++) {
      const attribute = node.attributes.item(i);
      if (attribute !== null) attributes.push(`${attribute.name}=${JSON.stringify(attribute.value)}`);
    }
    const children: string[] = [];
    for (let child = node.firstChild; child !== null; child = child.nextSibling) {
      const text = canonicalXml(child);
      if (text !== '') children.push(text);
    }
    return `<${node.tagName}${attributes.length > 0 ? ` ${attributes.join(' ')}` : ''}>${children.join('')}</${node.tagName}>`;
  }
  if (node.nodeType === TEXT_NODE) return (node.nodeValue ?? '').trim();
  if (node.nodeType === 9 /* DOCUMENT_NODE */) {
    const root = (node as Document).documentElement;
    return root === null ? '' : canonicalXml(root);
  }
  return '';
}
