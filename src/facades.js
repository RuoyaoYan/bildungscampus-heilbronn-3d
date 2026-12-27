// Facades that were measured on photographs, in metres.
// One opening is [from, to, sill, head, kind]; "from" and "to" run along the edge of the outline, seen from outside
// from left to right. Kinds: none = window ribbon, 'c' = two-storey curtain wall, 'o' = open arcade, 'n' = single window.
// Sources: Auer Weber project pages (M east, N west, N south corner, L east/south/north), Kiliansmännle and Rosenzweig on
// Wikimedia Commons (V south/west, M south, I west/south, L west). Sides marked "guess" are on no picture we found.
const row = (list, y0, y1, kind) => list.map(([a, b]) => [a, b, y0, y1, kind]);
const rep = (a, w, step, n) => Array.from({ length: n }, (_, i) => [a + i*step, a + i*step + w]);
const F = [[0, 3.25], [4.9, 7.05], [8.8, 10.95], [12.65, 14.4], [16.15, 17.9], [19.6, 21.35]];      // storeys of M and N
const on = (f, ...list) => row(list, ...F[f]);
const down = (list, c = '#b3afa5') => list.map(([a, b, y0, y1, k]) => [a, b, y0, y1, k, { c, door: a === 15.8 && !y0 }]);      // external blinds let down, as in the user's photograph of the court

// M and N: a six-storey head and a three-storey body. "long" runs from the head to the low end, "back" is the other long side.
export const HEADS = {
  M: { head: 19.6, top: 23.2, low: 13.05,
    end: [...on(5, [.5, 29.15]), ...on(4, [.5, 29.15]), ...on(3, [3.4, 32.15]), ...on(2, [3.4, 32.15]), ...on(1, [3.4, 23]), ...on(0, [3.4, 23]), [26.3, 33.4, 0, 7.05, 'c']],
    long: [...on(5, [.75, 15.8]), ...on(4, [.75, 15.8]), ...on(3, [3.8, 18.85]), ...on(2, [3.8, 70]), [0, 15.9, 0, 7.05, 'c'], ...[0, 1].flatMap(f => on(f, [19.5, 31.6], [33.7, 45.8], [47.9, 60], [62.1, 70.6]))],
    back: [...on(5, [.9, 15.8]), ...on(4, [.9, 15.8]), ...on(3, [3.8, 18.7]), ...on(2, [3.8, 70]), ...[0, 1].flatMap(f => on(f, [2, 15], [19.5, 31.6], [33.7, 45.8], [47.9, 60], [62.1, 70.6]))],      // guess
    inner: [...on(5, [.8, 32.6]), ...on(4, [.8, 32.6]), ...on(3, [5, 32.6])],
    far: down(row([[2.42, 15.05], [18.25, 30.9]], .95, 3.55).concat(row([[2.42, 15.05], [18.25, 30.9]], 5.05, 7.25), row([[2.42, 15.05], [18.25, 30.9]], 8.9, 11.1)), '#54565a') },      // left edge, sills and heads from the photograph; the western half is a guess
  N: { head: 19, top: 23.2, low: 13.05, flip: true,
    end: [...[2, 3, 4, 5].flatMap(f => on(f, [1.9, 7], [8.3, 13.4], [15.8, 20.9], [22.2, 27.3])), ...[0, 1].flatMap(f => on(f, [1.9, 7], [8.3, 13.4], [15.8, 20.9])), ...down([[27.6, 34.3, 0, 7.05, 'c']])],      // only the glazed corner is on a picture
    long: down([...[3, 4, 5].flatMap(f => on(f, [1.95, 7], [8.25, 13.35])), ...on(2, [1.95, 7], [8.25, 13.35]), [0, 6.85, 0, 7.05, 'c'], [8.25, 13.3, 0, 7.05, 'c'], ...[0, 1, 2].flatMap(f => on(f, [15.8, 20.95], [22.2, 27.2], [29.8, 34.8], [36.2, 41.2], [43.9, 48.9]))]),
    back: [...[3, 4, 5].flatMap(f => on(f, [1.95, 7], [8.25, 13.35])), ...[0, 1, 2].flatMap(f => on(f, [1.95, 7], [8.25, 13.35], [15.8, 20.95], [22.2, 27.2], [29.8, 34.8], [36.2, 41.2], [43.9, 48.9]))],      // guess
    inner: [3, 4, 5].flatMap(f => on(f, [2, 7], [8.3, 13.3], [21, 26], [27.3, 32.3])),      // guess
    far: [0, 1, 2].flatMap(f => on(f, [0, 8], [31.35, 34.3])) },
};

const V = [0, 1, 2, 3].map(k => [9.5 + 3.8*k, 11.55 + 3.8*k]), upper = list => V.flatMap(([a, b]) => row(list, a, b, 'n'));
const G = [[1.8, 4.75], [5.95, 8.45], [9.05, 11.6], [12.95, 15.15]], aim = (f, ...l) => row(l, ...G[f]);
const L = [[10.74, 13.1], [14.61, 17.02], [18.58, 20.94], [22.56, 24.92], [26.53, 28.89], null, [33.3, 36.25], [37.38, 40.28]];      // scale checked on five photographs
// the tower shows one pattern on all four sides: five storeys start at the corner, three in the middle are pushed along; one storey has no windows
const tower = l => L.flatMap((y, i) => y ? [[...(i > 1 && i < 5 ? [.2*l, .965*l] : [.045*l, .645*l]), ...y]] : []);
// C after a photograph from the south-west; north and east are guesses
export const FACADES = {
  C: { top: 13.4, faces: [
    [[0, 32.8, 9.35, 12.2], [0, 2.6, 5.3, 7.8], [12.7, 32.8, 5.3, 7.8], [.7, 12.3, 0, 3.5, 'c'], [12.7, 27.5, 0, 3.5, 'c']],
    [[1.5, 29.5, 9.35, 12.2], [1.5, 20, 5.3, 7.8], [3, 20, .9, 3.4]], [[1, 32, 9.35, 12.2], [4, 32, 5.3, 7.8], [1, 27, .9, 3.4]],
    [[1, 22.1, 9.35, 12.2], [29.2, 30.9, 9.35, 12.2], [1, 30.9, 5.3, 7.8], [1, 20, 0, 3.5, 'c'], [21.6, 30.9, 0, 3.5, 'c']] ] },
  V: { top: 24.1, faces: [
    [...upper(rep(2.06, 2.2, 3.93, 5).map(([a, b]) => [a, Math.min(b, 20.3)])), [9.35, 17.65, 0, 8.28, 'p']],
    [...upper(rep(1.9, 2.2, 3.93, 6)), ...row(rep(1.4, 1.9, 3.5, 7), .1, 3.4, 'n'), ...row(rep(1.4, 1.9, 3.5, 7), 4.7, 6.95, 'n')],      // guess
    [...upper(rep(1.5, 2.2, 3.93, 5)), ...row(rep(1.5, 2.2, 3.93, 5), .1, 3.4, 'n'), ...row(rep(1.5, 2.2, 3.93, 5), 4.7, 6.95, 'n')],      // guess
    [...upper(rep(2.25, 2.2, 3.93, 6)), ...row(rep(1.7, 1.9, 3.5, 7), .1, 3.4, 'n'), ...row(rep(1.7, 1.9, 3.5, 7), 4.7, 6.95, 'n')] ] },
  I: { top: 16.4, plinth: 1.6, faces: [
    [...aim(3, [0, 29]), ...aim(2, [2.9, 29]), ...aim(1, [0, 29]), ...aim(0, [0, 3], [25, 38.5])],
    [...aim(3, [.9, 30]), ...aim(2, [3, 33.6]), ...aim(1, [1.5, 32.5]), ...aim(0, [0, 15.6]), [16.5, 24.5, .1, 4.75, 'c']],
    [...aim(3, [2, 38]), ...aim(2, [1, 33]), ...aim(1, [4, 38]), ...aim(0, [3, 14], [18, 36])],      // guess
    [...aim(3, [2.4, 34.9]), ...aim(2, [0, 31.1]), ...aim(1, [0, 34.9]), ...aim(0, [0, 2.1], [8.7, 34.9])] ] },
  L: { top: 43, arcade: { edge: 1, depth: 4.1, h: 8.05 }, faces: [
    [...tower(24.4), [18.4, 20.2, 0, 8.05, 'o'], [21.2, 23.2, 0, 8.05, 'o']],
    [...tower(36.4), ...rep(1.2, 5.84, 7.04, 5).map(([a, b]) => [a, b, 0, 8.05, 'o'])],
    [...tower(24.4), [1.2, 4.1, 0, 8.05, 'o'], [4.1, 7.85, 0, 8.05, 'c'], [9.05, 15.4, 0, 8.05, 'c']],
    [...tower(36.5), [1.2, 35.4, 1, 3.55], [1.2, 35.4, 5.3, 7.8]] ] },
};
