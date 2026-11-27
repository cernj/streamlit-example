/** True for code points allowed in XML 1.0 documents. */
function isXmlChar(cp: number): boolean {
  return cp === 0x9 || cp === 0xa || cp === 0xd || (cp >= 0x20 && cp <= 0xd7ff) || (cp >= 0xe000 && cp <= 0xfffd) || cp >= 0x10000;
}

export function esc(value: string | number | null | undefined): string {
  let out = '';
  for (const ch of String(value ?? '')) {
    if (!isXmlChar(ch.codePointAt(0)!)) continue;
    out += ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '"' ? '&quot;' : ch;
  }
  return out;
}

/** Renders `<name>value</name>`, or nothing when the value is empty. */
export function el(name: string, value: string | number | null | undefined, max?: number): string {
  if (value === null || value === undefined || value === '') return '';
  const s = String(value);
  return `<${name}>${esc(max ? s.slice(0, max) : s)}</${name}>`;
}
