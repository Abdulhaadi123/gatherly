import { z } from 'zod';
import { pageSchema } from '../../common/pagination/pagination.js';
import { circleCardSchema } from '../circles/circles.schemas.js';
import { userSummarySchema } from '../directory/user-summary.service.js';
import { eventCardSchema } from '../events/events.schemas.js';
import { planSchema } from '../plans/plans.schemas.js';

export const savedKindSchema = z.enum(['circle', 'plan', 'person', 'event']);
export type SavedKind = z.infer<typeof savedKindSchema>;

export const savedStateSchema = z.object({ saved: z.boolean() });
export const savedCirclePageSchema = pageSchema(circleCardSchema);
export const savedPlanPageSchema = pageSchema(planSchema);
export const savedEventPageSchema = pageSchema(eventCardSchema);
export const savedPersonPageSchema = pageSchema(userSummarySchema);
export const savedSummarySchema = z.object({ total: z.number().int() });
