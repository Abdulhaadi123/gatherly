import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type CursorQuery, cursorArgs, toPage } from '../../common/pagination/pagination.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { AllowedImageType } from '../../infrastructure/storage/object-storage.js';
import { CirclesService } from '../circles/circles.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { ImageUploadsService } from '../uploads/image-uploads.service.js';
import { MAX_PHOTOS_PER_PERSON, PHOTO_FOLDER } from './events.schemas.js';
import { EventsService } from './events.service.js';

const photoSelect = {
  id: true,
  eventId: true,
  userId: true,
  key: true,
  createdAt: true,
  event: {
    select: {
      hostId: true,
      coHosts: { where: { status: 'JOINED' }, select: { userId: true } },
    },
  },
} satisfies Prisma.EventPhotoSelect;
type PhotoRow = Prisma.EventPhotoGetPayload<{ select: typeof photoSelect }>;

const notFound = () =>
  new NotFoundException({ code: 'photo_not_found', message: 'This picture is no longer here.' });

/** The photo wall of an event, and the gallery of a circle made of its events' walls. */
@Injectable()
export class PhotosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
    private readonly circles: CirclesService,
    private readonly summaries: UserSummaryService,
    private readonly blocks: BlocksService,
    private readonly uploads: ImageUploadsService,
  ) {}

  ticket(userId: string, contentType: AllowedImageType, sizeBytes: number) {
    return this.uploads.createTicket(userId, PHOTO_FOLDER, contentType, sizeBytes);
  }

  async ofEvent(viewerId: string, eventId: string, query: CursorQuery) {
    await this.events.assertVisible(viewerId, eventId);
    return this.page(viewerId, { eventId }, query);
  }

  /** Pictures from the events of one circle, for anyone who may read the circle. */
  async ofCircle(viewerId: string, circleId: string, query: CursorQuery) {
    if (!(await this.circles.postAccess(viewerId, circleId)).canRead)
      throw new ForbiddenException({
        code: 'members_only',
        message: 'Only members of this circle can see this.',
      });
    return this.page(
      viewerId,
      { event: { communityId: circleId, status: { not: 'CANCELLED' } } },
      query,
    );
  }

  /** Only people who were there (or ran it), once it has started. */
  async add(userId: string, eventId: string, key: string): Promise<void> {
    const event = await this.events.assertVisible(userId, eventId);
    const runs = event.hostId === userId || event.coHosts[0]?.status === 'JOINED';
    const seated =
      runs ||
      (await this.prisma.registration.count({
        where: { eventId, userId, status: { in: ['CONFIRMED', 'ATTENDED'] } },
      })) > 0;
    if (!seated || event.status !== 'PUBLISHED' || event.startsAt.getTime() > Date.now())
      throw new ForbiddenException({
        code: 'cannot_add_photo',
        message: 'People who were at the event can add pictures once it has started.',
      });
    const mine = await this.prisma.eventPhoto.count({ where: { eventId, userId } });
    if (mine >= MAX_PHOTOS_PER_PERSON)
      throw new ConflictException({
        code: 'photo_limit',
        message: `You can add up to ${MAX_PHOTOS_PER_PERSON} pictures to one event.`,
      });
    const stored = await this.uploads.verify(userId, PHOTO_FOLDER, key);
    await this.prisma.eventPhoto.create({ data: { eventId, userId, key: stored } });
  }

  async remove(userId: string, eventId: string, photoId: string): Promise<void> {
    const photo = await this.prisma.eventPhoto.findFirst({
      where: { id: photoId, eventId },
      select: photoSelect,
    });
    if (!photo || !this.mayRemove(userId, photo)) throw notFound();
    await this.prisma.eventPhoto.deleteMany({ where: { id: photoId } });
  }

  private mayRemove(viewerId: string, photo: PhotoRow) {
    return (
      photo.userId === viewerId ||
      photo.event.hostId === viewerId ||
      photo.event.coHosts.some((c) => c.userId === viewerId)
    );
  }

  private async page(viewerId: string, where: Prisma.EventPhotoWhereInput, query: CursorQuery) {
    const rows = await this.prisma.eventPhoto.findMany({
      where: {
        ...where,
        status: 'APPROVED',
        user: { status: 'ACTIVE', ...this.blocks.visibleTo(viewerId) },
      },
      select: photoSelect,
      ...cursorArgs(query),
    });
    const people = await this.summaries.summaries(rows.map((r) => r.userId));
    const urls = new Map(
      await Promise.all(rows.map(async (r) => [r.id, await this.uploads.url(r.key)] as const)),
    );
    return toPage(rows, query.limit, (r) => ({
      id: r.id,
      eventId: r.eventId,
      url: urls.get(r.id) ?? '',
      author: people.get(r.userId) ?? null,
      canRemove: this.mayRemove(viewerId, r),
      createdAt: r.createdAt.toISOString(),
    }));
  }
}
