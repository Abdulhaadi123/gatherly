import { Injectable } from '@nestjs/common';
import { type GameResult, type GameType, Prisma } from '../../generated/prisma/client.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { LEADERS } from './games.schemas.js';
import { GROUP_GAMES, isGroupGame } from './rules/kinds.js';

export interface Finished {
  userId: string;
  result: GameResult;
  score: number;
}
/** The best place somebody holds in their country, shown on the profile. */
export interface Ranking {
  type: GameType;
  rank: number;
}

/** Ranks shown as a badge on a profile. */
const PODIUM = 3;
const RANKINGS_TTL_S = 600;

/** Who has won what: the statistics behind the leaderboards and the ranking badge. */
@Injectable()
export class LeaderboardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly summaries: UserSummaryService,
    private readonly cache: CacheService,
  ) {}

  /** Stores how a game ended. `moves` per seat keep walk-overs out of the leaderboards. */
  async record(
    tx: Prisma.TransactionClient,
    sessionId: string,
    type: GameType,
    players: Finished[],
    moves: number[],
  ): Promise<void> {
    const results = Prisma.join(
      players.map(
        (p) => Prisma.sql`(${p.userId}::uuid, ${p.result}::"GameResult", ${p.score}::int)`,
      ),
    );
    await tx.$executeRaw`
      UPDATE "game_players" gp SET "result" = r."result", "score" = r."score"
      FROM (VALUES ${results}) AS r("userId", "result", "score")
      WHERE gp."sessionId" = ${sessionId}::uuid AND gp."userId" = r."userId"`;

    const group = isGroupGame(type);
    // Both sides of a duel must have played; in a group, whoever answered something counts.
    const counted = group
      ? players.filter((_, seat) => (moves[seat] ?? 0) > 0)
      : moves.every((n) => n > 0)
        ? players
        : [];
    if (counted.length === 0) return;
    const is = (p: Finished, result: GameResult) => (p.result === result ? 1 : 0);
    // Always in the same order, so that two games ending together cannot wait for each other.
    const rows = [...counted]
      .sort((a, b) => (a.userId < b.userId ? -1 : 1))
      .map(
        (p) =>
          Prisma.sql`(${p.userId}::uuid, ${type}::"GameType", ${is(p, 'WIN')}, ${is(p, 'LOSS')}, ${is(p, 'DRAW')}, ${group ? p.score : 0}, now())`,
      );
    await tx.$executeRaw`
      INSERT INTO "game_stats" ("userId", "type", "wins", "losses", "draws", "points", "updatedAt")
      VALUES ${Prisma.join(rows)}
      ON CONFLICT ("userId", "type") DO UPDATE SET
        "wins" = "game_stats"."wins" + excluded."wins",
        "losses" = "game_stats"."losses" + excluded."losses",
        "draws" = "game_stats"."draws" + excluded."draws",
        "points" = "game_stats"."points" + excluded."points",
        "updatedAt" = excluded."updatedAt"`;
  }

  /** The best of my country: by games won, or by points where a whole chat plays. */
  async top(viewerId: string, type: GameType) {
    const unit = isGroupGame(type) ? ('points' as const) : ('wins' as const);
    const rows = await this.prisma.$queryRaw<{ userId: string; score: number }[]>`
      SELECT s."userId", s.${Prisma.raw(`"${unit}"`)} AS "score"
      FROM "game_stats" s
      JOIN "users" u ON u."id" = s."userId" AND u."status" = 'ACTIVE'
      JOIN "cities" c ON c."id" = u."cityId"
      WHERE s."type" = ${type}::"GameType" AND s.${Prisma.raw(`"${unit}"`)} > 0
        AND c."country" = (
          SELECT mc."country" FROM "users" me JOIN "cities" mc ON mc."id" = me."cityId"
          WHERE me."id" = ${viewerId}::uuid)
        AND NOT EXISTS (
          SELECT 1 FROM "blocks" b
          WHERE (b."blockerId" = ${viewerId}::uuid AND b."blockedId" = s."userId")
             OR (b."blockedId" = ${viewerId}::uuid AND b."blockerId" = s."userId"))
      ORDER BY s.${Prisma.raw(`"${unit}"`)} DESC, s."updatedAt", s."userId"
      LIMIT ${LEADERS}`;
    const people = await this.summaries.summaries(rows.map((r) => r.userId));
    return {
      unit,
      items: rows.flatMap(({ userId, score }, i) => {
        const user = people.get(userId);
        return user ? [{ rank: i + 1, user, score }] : [];
      }),
    };
  }

  /**
   * The best place this person holds, if it is on a podium. All podiums of a country are read at
   * once and kept for ten minutes, so opening a profile costs one look into the cache.
   */
  async ranking(userId: string, country: string | null): Promise<Ranking | null> {
    if (!country) return null;
    const podiums = await this.cache.remember(`games:podiums:${country}`, RANKINGS_TTL_S, () =>
      this.podiums(country),
    );
    return podiums[userId] ?? null;
  }

  private async podiums(country: string): Promise<Record<string, Ranking>> {
    const rows = await this.prisma.$queryRaw<{ userId: string; type: GameType; rank: number }[]>`
      SELECT t."type"::text AS "type", top."userId", top."rank"
      FROM unnest(enum_range(NULL::"GameType")) AS t("type")
      CROSS JOIN LATERAL (
        SELECT s."userId", (row_number() OVER ())::int AS "rank" FROM (
          SELECT gs."userId" FROM "game_stats" gs
          JOIN "users" u ON u."id" = gs."userId" AND u."status" = 'ACTIVE'
          JOIN "cities" c ON c."id" = u."cityId" AND c."country" = ${country}
          WHERE gs."type" = t."type" AND
            CASE WHEN t."type"::text IN (${Prisma.join([...GROUP_GAMES])}) THEN gs."points" ELSE gs."wins" END > 0
          ORDER BY
            CASE WHEN t."type"::text IN (${Prisma.join([...GROUP_GAMES])}) THEN gs."points" ELSE gs."wins" END DESC,
            gs."updatedAt", gs."userId"
          LIMIT ${PODIUM}
        ) s
      ) top`;
    const best: Record<string, Ranking> = {};
    for (const { userId, type, rank } of rows)
      if (!best[userId] || rank < best[userId].rank) best[userId] = { type, rank };
    return best;
  }
}
