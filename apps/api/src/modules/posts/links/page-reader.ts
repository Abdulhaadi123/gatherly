import { type LookupFunction, BlockList, isIP } from 'node:net';
import { lookup } from 'node:dns';
import http, { type IncomingMessage } from 'node:http';
import https from 'node:https';
import { Injectable } from '@nestjs/common';

const TIMEOUT_MS = 5000;
const MAX_REDIRECTS = 3;
/** The head of a page is at its start; the rest is never downloaded. */
const MAX_BYTES = 256 * 1024;

/** Everything that is not the public internet: our own network, this machine, cloud metadata. */
const PRIVATE = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const)
  PRIVATE.addSubnet(net, prefix, 'ipv4');
// Addresses that carry an IPv4 address inside them, and the ones for documentation.
for (const [net, prefix] of [
  ['2001::', 32],
  ['2001:db8::', 32],
  ['2002::', 16],
] as const)
  PRIVATE.addSubnet(net, prefix, 'ipv6');
/** The only IPv6 addresses given out on the public internet. */
const PUBLIC_V6 = new BlockList();
PUBLIC_V6.addSubnet('2000::', 3, 'ipv6');

export function isPublicAddress(address: string): boolean {
  switch (isIP(address)) {
    case 4:
      return !PRIVATE.check(address, 'ipv4');
    case 6:
      return PUBLIC_V6.check(address, 'ipv6') && !PRIVATE.check(address, 'ipv6');
    default:
      return false;
  }
}

/** Whether this is an address we would open at all, before any name is looked up. */
export function isOpenable(url: URL): boolean {
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
  if (url.port || url.username || url.password) return false;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  return isIP(host) ? isPublicAddress(host) : host.includes('.');
}

/**
 * Looks a name up and refuses it if any of its addresses is private. The connection uses the very
 * addresses that were checked, so a name cannot answer differently a moment later.
 */
const publicLookup: LookupFunction = (hostname, options, done) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return done(error, '');
    if (addresses.length === 0 || !addresses.every((a) => isPublicAddress(a.address)))
      return done(new Error('Not a public address'), '');
    if (options.all) return done(null, addresses);
    done(null, addresses[0]!.address, addresses[0]!.family);
  });
};

function open(url: URL, signal: AbortSignal): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const client = url.protocol === 'https:' ? https : http;
    client
      .get(
        url,
        {
          lookup: publicLookup,
          signal,
          agent: false,
          headers: {
            accept: 'text/html,application/xhtml+xml',
            'accept-encoding': 'identity',
            'user-agent': 'Mozilla/5.0 (compatible; LinkPreview/1.0)',
          },
        },
        resolve,
      )
      .on('error', reject);
  });
}

async function firstPart(response: IncomingMessage): Promise<string> {
  const parts: Buffer[] = [];
  let size = 0;
  // Leaving the loop closes the connection.
  for await (const part of response as AsyncIterable<Buffer>) {
    parts.push(part);
    size += part.length;
    if (size >= MAX_BYTES) break;
  }
  const bytes = Buffer.concat(parts).subarray(0, MAX_BYTES);
  const charset = /charset=["']?([\w-]+)/i.exec(response.headers['content-type'] ?? '')?.[1];
  try {
    return new TextDecoder(charset ?? 'utf-8').decode(bytes);
  } catch {
    return bytes.toString('utf8');
  }
}

/** Opens addresses that people wrote. Never anything inside our own network. */
@Injectable()
export class PageReader {
  /** The start of the page at this address, or null if it is not a page we may or can read. */
  async read(address: string): Promise<string | null> {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    let url = new URL(address);
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!isOpenable(url)) return null;
      const response = await open(url, signal);
      const { statusCode = 0, headers } = response;
      if (statusCode >= 300 && statusCode < 400 && headers.location) {
        response.destroy();
        url = new URL(headers.location, url);
        continue;
      }
      if (
        statusCode !== 200 ||
        !/^(text\/html|application\/xhtml)/i.test(headers['content-type'] ?? '')
      ) {
        response.destroy();
        return null;
      }
      return firstPart(response);
    }
    return null;
  }
}
