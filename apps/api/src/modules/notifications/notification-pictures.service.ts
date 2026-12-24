import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { ObjectStorage } from '../../infrastructure/storage/object-storage.js';
import { UserSummaryService } from '../directory/user-summary.service.js';

type Data = Record<string, unknown> | null;
type Kind = 'users' | 'circles' | 'events';

const PAGE = /^\/(users|circles|events)\/([0-9a-f-]{36})$/;

/** What a notification is about, if that has a face or a cover: who sent it, else the page it opens. */
function subjectOf(data: Data): { kind: Kind; id: string } | null {
  const person = data?.userId ?? data?.fromUserId;
  if (typeof person === 'string') return { kind: 'users', id: person };
  const page = typeof data?.route === 'string' ? PAGE.exec(data.route) : null;
  return page ? { kind: page[1] as Kind, id: page[2]! } : null;
}

/** The pictures of a page of notifications: at most one query for people, circles and events each. */
@Injectable()
export class NotificationPictures {
  constructor(
    private readonly prisma: PrismaService,
    private readonly people: UserSummaryService,
    private readonly storage: ObjectStorage,
  ) {}

  /** In the order they were given; null where there is nothing to show. */
  async of(notifications: Data[]): Promise<Array<string | null>> {
    const subjects = notifications.map(subjectOf);
    const ids = (kind: Kind) => [
      ...new Set(subjects.flatMap((s) => (s?.kind === kind ? [s.id] : []))),
    ];
    const covers = async (
      wanted: string[],
      read: (where: { id: { in: string[] } }) => Promise<Array<{ id: string; coverKey: string }>>,
    ) => {
      const rows = wanted.length > 0 ? await read({ id: { in: wanted } }) : [];
      return new Map(
        await Promise.all(
          rows.map(async (r) => [r.id, await this.storage.createDownloadUrl(r.coverKey)] as const),
        ),
      );
    };
    const select = { id: true, coverKey: true } as const;
    const [users, circles, events] = await Promise.all([
      this.people.summaries(ids('users')),
      covers(ids('circles'), (where) => this.prisma.community.findMany({ where, select })),
      covers(ids('events'), (where) => this.prisma.event.findMany({ where, select })),
    ]);
    return subjects.map((s) => {
      if (!s) return null;
      if (s.kind === 'users') return users.get(s.id)?.photoUrl ?? null;
      return (s.kind === 'circles' ? circles : events).get(s.id) ?? null;
    });
  }
}
