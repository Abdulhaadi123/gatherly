import { describe, expect, it } from 'vitest';
import { firstLink } from './link-preview.service.js';
import { pageMeta } from './page-meta.js';
import { PageReader, isOpenable, isPublicAddress } from './page-reader.js';

describe('firstLink', () => {
  it('finds the first address and leaves the punctuation after it', () => {
    expect(firstLink('See https://a.example/x?y=1, then http://b.example.')).toBe(
      'https://a.example/x?y=1',
    );
    expect(firstLink('(https://a.example/page)')).toBe('https://a.example/page');
  });
  it('is not fooled by other text', () => {
    expect(firstLink('ftp://a.example and javascript:alert(1)')).toBeNull();
    expect(firstLink('no link here')).toBeNull();
    expect(firstLink('https://')).toBeNull();
  });
});

describe('pageMeta', () => {
  it('prefers what a page says for sharing', () => {
    expect(
      pageMeta(
        `<html><head><title>Plain</title>
         <META content="Tea &amp; talk" property='og:title'>
         <meta name="description" content="Every > Sunday&#39;s"/></head>`,
      ),
    ).toEqual({ title: 'Tea & talk', description: "Every > Sunday's" });
  });
  it('falls back to the title of the page', () => {
    expect(pageMeta('<title lang="en">\n Our\n club </title>')).toEqual({
      title: 'Our club',
      description: null,
    });
  });
  it('gives nothing for a page without words, and never repeats the title', () => {
    expect(pageMeta('<title></title><meta property="og:title" content=" ">')).toBeNull();
    expect(pageMeta('')).toBeNull();
    expect(
      pageMeta('<title>Same</title><meta name="description" content="Same">')?.description,
    ).toBeNull();
  });
  it('cuts long words and drops hidden characters', () => {
    const meta = pageMeta(`<title>${'é'.repeat(500)}</title>`)!;
    expect([...meta.title]).toHaveLength(200);
    expect(pageMeta('<title>a\u202Eb&#0;c</title>')?.title).toBe('a b c');
  });
  it('stays quick on a page made to be slow', () => {
    const started = performance.now();
    pageMeta('<meta '.repeat(40_000));
    pageMeta(`<meta content="${'<meta a="'.repeat(28_000)}`);
    pageMeta(`<meta${' '.repeat(250_000)}`);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});

describe('which addresses are opened', () => {
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.20.0.1',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '::1',
    '::ffff:127.0.0.1',
    '::ffff:8.8.8.8',
    'fd00::1',
    'fe80::1',
    '2002:7f00:1::',
    '64:ff9b::7f00:1',
    'not-an-address',
  ])('refuses %s', (address) => expect(isPublicAddress(address)).toBe(false));
  it.each(['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111'])('allows %s', (address) =>
    expect(isPublicAddress(address)).toBe(true),
  );

  it.each([
    'http://localhost/',
    'http://redis:6379/',
    'http://a.example:8080/',
    'http://user:secret@a.example/',
    'http://169.254.169.254/latest/meta-data/',
    'http://[::1]/',
    'http://2130706433/',
    'http://0x7f.1/',
    'file:///etc/passwd',
  ])('does not open %s', (url) => expect(isOpenable(new URL(url))).toBe(false));
  it('opens ordinary sites', () => {
    expect(isOpenable(new URL('https://a.example/x'))).toBe(true);
    expect(isOpenable(new URL('http://a.example'))).toBe(true);
  });

  it('gives up before connecting to a private address', async () => {
    await expect(new PageReader().read('http://127.0.0.1/')).resolves.toBeNull();
  });
});
