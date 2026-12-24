/**
 * Puts the public pages together: one layout, one page per file, the company's details from site.json.
 *
 *   node site/build.mjs             a preview in site/dist
 *   node site/build.mjs --release   the same, but refuses while a detail is still a [PLACEHOLDER]
 */
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const here = import.meta.dirname;
const out = join(here, 'dist');
const site = JSON.parse(readFileSync(join(here, 'site.json'), 'utf8'));

const missing = Object.entries(site).filter(
  ([, value]) => /^\[.*\]$/.test(value) || /\.example\b/.test(value),
);
if (process.argv.includes('--release') && missing.length > 0) {
  console.error(`Fill in site.json first: ${missing.map(([name]) => name).join(', ')}`);
  process.exit(1);
}

const safe = (text) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const fill = (text, values) =>
  text.replaceAll(/\{\{(\w+)\}\}/g, (whole, name) => {
    if (!(name in values)) throw new Error(`Unknown detail ${whole}`);
    return name === 'content' ? values[name] : safe(values[name]);
  });

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const layout = readFileSync(join(here, 'layout.html'), 'utf8');
for (const file of readdirSync(join(here, 'pages'))) {
  const page = readFileSync(join(here, 'pages', file), 'utf8');
  const title = /<h1>(.*?)<\/h1>/s.exec(page)?.[1];
  if (!title) throw new Error(`${file} has no <h1>`);
  const content = fill(page, site);
  writeFileSync(join(out, file), fill(layout, { ...site, title: fill(title, site), content }));
}
cpSync(join(here, 'style.css'), join(out, 'style.css'));
console.log(`Built ${readdirSync(out).length} files into site/dist.`);
