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
import { EventsService } from '../events/events.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { ImageUploadsService } from '../uploads/image-uploads.service.js';
import { VideoUploadsService } from '../uploads/video-uploads.service.js';
import {
  type AddEventClipInput,
  MAX_CLIPS_PER_PERSON,
  MAX_PHOTOS_PER_PERSON,
  PHOTO_FOLDER,
} from './event-media.schemas.js';
import { postSelect } from './posts.mapper.js';
import { IMAGE_FOLDERS, VIDEO_FOLDER } from './posts.schemas.js';
import { PostsService } from './posts.service.js';

const hosts = {
  hostId: true,
  coHosts: { where: { status: 'JOINED' }, select: { userId: true } },
} satisfies Prisma.EventSelect;
const ofEvent = { linkedEvent: { select: hosts } } satisfies Prisma.PostSelect;
type EventHosts = Prisma.PostGetPayload<{ select: typeof ofEvent }>['linkedEvent'];

const IS_PHOTO: Prisma.PostWhereInput = { videoKey: null, images: { some: {} } };
const IS_CLIP: Prisma.PostWhereInput = { videoKey: { not: null } };

/**
 * What people share from an event they were at. Each picture or clip is a post linked to the event:
 * this service decides who may add and remove one, and lists them on the event and circle pages.
 */
@Injectable()
export class EventMediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly posts: PostsService,
    private readonly events: EventsService,
    private readonly circles: CirclesService,
    private readonly summaries: UserSummaryService,
    private readonly blocks: BlocksService,
    private readonly uploads: ImageUploadsService,
    private readonly videos: VideoUploadsService,
  ) {}

  photoTicket(userId: string, contentType: AllowedImageType, sizeBytes: number) {
    return this.uploads.createTicket(userId, PHOTO_FOLDER, contentType, sizeBytes);
  }

  // ── Reading ─────────────────────────────────────────────────────────────────────

  async photosOfEvent(viewerId: string, eventId: string, query: CursorQuery) {
    await this.events.assertVisible(viewerId, eventId);
    return this.photos(viewerId, { linkedEventId: eventId }, query);
  }

  /** Pictures from the events of one circle, for anyone who may read the circle. */
  async photosOfCircle(viewerId: string, circleId: string, query: CursorQuery) {
    if (!(await this.circles.postAccess(viewerId, circleId)).canRead)
      throw new ForbiddenException({
        code: 'members_only',
        message: 'Only members of this circle can see this.',
      });
    return this.photos(
      viewerId,
      { linkedEvent: { communityId: circleId, status: { not: 'CANCELLED' } } },
      query,
    );
  }

  async clipsOfEvent(viewerId: string, eventId: string, query: CursorQuery) {
    await this.events.assertVisible(viewerId, eventId);
    const rows = await this.prisma.post.findMany({
      where: { AND: [{ linkedEventId: eventId }, IS_CLIP, this.shownTo(viewerId)] },
      select: { ...postSelect, linkedEvent: { select: { id: true, title: true, ...hosts } } },
      ...cursorArgs(query),
    });
    const page = toPage(rows, query.limit);
    const shown = await this.posts.present(viewerId, page.items);
    return {
      items: shown.map((post, i) => {
        const row = page.items[i]!;
        return { ...post, canRemove: this.mayRemove(viewerId, row.authorId, row.linkedEvent) };
      }),
      nextCursor: page.nextCursor,
    };
  }

  // ── Adding and removing ─────────────────────────────────────────────────────────

  async addPhoto(userId: string, eventId: string, key: string): Promise<void> {
    const { cityId } = await this.assertWasThere(userId, eventId);
    await this.assertRoom(userId, eventId, IS_PHOTO, MAX_PHOTOS_PER_PERSON, 'photo_limit');
    const stored = await this.uploads.verify(userId, PHOTO_FOLDER, key);
    await this.prisma.post.create({
      data: {
        authorId: userId,
        cityId,
        body: '',
        linkedEventId: eventId,
        images: { create: { key: stored, position: 0 } },
      },
      select: { id: true },
    });
  }

  async addClip(userId: string, eventId: string, input: AddEventClipInput) {
    const { cityId } = await this.assertWasThere(userId, eventId);
    await this.assertRoom(userId, eventId, IS_CLIP, MAX_CLIPS_PER_PERSON, 'clip_limit');
    const videoKey = await this.videos.verify(userId, VIDEO_FOLDER, input.videoKey);
    const poster = input.imageKey
      ? await this.uploads.verify(userId, IMAGE_FOLDERS.post, input.imageKey)
      : null;
    const row = await this.prisma.post.create({
      data: {
        authorId: userId,
        cityId,
        body: '',
        linkedEventId: eventId,
        videoKey,
        images: poster ? { create: { key: poster, position: 0 } } : undefined,
      },
      select: postSelect,
    });
    return { ...(await this.posts.present(userId, [row]))[0]!, canRemove: true };
  }

  /** Whoever shared it, or whoever runs the event. It leaves the feed too. */
  async remove(userId: string, eventId: string, postId: string): Promise<void> {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, linkedEventId: eventId, deletedAt: null },
      select: { authorId: true, ...ofEvent },
    });
    if (!post || !this.mayRemove(userId, post.authorId, post.linkedEvent))
      throw new NotFoundException({
        code: 'photo_not_found',
        message: 'This picture is no longer here.',
      });
    await this.prisma.post.updateMany({
      where: { id: postId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
  }

  // ── Internals ───────────────────────────────────────────────────────────────────

  /** Only people who were there (or ran it), once it has started. */
  private async assertWasThere(userId: string, eventId: string) {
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
    return event;
  }

  private async assertRoom(
    userId: string,
    eventId: string,
    kind: Prisma.PostWhereInput,
    limit: number,
    code: 'photo_limit' | 'clip_limit',
  ) {
    const mine = await this.prisma.post.count({
      where: { AND: [{ linkedEventId: eventId, authorId: userId, deletedAt: null }, kind] },
    });
    if (mine >= limit)
      throw new ConflictException({
        code,
        message: `You can add up to ${limit} of these to one event.`,
      });
  }

  private shownTo(viewerId: string): Prisma.PostWhereInput {
    return { deletedAt: null, author: { status: 'ACTIVE', ...this.blocks.visibleTo(viewerId) } };
  }

  private mayRemove(viewerId: string, authorId: string, event: EventHosts) {
    return (
      authorId === viewerId ||
      event?.hostId === viewerId ||
      (event?.coHosts.some((c) => c.userId === viewerId) ?? false)
    );
  }

  private async photos(viewerId: string, where: Prisma.PostWhereInput, query: CursorQuery) {
    const rows = await this.prisma.post.findMany({
      where: { AND: [where, IS_PHOTO, this.shownTo(viewerId)] },
      select: {
        id: true,
        authorId: true,
        createdAt: true,
        linkedEventId: true,
        images: { select: { key: true }, orderBy: { position: 'asc' }, take: 1 },
        ...ofEvent,
      },
      ...cursorArgs(query),
    });
    const people = await this.summaries.summaries(rows.map((r) => r.authorId));
    const urls = new Map(
      await Promise.all(
        rows.map(async (r) => [r.id, await this.uploads.url(r.images[0]!.key)] as const),
      ),
    );
    return toPage(rows, query.limit, (r) => ({
      id: r.id,
      eventId: r.linkedEventId!,
      url: urls.get(r.id) ?? '',
      author: people.get(r.authorId) ?? null,
      canRemove: this.mayRemove(viewerId, r.authorId, r.linkedEvent),
      createdAt: r.createdAt.toISOString(),
    }));
  }
}
