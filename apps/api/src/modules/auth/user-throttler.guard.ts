import { Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  InjectThrottlerOptions,
  InjectThrottlerStorage,
  ThrottlerGuard,
  type ThrottlerModuleOptions,
  type ThrottlerStorage,
} from '@nestjs/throttler';
import { TokenService } from './token.service.js';

/**
 * Counts requests per person, not per address: on mobile networks and campus wifi hundreds of people
 * come from one address, and one busy neighbour must not lock the others out. Someone who is not
 * signed in (or whose token does not check out) is counted by address.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  constructor(
    @InjectThrottlerOptions() options: ThrottlerModuleOptions,
    @InjectThrottlerStorage() storage: ThrottlerStorage,
    reflector: Reflector,
    private readonly tokens: TokenService,
  ) {
    super(options, storage, reflector);
  }

  protected override async getTracker(request: {
    ip?: string;
    headers?: Record<string, string | undefined>;
  }): Promise<string> {
    try {
      const owner = await this.tokens.ofRequest(request);
      if (owner) return `user:${owner.userId}`;
    } catch {
      // Made-up tokens would otherwise be a way to start counting from zero each time.
    }
    return request.ip ?? 'unknown';
  }
}
