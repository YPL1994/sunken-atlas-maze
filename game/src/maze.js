// Maze carving for the archive stacks: a recursive-backtracker labyrinth,
// then a few walls are knocked through ("braiding") so a wrong turn can loop
// back instead of always ending in a dead end. Walls live on cell edges.
import { hashCell } from './random.js';

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { name: 'east', dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { name: 'south', dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { name: 'west', dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function key(x, y) { return `${x},${y}`; }
export function inside(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}
export function cellAt(maze, x, y) { return maze.cells[y * maze.cols + x]; }

export function carveMaze(cols, rows, rng, braid) {
  const cells = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, seen: false });
    }
  }
  const maze = { cols, rows, cells };
  const stack = [cellAt(maze, 0, 0)];
  stack[0].seen = true;
  while (stack.length) {
    const current = stack[stack.length - 1];
    const options = DIRS
      .map((dir) => ({ dir, next: inside(maze, current.x + dir.dx, current.y + dir.dy)
        ? cellAt(maze, current.x + dir.dx, current.y + dir.dy) : null }))
      .filter((option) => option.next && !option.next.seen);
    if (!options.length) { stack.pop(); continue; }
    const { dir, next } = options[rng.int(options.length)];
    current.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.seen = true;
    stack.push(next);
  }
  // Braid: open extra loops so routes can be re-planned under the tide.
  for (const cell of cells) {
    if (rng.next() > braid) continue;
    const closed = DIRS.filter((dir) => cell.walls[dir.wall]
      && inside(maze, cell.x + dir.dx, cell.y + dir.dy));
    if (!closed.length) continue;
    const dir = closed[rng.int(closed.length)];
    cell.walls[dir.wall] = false;
    cellAt(maze, cell.x + dir.dx, cell.y + dir.dy).walls[dir.opposite] = false;
  }
  return maze;
}

export function openNeighbours(maze, x, y) {
  const cell = cellAt(maze, x, y);
  const out = [];
  for (const dir of DIRS) {
    if (cell.walls[dir.wall]) continue;
    const nx = x + dir.dx; const ny = y + dir.dy;
    if (inside(maze, nx, ny)) out.push({ x: nx, y: ny, dir });
  }
  return out;
}

export function canStep(maze, x, y, dir) {
  return inside(maze, x + dir.dx, y + dir.dy) && !cellAt(maze, x, y).walls[dir.wall];
}

/** Breadth-first distances from one cell, following open passages only. */
export function distanceMap(maze, start) {
  const dist = new Map([[key(start.x, start.y), 0]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    const d = dist.get(key(current.x, current.y));
    for (const next of openNeighbours(maze, current.x, current.y)) {
      const k = key(next.x, next.y);
      if (!dist.has(k)) { dist.set(k, d + 1); queue.push(next); }
    }
  }
  return dist;
}

/** Shortest open path between two cells (for click-to-walk and the compass). */
export function findPath(maze, start, goal) {
  const prev = new Map([[key(start.x, start.y), null]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    if (current.x === goal.x && current.y === goal.y) break;
    for (const next of openNeighbours(maze, current.x, current.y)) {
      const k = key(next.x, next.y);
      if (!prev.has(k)) { prev.set(k, current); queue.push(next); }
    }
  }
  if (!prev.has(key(goal.x, goal.y))) return [];
  const path = [];
  let cursor = goal;
  while (cursor && !(cursor.x === start.x && cursor.y === start.y)) {
    path.push({ x: cursor.x, y: cursor.y });
    cursor = prev.get(key(cursor.x, cursor.y));
  }
  return path.reverse();
}

/**
 * Scatter the chapter's furniture: seals in far dead ends worth detouring for,
 * lanterns and sonar shells along the way, currents in straight aisles, and
 * low cells the tide floods first. Placement is seeded and spread apart.
 */
export function furnishChapter(maze, chapter, rng, seed) {
  const start = { x: 0, y: maze.rows - 1 };
  const dist = distanceMap(maze, start);
  const far = [...maze.cells]
    .filter((cell) => !(cell.x === start.x && cell.y === start.y))
    .sort((a, b) => (dist.get(key(b.x, b.y)) || 0) - (dist.get(key(a.x, a.y)) || 0));
  const exit = { x: far[0].x, y: far[0].y };
  const taken = new Set([key(start.x, start.y), key(exit.x, exit.y)]);
  const spread = (count, pool) => {
    const chosen = [];
    for (const cell of pool) {
      if (chosen.length >= count) break;
      if (taken.has(key(cell.x, cell.y))) continue;
      if (chosen.some((c) => Math.abs(c.x - cell.x) + Math.abs(c.y - cell.y) < 5)) continue;
      chosen.push({ x: cell.x, y: cell.y });
      taken.add(key(cell.x, cell.y));
    }
    return chosen;
  };
  const deadEnds = rng.shuffle(maze.cells.filter((cell) => {
    const open = DIRS.filter((dir) => !cell.walls[dir.wall]).length;
    return open === 1 && (dist.get(key(cell.x, cell.y)) || 0) > 8;
  }));
  const seals = spread(chapter.seals, [...deadEnds, ...far.slice(4)]);
  const mid = rng.shuffle(maze.cells.filter((cell) => {
    const d = dist.get(key(cell.x, cell.y)) || 0;
    return d > 5 && d < (dist.get(key(exit.x, exit.y)) || 0);
  }));
  const lanterns = spread(chapter.lanterns, mid);
  const shells = spread(2, mid);
  const currents = [];
  for (const cell of rng.shuffle(maze.cells)) {
    if (currents.length >= chapter.currents) break;
    if (taken.has(key(cell.x, cell.y))) continue;
    const straight = (!cell.walls.e && !cell.walls.w && cell.walls.n && cell.walls.s)
      ? (rng.next() < 0.5 ? DIRS[1] : DIRS[3])
      : (!cell.walls.n && !cell.walls.s && cell.walls.e && cell.walls.w)
        ? (rng.next() < 0.5 ? DIRS[2] : DIRS[0]) : null;
    if (!straight) continue;
    currents.push({ x: cell.x, y: cell.y, dir: straight });
    taken.add(key(cell.x, cell.y));
  }
  const lowCells = new Set();
  for (const cell of maze.cells) {
    if (hashCell(cell.x, cell.y, seed) < 0.16) lowCells.add(key(cell.x, cell.y));
  }
  return { start, exit, seals, lanterns, shells, currents, lowCells };
}
