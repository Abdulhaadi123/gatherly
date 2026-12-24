import { networkInterfaces } from 'node:os';
import { MemoryStorage } from '../infrastructure/storage/memory.storage.js';
import type { UploadTicket } from '../infrastructure/storage/object-storage.js';

/** Room for the largest video the API allows, plus the form around it. */
const MAX_UPLOAD_BYTES = 52 * 1024 * 1024;

interface StoredFile {
  bytes: Buffer;
  contentType: string;
}

/**
 * Development stack only. Keeps uploaded pictures in memory and serves them back over HTTP, so a phone
 * or emulator can really upload a photo and see it again (the plain memory driver hands out a web
 * address nothing listens on). Everything is forgotten when the stack stops.
 */
export class DevStorage extends MemoryStorage {
  private readonly files = new Map<string, StoredFile>();

  constructor(private readonly baseUrl: string) {
    super();
  }

  override async createUpload(input: {
    key: string;
    contentType: string;
    maxBytes: number;
  }): Promise<UploadTicket> {
    const ticket = await super.createUpload(input);
    return { ...ticket, url: `${this.baseUrl}/dev-storage/upload` };
  }

  override async put(key: string, bytes: Buffer, contentType: string): Promise<void> {
    this.save(key, { bytes, contentType });
  }

  override async createDownloadUrl(key: string): Promise<string> {
    return `${this.baseUrl}/dev-storage/files/${key}`;
  }

  override async delete(key: string): Promise<void> {
    this.files.delete(key);
    await super.delete(key);
  }

  save(key: string, file: StoredFile): void {
    this.files.set(key, file);
    this.simulateUpload(key, file.bytes.length, file.contentType, file.bytes);
  }

  file(key: string): StoredFile | null {
    return this.files.get(key) ?? null;
  }
}

/** An address of this computer that both an Android emulator and a browser on this computer can reach. */
export function devPublicUrl(port: number): string {
  if (process.env.DEV_PUBLIC_URL) return process.env.DEV_PUBLIC_URL;
  for (const addresses of Object.values(networkInterfaces())) {
    const lan = addresses?.find((a) => a.family === 'IPv4' && !a.internal);
    if (lan) return `http://${lan.address}:${port}`;
  }
  return `http://10.0.2.2:${port}`;
}

interface Part {
  name: string;
  contentType: string | null;
  data: Buffer;
}

/** Just enough multipart/form-data reading for the one upload form the app sends. */
export function parseMultipart(body: Buffer, boundary: string): Part[] {
  const delimiter = Buffer.from(`--${boundary}`);
  const parts: Part[] = [];
  let cursor = body.indexOf(delimiter);
  while (cursor !== -1) {
    const start = cursor + delimiter.length;
    if (body.subarray(start, start + 2).toString() === '--') break; // closing boundary
    const next = body.indexOf(delimiter, start);
    if (next === -1) break;
    // Part = CRLF, headers, blank line, data, CRLF.
    const part = body.subarray(start + 2, next - 2);
    const headerEnd = part.indexOf('\r\n\r\n');
    if (headerEnd !== -1) {
      const headers = part.subarray(0, headerEnd).toString('utf8');
      const name = /name="([^"]*)"/i.exec(headers)?.[1];
      const contentType = /content-type:\s*([^\r\n]+)/i.exec(headers)?.[1]?.trim() ?? null;
      if (name) parts.push({ name, contentType, data: part.subarray(headerEnd + 4) });
    }
    cursor = next;
  }
  return parts;
}

/** `bytes=10-` or `bytes=10-20`; anything else means "the whole file". */
export function byteRange(
  header: string | string[] | undefined,
  size: number,
): { start: number; end: number } | null {
  const match = /^bytes=(\d+)-(\d*)$/.exec(String(header ?? ''));
  if (!match) return null;
  const start = Number(match[1]);
  const end = Math.min(match[2] ? Number(match[2]) : size - 1, size - 1);
  return start <= end ? { start, end } : null;
}

interface Route {
  (req: IncomingLike, res: ResponseLike): void;
}
interface IncomingLike {
  headers: Record<string, string | string[] | undefined>;
  params: Record<string, string>;
  on(event: 'data', listener: (chunk: Buffer) => void): void;
  on(event: 'end' | 'error', listener: () => void): void;
  destroy(): void;
}
interface ResponseLike {
  status(code: number): ResponseLike;
  setHeader(name: string, value: string): void;
  end(body?: Buffer | string): void;
}
interface ExpressLike {
  post(path: string | RegExp, handler: Route): void;
  get(path: string | RegExp, handler: Route): void;
}

/** Adds the two routes the dev storage needs. Call before the Nest app starts listening. */
export function registerDevStorageRoutes(server: ExpressLike, storage: DevStorage): void {
  server.post('/dev-storage/upload', (req, res) => {
    const boundary = /boundary=([^;]+)/i.exec(String(req.headers['content-type'] ?? ''))?.[1];
    if (!boundary) return res.status(400).end('Expected a multipart form');
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_UPLOAD_BYTES) {
        res.status(413).end('Too large');
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const parts = parseMultipart(Buffer.concat(chunks), boundary);
      const key = parts.find((p) => p.name === 'key')?.data.toString('utf8');
      const file = parts.find((p) => p.name === 'file');
      if (!key || !file) return res.status(400).end('Missing key or file');
      storage.save(key, {
        bytes: file.data,
        contentType:
          parts.find((p) => p.name === 'Content-Type')?.data.toString('utf8') ??
          file.contentType ??
          'application/octet-stream',
      });
      res.status(204).end();
    });
  });

  server.get(/^\/dev-storage\/files\/(.+)$/, (req, res) => {
    const key = decodeURIComponent(req.params[0] ?? '');
    const file = storage.file(key);
    if (!file) return res.status(404).end('Not found');
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Cache-Control', 'private, max-age=60');
    // Video players ask for parts of a file, as they do from the real storage.
    res.setHeader('Accept-Ranges', 'bytes');
    const range = byteRange(req.headers.range, file.bytes.length);
    if (!range) return res.status(200).end(file.bytes);
    res.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${file.bytes.length}`);
    res.status(206).end(file.bytes.subarray(range.start, range.end + 1));
  });
}
