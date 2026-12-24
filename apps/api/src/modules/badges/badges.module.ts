import { Module } from '@nestjs/common';
import { BadgesService } from './badges.service.js';

/** Badges people keep: moderator, founding member, social starter. */
@Module({ providers: [BadgesService], exports: [BadgesService] })
export class BadgesModule {}
