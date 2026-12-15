import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema.js';
import { MemoryStorage } from './memory.storage.js';
import { ObjectStorage } from './object-storage.js';
import { S3Storage } from './s3.storage.js';

@Global()
@Module({
  providers: [
    MemoryStorage,
    {
      provide: ObjectStorage,
      inject: [ConfigService, MemoryStorage],
      useFactory: (config: ConfigService<Env, true>, memory: MemoryStorage) =>
        config.get('STORAGE_DRIVER', { infer: true }) === 's3' ? new S3Storage(config) : memory,
    },
  ],
  exports: [ObjectStorage, MemoryStorage],
})
export class StorageModule {}
