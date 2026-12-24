import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { type Face, FaceReader } from '../../infrastructure/faces/face-reader.js';
import { ObjectStorage } from '../../infrastructure/storage/object-storage.js';
import { type FaceMove, type FaceVerdict, judgeFaces } from './face-rules.js';

/** Checks waiting for their turn on this server. A check takes some five seconds; more go to people. */
const MOST_WAITING = 20;
/** After this long the app stops saying "checking": the server that was reading it is gone. */
const READING_SECONDS = 180;

const readingKey = (checkId: string) => `face-check:reading:${checkId}`;

/** Lets our own server look at a check before a person has to. */
@Injectable()
export class FaceComparerService {
  private readonly logger = new Logger(FaceComparerService.name);
  private readonly on: boolean;
  private waiting = 0;

  constructor(
    config: ConfigService<Env, true>,
    private readonly cache: CacheService,
    private readonly reader: FaceReader,
    private readonly storage: ObjectStorage,
  ) {
    this.on = config.get('FACE_CHECKS', { infer: true }) === 'auto';
  }

  isReading(checkId: string): Promise<boolean> {
    return this.cache.exists(readingKey(checkId));
  }

  /**
   * Compares in the background and hands over what came out. If nothing comes out (switched off, too
   * busy, a crash), the check simply stays in the queue of the back office.
   */
  async begin(
    check: { id: string; moves: readonly FaceMove[]; frameKeys: string[]; photoKey: string },
    settle: (verdict: FaceVerdict) => Promise<void>,
  ): Promise<void> {
    if (!this.on || this.waiting >= MOST_WAITING) return;
    this.waiting++;
    await this.cache.setJson(readingKey(check.id), true, READING_SECONDS);
    void this.compare(check)
      .then(settle)
      .catch((error: unknown) =>
        this.logger.warn(`Face check ${check.id} is left to a person: ${String(error)}`),
      )
      .finally(async () => {
        this.waiting--;
        await this.cache.del(readingKey(check.id));
      });
  }

  private async compare(check: {
    moves: readonly FaceMove[];
    frameKeys: string[];
    photoKey: string;
  }): Promise<FaceVerdict> {
    const frames: Face[][] = [];
    // One after the other: the reader does one picture at a time, and pictures are large.
    for (const key of check.frameKeys) frames.push(await this.facesIn(key));
    return judgeFaces(check.moves, frames, await this.facesIn(check.photoKey));
  }

  private async facesIn(key: string): Promise<Face[]> {
    const picture = await this.storage.read(key);
    return picture ? this.reader.read(picture) : [];
  }
}
