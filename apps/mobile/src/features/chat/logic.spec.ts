import { describe, expect, it } from 'vitest';
import {
  asSeenByMe,
  clockOf,
  dayLabel,
  mergeNewestFirst,
  newClientId,
  readEveryMs,
  sameBlock,
  startsDay,
  systemPreview,
} from './logic';
import type { Message } from './queries';

const at = (h: number, m = 0, day = 10) => new Date(2027, 0, day, h, m).toISOString();
const msg = (id: string, sender: string, time: string, kind = 'TEXT') => ({
  id,
  sender: { id: sender },
  createdAt: time,
  kind,
});

describe('chat logic', () => {
  it('merges pages without repeats, keeping the newer copy', () => {
    const merged = mergeNewestFirst(
      [
        { id: '3', text: 'c' },
        { id: '2', text: 'edited' },
      ],
      [
        { id: '2', text: 'old' },
        { id: '1', text: 'a' },
      ],
    );
    expect(merged.map((m) => m.text)).toEqual(['c', 'edited', 'a']);
  });

  it('splits days and groups one person’s quick messages', () => {
    expect(startsDay({ createdAt: at(9) }, undefined)).toBe(true);
    expect(startsDay({ createdAt: at(9) }, { createdAt: at(23, 0, 9) })).toBe(true);
    expect(sameBlock(msg('2', 'a', at(9, 3)), msg('1', 'a', at(9, 0)))).toBe(true);
    expect(sameBlock(msg('2', 'a', at(9, 30)), msg('1', 'a', at(9, 0)))).toBe(false);
    expect(sameBlock(msg('2', 'b', at(9, 1)), msg('1', 'a', at(9, 0)))).toBe(false);
  });

  it('makes client ids the server accepts', () => {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    expect(newClientId()).toMatch(uuid);
    expect(newClientId(() => 0.999999)).toMatch(uuid);
    expect(newClientId()).not.toBe(newClientId());
  });

  it('names today and yesterday, and times voice notes', () => {
    const now = new Date(2027, 0, 10, 12);
    expect(dayLabel(at(1), now)).toBe('today');
    expect(dayLabel(at(22, 0, 9), now)).toBe('yesterday');
    expect(dayLabel(at(9, 0, 3), now)).toBe('date');
    expect(clockOf(65_400)).toBe('1:05');
  });
});

describe('systemPreview', () => {
  it('words a call from the side of whoever reads it', () => {
    expect(systemPreview({ event: 'call_missed', isMine: false })).toBe('missed');
    expect(systemPreview({ event: 'call_missed', isMine: true })).toBe('call');
    expect(systemPreview({ event: 'call_ended', isMine: false })).toBe('call');
  });
  it('keeps the general line for everything else', () => {
    expect(systemPreview({ event: 'renamed', isMine: false })).toBe('system');
    expect(systemPreview({ event: null, isMine: false })).toBe('system');
  });

  it('keeps what is mine about a message that everybody is told of', () => {
    const told = {
      id: 'm1',
      sender: { id: 'them' },
      isMine: false,
      reactions: [
        { emoji: '👍', count: 3, mine: false },
        { emoji: '🔥', count: 1, mine: false },
      ],
      poll: {
        options: [
          { id: 'a', votedByMe: false },
          { id: 'b', votedByMe: false },
        ],
      },
      game: null,
    } as unknown as Message;
    const known = {
      ...told,
      reactions: [{ emoji: '👍', count: 2, mine: true }],
      poll: { options: [{ id: 'b', votedByMe: true }] },
    } as unknown as Message;

    const seen = asSeenByMe(told, known, 'me');
    expect(seen.isMine).toBe(false);
    expect(seen.reactions).toEqual([
      { emoji: '👍', count: 3, mine: true },
      { emoji: '🔥', count: 1, mine: false },
    ]);
    expect(seen.poll?.options.map((o) => o.votedByMe)).toEqual([false, true]);
    // Sent from my other phone.
    expect(asSeenByMe(told, undefined, 'them').isMine).toBe(true);
    // A line of the app itself belongs to nobody.
    expect(asSeenByMe({ ...told, sender: null }, undefined, undefined).isMine).toBe(false);
  });

  it('knows who sits at a game, also when not everybody is listed', () => {
    const game = (players: string[], playerCount: number, joined = false) =>
      ({
        sender: null,
        reactions: [],
        poll: null,
        game: { players: players.map((id) => ({ user: { id } })), playerCount, joined },
      }) as unknown as Message;
    const joined = (told: Message, known?: Message) => asSeenByMe(told, known, 'me').game?.joined;
    expect(joined(game(['me'], 1))).toBe(true);
    expect(joined(game(['a', 'b'], 9), game(['a'], 9, true))).toBe(true);
    // I got up again.
    expect(joined(game(['a'], 1), game(['a', 'me'], 2, true))).toBe(false);
  });

  it('says less often how far it has read, the more people are in a chat', () => {
    const every = [
      { kind: 'direct', memberCount: 2 },
      { kind: 'group', memberCount: 50 },
      { kind: 'circle', memberCount: 4000 },
    ].map(readEveryMs);
    expect(every).toEqual([...every].sort((a, b) => a - b));
    expect(new Set(every).size).toBe(3);
  });
});
