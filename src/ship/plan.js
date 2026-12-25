// Ship plan in metres, shared by the build tool, the renderer and walking. One continuous ship, four decks, no teleports.
// x: + starboard, - port.  y: up, 0 = command center deck.  z: - forward (bow), + aft.
export const WALL = 0.1;
export const Y = { A: -9, B: -6.2, F: -3.4, C: 0 }; // cabins and mess, passage and side walkway, flight deck, command
export const SUN = [0.27, 0.2, -0.94];
// y: floor. h: height. open: outdoors.
export const ROOMS = {
  cabin: { x: [1.05, 4.45], z: [3.0, 7.4], y: Y.A, h: 2.42 },
  corridor: { x: [-0.95, 0.95], z: [1.6, 22.9], y: Y.A, h: 2.42 },
  fore: { x: [-0.95, 0.95], z: [-17.5, 1.5], y: Y.A, h: 2.42 }, // the passageway towards the bow: seen, but closed off by a chain
  mess: { x: [-9.4, -1.05], z: [9.0, 18.4], y: Y.A, h: 2.5 },
  vest: { x: [-0.95, 4.5], z: [19.6, 25.2], y: Y.B, h: 2.42 },
  pass: { x: [1.25, 3.15], z: [-3.6, 19.5], y: Y.B, h: 2.42 },
  lobby: { x: [-1.9, 2.9], z: [-4.95, 1.0], y: Y.F, h: 5.95 },
  command: { x: [-5.4, 3.4], z: [-12.8, -5.1], y: Y.C, h: 2.72 },
  side: { x: [4.6, 6.4], z: [5.2, 26.2], y: Y.B, h: 2.8, open: true },
  isl: { x: [-27.5, 6.3], z: [-62, 60], y: Y.F, h: 30, open: true },
  berth: { x: [-4.45, -1.05], z: [4.4, 8.4], y: Y.A, h: 2.42 }, // four men live here; their door always stands open
  galley: { x: [-8.6, -1.05], z: [18.5, 22.3], y: Y.A, h: 2.5 }, // behind the serving line, seen through the hatch
};
// The serving hatch between mess deck and galley: a hole in both walls. a: along the wall, y: bottom and top.
export const PASS = { rooms: ['mess', 'galley'], axis: 'z', at: 18.45, a: [-6.3, -2.9], y: [1.02, 1.96] };
// Openings cut through both neighbouring walls. axis: wall normal, a/b: the rooms on each side.
// leaf: hinge side (+1/-1 along the wall), side it swings into, and the angle it is baked at (wide open).
// stop: how much of that angle the game uses, where something hangs on the wall behind the door.
export const DOORS = [
  {
    id: 'cabin',
    a: 'corridor',
    b: 'cabin',
    axis: 'x',
    at: 1.0,
    c: 4.15,
    w: 0.9,
    h: 1.98,
    sill: 0.16,
    y: Y.A,
    leaf: { hinge: 1, into: 1, open: -1.745 },
  },
  {
    id: 'berth',
    a: 'corridor',
    b: 'berth',
    axis: 'x',
    at: -1.0,
    c: 6.2,
    w: 0.9,
    h: 1.98,
    sill: 0.16,
    y: Y.A,
    leaf: { hinge: 1, into: -1, open: 1.745 },
  },
  { id: 'fore', a: 'fore', b: 'corridor', axis: 'z', at: 1.55, c: 0, w: 1.5, h: 2.06, sill: 0, y: Y.A },
  { id: 'radar', a: 'command', b: 'command', axis: 'x', at: 1.135, c: -6.75, w: 1.0, h: 2.04, sill: 0, y: Y.C }, // doorway of the radar room
  { id: 'mess1', a: 'mess', b: 'corridor', axis: 'x', at: -1.0, c: 11.3, w: 2.3, h: 2.06, sill: 0, y: Y.A },
  { id: 'mess2', a: 'mess', b: 'corridor', axis: 'x', at: -1.0, c: 15.9, w: 2.3, h: 2.06, sill: 0, y: Y.A },
  {
    id: 'weather',
    a: 'vest',
    b: 'side',
    axis: 'x',
    at: 4.55,
    c: 23.7,
    w: 0.95,
    h: 2.0,
    sill: 0.16,
    y: Y.B,
    leaf: { hinge: 1, into: 1, open: -2.932 },
  },
  {
    id: 'pass',
    a: 'pass',
    b: 'vest',
    axis: 'z',
    at: 19.55,
    c: 2.2,
    w: 0.95,
    h: 1.98,
    sill: 0.16,
    y: Y.B,
    leaf: { hinge: 1, into: 1, open: 1.745 },
  },
  {
    id: 'island',
    a: 'lobby',
    b: 'isl',
    axis: 'z',
    at: 1.08,
    c: 0,
    w: 1.0,
    h: 2.05,
    sill: 0.16,
    y: Y.F,
    leaf: { hinge: 1, into: 1, open: 2.932, stop: 0.88 },
  },
  {
    id: 'command',
    a: 'command',
    b: 'lobby',
    axis: 'z',
    at: -5.05,
    c: 0,
    w: 1.0,
    h: 2.02,
    sill: 0.16,
    y: Y.C,
    leaf: { hinge: 1, into: -1, open: -1.815 },
  },
];
// Steep ship's ladders. They run along z: z0/y0 is the foot, z1/y1 the head.
export const LADDERS = [
  { id: 'lad1', x: 0, w: 0.86, z0: 20.45, z1: 22.4, y0: Y.A, y1: Y.B, lo: 'corridor', hi: 'vest' },
  { id: 'lad2', x: 5.35, w: 0.9, z0: 9.9, z1: 7.7, y0: Y.B, y1: Y.F, lo: 'side', hi: 'isl' },
  { id: 'lad3', x: 0, w: 0.9, z0: -1.25, z1: -3.6, y0: Y.F, y1: Y.C, lo: 'lobby', hi: 'lobby' },
  { id: 'lad4', x: 2.2, w: 0.82, z0: -0.9, z1: -3.0, y0: Y.B, y1: Y.F, lo: 'pass', hi: 'lobby' },
];
// Openings in decks and overheads: x, z ranges; room below loses overhead, room above loses deck.
export const HATCHES = [
  { x: [-0.5, 0.5], z: [20.1, 22.4], y: Y.B, lo: 'corridor', hi: 'vest' },
  { x: [1.74, 2.66], z: [-3.0, -0.65], y: Y.F, lo: 'pass', hi: 'lobby' },
];
// Walkable floors: rooms plus decks inside rooms. Rooms are shrunk by the walker's radius, ladders and doors are not.
export const FLOORS = [
  { id: 'cabin', x: [1.05, 4.45], z: [3.0, 7.4], y: Y.A },
  { id: 'corridor', x: [-0.95, 0.95], z: [1.6, 20.6], y: Y.A },
  { id: 'fore', x: [-0.95, 0.95], z: [0.3, 1.5], y: Y.A },
  { id: 'mess', x: [-9.4, -1.05], z: [9.0, 18.4], y: Y.A },
  { id: 'berth', x: [-4.45, -1.05], z: [4.4, 8.4], y: Y.A },
  { id: 'vest', x: [-0.95, 4.5], z: [22.3, 25.2], y: Y.B },
  { id: 'vest', x: [0.7, 4.5], z: [19.6, 25.2], y: Y.B },
  { id: 'pass', x: [1.25, 3.15], z: [-1.2, 19.5], y: Y.B },
  { id: 'lobby', x: [-1.9, 1.62], z: [-1.5, 1.0], y: Y.F },
  { id: 'lobby', x: [-1.9, 2.9], z: [-0.55, 1.0], y: Y.F },
  { id: 'lobby', x: [0.5, 1.72], z: [-4.95, 1.0], y: Y.F },
  { id: 'lobby', x: [0.5, 2.9], z: [-4.95, -3.0], y: Y.F },
  { id: 'lobby', x: [-1.9, 2.9], z: [-4.95, -3.55], y: Y.C },
  { id: 'command', x: [-5.4, 3.4], z: [-12.8, -5.1], y: Y.C },
  { id: 'side', x: [4.6, 6.4], z: [5.2, 26.2], y: Y.B },
  { id: 'side', x: [6.0, 8.6], z: [12.95, 17.05], y: Y.B },
  { id: 'isl', x: [4.0, 6.35], z: [5.2, 7.9], y: Y.F },
  { id: 'isl', x: [-27.5, 4.5], z: [1.2, 60], y: Y.F },
  { id: 'isl', x: [-27.5, -2.15], z: [-4.85, 60], y: Y.F },
  { id: 'isl', x: [-27.5, -5.05], z: [-62, 60], y: Y.F },
  { id: 'isl', x: [-27.5, 4.5], z: [-62, -12.7], y: Y.F },
];
// Closed doors: set dressing only, no opening.
export const SHUT = [
  { room: 'fore', axis: 'x', at: -0.95, c: -2.2, face: 1 },
  { room: 'fore', axis: 'x', at: 0.95, c: -5.7, face: -1 },
  { room: 'fore', axis: 'x', at: -0.95, c: -10.0, face: 1 },
  { room: 'fore', axis: 'x', at: 0.95, c: -14.4, face: -1 },
  { room: 'fore', axis: 'z', at: -17.5, c: 0, face: 1 },
  { room: 'galley', axis: 'x', at: -8.6, c: 20.7, face: 1 },
  { room: 'corridor', axis: 'x', at: 0.95, c: 9.2, face: -1 },
  { room: 'corridor', axis: 'x', at: 0.95, c: 17.9, face: -1 },
  { room: 'pass', axis: 'x', at: 1.25, c: 4.2, face: 1 },
  { room: 'pass', axis: 'x', at: 3.15, c: 9.6, face: -1 },
  { room: 'pass', axis: 'x', at: 1.25, c: 14.6, face: 1 },
];
// Windows: a = along the wall, y = bottom/top above that room's deck.
export const WINDOWS = [
  ...[-4.45, -3.15, -1.85, -0.55, 0.75, 2.05].map((c) => ({
    room: 'command',
    axis: 'z',
    at: -12.8,
    face: 1,
    a: [c - 0.52 + 0.17, c + 0.52 + 0.17],
    y: [1.12, 2.02],
  })),
  ...[-11.75, -10.4, -9.05, -7.7].map((c) => ({
    room: 'command',
    axis: 'x',
    at: -5.4,
    face: 1,
    a: [c - 0.52, c + 0.52],
    y: [1.12, 2.02],
  })),
  { room: 'cabin', axis: 'x', at: 4.45, face: -1, a: [5.05, 5.55], y: [1.33, 1.83], round: true },
];
// Lamps that feed the light bake (group L) and red battle lanterns (group R). p.y is above the room's deck.
const L = (room, list, i) => list.map((p) => ({ room, p, i: p[3] ?? i }));
export const LAMPS = [
  ...L('cabin', [[4.15, 1.12, 4.86, 1.7]], 7),
  ...L(
    'corridor',
    [3.4, 6.6, 9.9, 13.6, 17.2, 19.5].map((z) => [0, 2.28, z]),
    4.2,
  ),
  ...L(
    'fore',
    [-1.3, -5.5, -10.1, -14.9].map((z) => [0, 2.28, z]),
    4.2,
  ),
  ...L(
    'mess',
    [
      [-3.1, 1.98, 11.4],
      [-6.6, 1.98, 11.4],
      [-3.1, 1.98, 14.4],
      [-6.6, 1.98, 14.4],
      [-3.9, 2.2, 17.75],
      [-6.4, 2.2, 17.75],
    ],
    5.6,
  ),
  ...L(
    'vest',
    [
      [2.2, 2.28, 21.4],
      [1.4, 2.28, 24.2],
    ],
    5.4,
  ),
  ...L(
    'pass',
    [0.4, 5.2, 10.4, 15.6].map((z) => [2.2, 2.28, z]),
    4.2,
  ),
  ...L(
    'lobby',
    [
      [-1.1, 2.35, -0.2, 9],
      [1.5, 5.5, -4.2, 8],
      [2.3, 3.05, -4.2, 5],
    ],
    4.6,
  ),
  ...L(
    'command',
    [
      [-2.9, 2.55, -7.4, 7],
      [-0.25, 2.55, -6.6, 5],
      [1.9, 2.55, -10.4, 6],
      [-1.2, 1.99, -9.35, 4.6],
      [2.2, 2.5, -5.9, 3.4],
      [2.25, 2.3, -8.85, 3.0],
      [-4.15, 2.55, -10.2, 5.6],
    ],
    5,
  ),
  ...L('berth', [[-2.6, 2.28, 6.2]], 5.2),
  ...L(
    'galley',
    [
      [-6.4, 2.28, 20.5],
      [-3.2, 2.28, 20.5],
    ],
    6.2,
  ),
];
// The ceiling lamp of the cabin has a switch. It is baked into the red group, which that room never needs.
export const SWITCHED = L('cabin', [[2.75, 2.3, 5.3]], 7);
// Small things the player can pick up or move. They are baked with their room but stay objects of their own, turning about p.
export const ITEMS = {
  ball: { room: 'cabin', p: [4.02, 0.8, 5.86] },
  lighter: { room: 'cabin', p: [3.92, 0.765, 5.0] },
  lid: { room: 'cabin', p: [3.8996, 0.8086, 5.014] },
  frame: { room: 'cabin', p: [4.26, 0.86, 5.72] },
  pawn: { room: 'cabin', p: [1.6282, 0.4522, 6.9739] },
  lever: { room: 'cabin', p: [1.066, 1.32, 5.0] },
  chair: { room: 'command', p: [-3.75, 0, -11.5] }, // the captain's, and it turns
};
export const REDS = [
  ['cabin', 1.3, 2.1, 3.3],
  ['corridor', 0, 2.2, 8.2],
  ['corridor', 0, 2.2, 18.6],
  ['mess', -8.9, 2.2, 13.6],
  ['vest', 0.9, 2.2, 22.9],
  ['pass', 2.2, 2.2, 2.8],
  ['pass', 2.2, 2.2, 8],
  ['pass', 2.2, 2.2, 13.2],
  ['pass', 2.2, 2.2, 18.4],
  ['lobby', -1.6, 2.4, 0.7],
  ['lobby', 2.6, 5.4, -4.7],
  ['command', -5.1, 2.4, -5.6],
  ['command', 3.1, 2.4, -5.6],
  ['command', -1.2, 2.5, -11.6],
  ['berth', -1.35, 2.1, 7.0],
  ['galley', -8.2, 2.2, 19.2],
].map(([room, ...p]) => ({ room, p, i: 4 }));
// Which parts of the ship can be seen from where.
export const SEE = {
  cabin: ['cabin', 'corridor', 'fore', 'berth'],
  corridor: ['cabin', 'corridor', 'fore', 'mess', 'vest', 'berth', 'galley'],
  fore: ['fore', 'corridor', 'cabin', 'mess', 'berth'],
  mess: ['corridor', 'mess', 'galley'],
  berth: ['berth', 'corridor', 'cabin', 'fore'],
  galley: ['galley', 'mess'],
  vest: ['corridor', 'vest', 'pass', 'side', 'isl'],
  pass: ['pass', 'vest', 'lobby', 'side'],
  side: ['side', 'vest', 'isl', 'lobby'],
  isl: ['side', 'isl', 'lobby', 'command'],
  lobby: ['lobby', 'pass', 'command', 'isl', 'side'],
  command: ['command', 'lobby', 'isl'],
};
