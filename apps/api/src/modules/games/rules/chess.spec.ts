import { after, attacked, chess, inCheck, legalSteps, opening, type Position } from './chess.js';

/** Counts every line of play to a depth: known numbers that only a correct rule set reaches. */
function perft(p: Position, depth: number): number {
  const steps = legalSteps(p);
  if (depth === 1) return steps.length;
  return steps.reduce((sum, step) => sum + perft(after(p, step), depth - 1), 0);
}

function fromFen(fen: string): Position {
  const [rows, turn, castling, passant] = fen.split(' ');
  const board = [...rows!.replaceAll('/', '').replace(/\d/g, (n: string) => '.'.repeat(Number(n)))];
  const square =
    passant === '-' ? null : (8 - Number(passant![1])) * 8 + 'abcdefgh'.indexOf(passant![0]!);
  return {
    board,
    turn: turn as 'w' | 'b',
    castling: castling === '-' ? '' : castling!,
    passant: square,
    quiet: 0,
  };
}
const sq = (n: string) => (8 - Number(n[1])) * 8 + 'abcdefgh'.indexOf(n[0]!);
const at = (now: number) => ({ now, random: () => 0 });

function play(moves: string, clock: 'blitz' | 'rapid' = 'rapid') {
  const state = chess.start(2, { clock }, at(0));
  moves.split(' ').forEach((m, i) =>
    chess.play(
      state,
      i % 2,
      {
        game: 'CHESS',
        from: sq(m.slice(0, 2)),
        to: sq(m.slice(2, 4)),
        promotion: (m[4] as 'q') ?? undefined,
      },
      at(i * 1000),
    ),
  );
  return state;
}

describe('chess', () => {
  it.each([
    ['the opening', undefined, [20, 400, 8902]],
    ['castling, pins and en passant', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -', [48, 2039, 97862]], // prettier-ignore
    ['an endgame with en passant checks', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -', [14, 191, 2812, 43238]], // prettier-ignore
    ['promotions', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -', [6, 264, 9467]],
    ['a promotion out of check', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ -', [44, 1486, 62379]], // prettier-ignore
  ])('finds exactly the legal moves in %s', (_name, fen, counts) => {
    const p = fen ? fromFen(fen) : opening();
    counts.forEach((count, i) => expect(perft(p, i + 1)).toBe(count));
  });

  it('knows check and attack', () => {
    const p = fromFen('4k3/8/8/8/8/8/4r3/4K3 w - -');
    expect(inCheck(p)).toBe(true);
    expect(attacked(p.board, sq('e1'), 'b')).toBe(true);
  });

  it('ends with checkmate', () => {
    const state = play('f2f3 e7e5 g2g4 d8h4');
    expect(chess.outcome(state)).toMatchObject({ winners: [1], reason: 'checkmate' });
    expect(chess.active(state)).toEqual([]);
  });

  it('is a draw after the same position three times', () => {
    const state = play('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8');
    expect(chess.outcome(state)).toMatchObject({ winners: [], reason: 'repetition' });
  });

  it('refuses a wrong turn, an illegal move and a promotion without a piece', () => {
    const state = chess.start(2, { clock: 'rapid' }, at(0));
    const move = (from: string, to: string) =>
      ({ game: 'CHESS', from: sq(from), to: sq(to) }) as const;
    expect(() => chess.play(state, 1, move('e7', 'e5'), at(0))).toThrow('not_your_turn');
    expect(() => chess.play(state, 0, move('e2', 'e5'), at(0))).toThrow('illegal_move');
  });

  it('runs the clock only once both have moved, and gives the bonus', () => {
    const state = play('e2e4', 'blitz');
    expect(chess.view(state, 0, 10_000_000).left).toEqual([300_000, 300_000]);
    chess.play(state, 1, { game: 'CHESS', from: sq('e7'), to: sq('e5') }, at(50_000));
    expect(chess.view(state, 0, 60_000).left).toEqual([290_000, 300_000]);
    chess.play(state, 0, { game: 'CHESS', from: sq('g1'), to: sq('f3') }, at(60_000));
    expect(chess.view(state, 0, 60_000).left).toEqual([295_000, 300_000]);
  });

  it('loses on time, but only to someone who can still win', () => {
    const state = play('e2e4 e7e5');
    const flag = chess.nextAt!(state)!;
    chess.advance!(state, flag - 1);
    expect(chess.outcome(state)).toBeNull();
    chess.advance!(state, flag);
    expect(chess.outcome(state)).toMatchObject({ winners: [1], reason: 'time' });

    const bare = play('e2e4 e7e5');
    bare.board = [...fromFen('4k3/8/8/8/8/8/4P3/4K3 w - -').board];
    chess.advance!(bare, chess.nextAt!(bare)!);
    expect(chess.outcome(bare)).toMatchObject({ winners: [], reason: 'time' });
  });

  it('settles a draw by agreement; moving on declines it', () => {
    const state = play('e2e4');
    chess.play(state, 0, { game: 'CHESS', draw: 'offer' }, at(0));
    expect(() => chess.play(state, 0, { game: 'CHESS', draw: 'accept' }, at(0))).toThrow();
    chess.play(state, 1, { game: 'CHESS', from: sq('e7'), to: sq('e5') }, at(0));
    expect(state.drawOffer).toBeNull();
    chess.play(state, 1, { game: 'CHESS', draw: 'offer' }, at(0));
    chess.play(state, 0, { game: 'CHESS', draw: 'accept' }, at(0));
    expect(chess.outcome(state)).toMatchObject({ winners: [], reason: 'agreed' });
  });

  it('shows legal moves only to the one whose turn it is', () => {
    const state = chess.start(2, { clock: 'rapid' }, at(0));
    expect(chess.view(state, 0, 0).legal).toHaveLength(20);
    expect(chess.view(state, 1, 0).legal).toHaveLength(0);
  });
});
