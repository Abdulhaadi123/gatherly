import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { Observable } from 'rxjs';
import { CHECKS_WORDS_KEY } from '../../common/auth/auth.types.js';
import { WordsService } from './words.service.js';

/** Ids, storage keys and tokens are not words. */
const NOT_WORDS = /(?:^id|Ids?|Keys?|Url|Token)$/;

/** Every text a request carries. Its size is limited where the body is read. */
function textsIn(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([name, inner]) =>
    NOT_WORDS.test(name) ? [] : textsIn(inner),
  );
}

/** Stops blocked words on every route marked with `@Publishes()` or `@ChecksWords()`. */
@Injectable()
export class WordsInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly words: WordsService,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const checked = this.reflector.getAllAndOverride<boolean | undefined>(CHECKS_WORDS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (checked) {
      const { body } = context.switchToHttp().getRequest<Request>();
      if (await this.words.blocks(textsIn(body)))
        throw new UnprocessableEntityException({
          code: 'words_not_allowed',
          message: 'Some of these words are not allowed here. Please change them.',
        });
    }
    return next.handle();
  }
}
