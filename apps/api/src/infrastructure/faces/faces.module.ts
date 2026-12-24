import { Module } from '@nestjs/common';
import { FaceReader } from './face-reader.js';
import { WorkerFaceReader } from './worker.face-reader.js';

@Module({
  providers: [{ provide: FaceReader, useClass: WorkerFaceReader }],
  exports: [FaceReader],
})
export class FacesModule {}
