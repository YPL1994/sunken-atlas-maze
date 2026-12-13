// The Drowned Atlas — a sunken map archive you chart before the tide takes it.
// Layout constants and the three archive chapters. Everything is drawn on one
// 1280x480 canvas: the flooded stacks on the left, your inked chart on the right.
export const VIEW = { width: 1280, height: 480 };
export const BOARD = { x: 8, y: 54, width: 1112, height: 418 };
export const PANEL = { x: 1128, y: 8, width: 144, height: 464 };

export const CHAPTERS = [
  {
    name: 'Chapter I — The Reading Room',
    short: 'Reading Room',
    cols: 34, rows: 13, seals: 3, braid: 0.10,
    tideSeconds: 165, floodEvery: 26, currents: 0, lanterns: 2, pings: 3, wardens: 1,
    sight: 3.4, blurb: 'Three brass seals wake the tide gate.',
  },
  {
    name: 'Chapter II — The Chart Vault',
    short: 'Chart Vault',
    cols: 38, rows: 14, seals: 4, braid: 0.14,
    tideSeconds: 190, floodEvery: 22, currents: 5, lanterns: 2, pings: 3, wardens: 1,
    sight: 3.2, blurb: 'Currents shove you down the flooded aisles.',
  },
  {
    name: 'Chapter III — The Sunken Stacks',
    short: 'Sunken Stacks',
    cols: 42, rows: 15, seals: 5, braid: 0.18,
    tideSeconds: 220, floodEvery: 18, currents: 8, lanterns: 3, pings: 4, wardens: 2,
    sight: 3.0, blurb: 'Five seals, thin light, and the water is impatient.',
  },
];

export const PALETTE = {
  ink: '#10222b',
  deep: '#0a2e3d',
  sea: '#14607a',
  foam: '#bfe8dd',
  parchment: '#e8d9ae',
  parchmentDark: '#cbb47c',
  brass: '#e0a83c',
  brassBright: '#ffd66e',
  coral: '#ff7a59',
  wall: '#102f3d',
  wallTop: '#2a7d94',
  floor: '#ecd29c',
  floorWet: '#9db8a4',
  fog: '#071820',
};

export const SCORE = {
  seal: 250,
  chartCell: 4,
  lantern: 60,
  chapter: 500,
  secondLeft: 6,
  stepCost: 1,
};
