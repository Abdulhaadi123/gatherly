/** What a page says about itself, for the card under a post. */
export interface PageMeta {
  title: string;
  description: string | null;
}

const MAX_TITLE = 200;
const MAX_DESCRIPTION = 300;
/** Enough for any real page, and an end to one made to keep us busy. */
const MAX_TAGS = 100;

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
};

function decode(text: string): string {
  return text.replace(
    /&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,8}));/gi,
    (all, dec, hex, name) => {
      if (name) return ENTITIES[String(name).toLowerCase()] ?? all;
      const code = dec ? Number(dec) : Number.parseInt(String(hex), 16);
      return code > 0x1f && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
        ? String.fromCodePoint(code)
        : ' ';
    },
  );
}

function clean(text: string | undefined, max: number): string | null {
  // Some sites encode twice ("&amp;#x27;").
  const plain = decode(decode(text ?? ''))
    .replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ')
    .trim();
  if (!plain) return null;
  const letters = [...plain];
  return letters.length > max
    ? `${letters
        .slice(0, max - 1)
        .join('')
        .trimEnd()}…`
    : plain;
}

/** The attributes of the tag whose name ends at `from`. */
function attributes(html: string, from: number): Map<string, string> {
  const found = new Map<string, string>();
  const next = /[\s/]+([\w:.-]{1,40})(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/y;
  next.lastIndex = from;
  for (let match = next.exec(html); match; match = next.exec(html)) {
    found.set(match[1]!.toLowerCase(), match[2] ?? match[3] ?? match[4] ?? '');
  }
  return found;
}

/** Reads the title and description out of a page's head. Null when it has no title. */
export function pageMeta(html: string): PageMeta | null {
  const lower = html.toLowerCase();
  const named = new Map<string, string>();
  let at = lower.indexOf('<meta');
  for (let seen = 0; at !== -1 && seen < MAX_TAGS; seen++) {
    const tag = attributes(html, at + 5);
    const name = (tag.get('property') ?? tag.get('name'))?.toLowerCase();
    const content = tag.get('content');
    if (name && content && !named.has(name)) named.set(name, content);
    at = lower.indexOf('<meta', at + 5);
  }

  const open = lower.indexOf('<title');
  const start = open === -1 ? -1 : lower.indexOf('>', open);
  const end = start === -1 ? -1 : lower.indexOf('</title', start);
  const own = end === -1 ? undefined : html.slice(start + 1, end);

  const title = clean(named.get('og:title') ?? named.get('twitter:title') ?? own, MAX_TITLE);
  if (!title) return null;
  const description = clean(
    named.get('og:description') ?? named.get('twitter:description') ?? named.get('description'),
    MAX_DESCRIPTION,
  );
  return { title, description: description === title ? null : description };
}
