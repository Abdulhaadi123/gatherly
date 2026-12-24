import { EventEmitter } from 'node:events';
import { beforeEach, describe, expect, it, vi } from 'vitest';

class FakeWorker extends EventEmitter {
  static all: FakeWorker[] = [];
  readonly asked: number[] = [];
  readonly terminate = vi.fn(async () => {
    this.emit('exit', 1);
  });
  constructor() {
    super();
    FakeWorker.all.push(this);
  }
  unref() {}
  postMessage({ id }: { id: number }) {
    this.asked.push(id);
  }
}
vi.mock('node:worker_threads', () => ({ Worker: FakeWorker }));
const { WorkerFaceReader } = await import('./worker.face-reader.js');

const picture = Buffer.from('picture');
const settle = () => new Promise((resolve) => setImmediate(resolve));

describe('WorkerFaceReader', () => {
  beforeEach(() => {
    FakeWorker.all = [];
  });

  it('reads one picture at a time, on one thread', async () => {
    const reader = new WorkerFaceReader();
    const first = reader.read(picture);
    const second = reader.read(picture);
    await settle();
    const [worker] = FakeWorker.all;
    expect(worker!.asked).toEqual([1]);
    worker!.emit('message', { id: 1, faces: [] });
    await expect(first).resolves.toEqual([]);
    await settle();
    expect(worker!.asked).toEqual([1, 2]);
    worker!.emit('message', { id: 2, error: 'unsupported image' });
    await expect(second).rejects.toThrow('unsupported image');
    expect(FakeWorker.all).toHaveLength(1);
    await reader.onModuleDestroy();
    expect(worker!.terminate).toHaveBeenCalled();
  });

  it('starts afresh after the thread died', async () => {
    const reader = new WorkerFaceReader();
    const lost = reader.read(picture);
    await settle();
    FakeWorker.all[0]!.emit('exit', 1);
    await expect(lost).rejects.toThrow('stopped');
    const next = reader.read(picture);
    await settle();
    expect(FakeWorker.all).toHaveLength(2);
    FakeWorker.all[1]!.emit('message', { id: 2, faces: [] });
    await expect(next).resolves.toEqual([]);
    await reader.onModuleDestroy();
  });

  it('gives up on a picture that takes too long', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const reader = new WorkerFaceReader();
    const stuck = expect(reader.read(picture)).rejects.toThrow();
    await settle();
    vi.advanceTimersByTime(31_000);
    await stuck;
    expect(FakeWorker.all[0]!.terminate).toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('starts nothing new for the pictures that wait when the server shuts down', async () => {
    const reader = new WorkerFaceReader();
    const reading = expect(reader.read(picture)).rejects.toThrow('stopped');
    const waiting = expect(reader.read(picture)).rejects.toThrow('shutting down');
    await settle();
    await reader.onModuleDestroy();
    await Promise.all([reading, waiting]);
    expect(FakeWorker.all).toHaveLength(1);
  });
});
