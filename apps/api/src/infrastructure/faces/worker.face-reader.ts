import { Worker } from 'node:worker_threads';
import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { type Face, FaceReader } from './face-reader.js';

/** One picture takes about a second; the first one also waits for the models. */
const PATIENCE_MS = 30_000;
/** The models take some 400 MB, which are given back when nobody is checked for a while. */
const IDLE_MS = 5 * 60_000;

type Answer = { id: number; faces: Face[] } | { id: number; error: string };

/** Reads faces on a thread of its own, one picture at a time, so requests are never held up. */
@Injectable()
export class WorkerFaceReader extends FaceReader implements OnModuleDestroy {
  private readonly logger = new Logger(WorkerFaceReader.name);
  private worker: Worker | null = null;
  private idle: NodeJS.Timeout | undefined;
  private last: Promise<unknown> = Promise.resolve();
  private count = 0;
  private closed = false;

  read(picture: Buffer): Promise<Face[]> {
    const mine = this.last.then(() => this.ask(picture));
    this.last = mine.catch(() => undefined);
    return mine;
  }

  async onModuleDestroy(): Promise<void> {
    this.closed = true;
    await this.stop();
  }

  private async ask(picture: Buffer): Promise<Face[]> {
    // The pictures still waiting must not start a new thread while the server shuts down.
    if (this.closed) throw new Error('The server is shutting down.');
    clearTimeout(this.idle);
    const worker = (this.worker ??= this.start());
    const id = ++this.count;
    return new Promise<Face[]>((resolve, reject) => {
      const done = (finish: () => void) => {
        clearTimeout(patience);
        worker.off('message', answered).off('error', broke).off('exit', left);
        this.idle = setTimeout(() => void this.stop(), IDLE_MS).unref();
        finish();
      };
      const answered = (answer: Answer) => {
        if (answer.id !== id) return;
        done(() => ('faces' in answer ? resolve(answer.faces) : reject(new Error(answer.error))));
      };
      const broke = (error: Error) => done(() => reject(error));
      const left = () => done(() => reject(new Error('The face reader stopped.')));
      const patience = setTimeout(() => {
        // Whatever it is stuck on, the next picture gets a fresh one.
        void this.stop();
        done(() => reject(new Error('The face reader took too long.')));
      }, PATIENCE_MS);
      worker.on('message', answered).on('error', broke).on('exit', left);
      worker.postMessage({ id, picture });
    });
  }

  private start(): Worker {
    const worker = new Worker(new URL('./face.worker.js', import.meta.url));
    worker.unref();
    worker.on('error', (error) => this.logger.error(`Face reader: ${String(error)}`));
    worker.on('exit', () => {
      if (this.worker === worker) this.worker = null;
    });
    return worker;
  }

  private async stop(): Promise<void> {
    clearTimeout(this.idle);
    const worker = this.worker;
    this.worker = null;
    await worker?.terminate();
  }
}
