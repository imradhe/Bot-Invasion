// Pathfinding and line of sight over the campus. Positions are map coordinates {x, y}.
import { BOUNDS, blocked, lineBlocked, floorAt } from './world.js';

const [X0, X1, Y0, Y1] = BOUNDS;
const STEP = 1, W = Math.ceil((X1 - X0) / STEP), H = Math.ceil((Y1 - Y0) / STEP);
const grids = new Map(); // one per floor height: 0 unknown, 1 open, 2 solid. Filled as it is needed.
/** Call when what is solid has changed. */
export const forget = () => grids.clear();
const gridAt = h => grids.get(h) || grids.set(h, new Uint8Array(W * H)).get(h);
/** blocked(), for something standing h metres up (0: on the ground): upstairs there must also be a floor to stand on. */
export const barred = (x, y, r, h = 0) => h ? blocked(x, y, r, h) || (h > 1.5 && Math.abs(floorAt(x, y, h, 0.5) - h) > 0.7) : blocked(x, y, r);
const cellX = i => X0 + (i + 0.5) * STEP, cellY = j => Y0 + (j + 0.5) * STEP;
function open(grid, h, i, j) {
  if (i < 0 || j < 0 || i >= W || j >= H) return false;
  const k = j * W + i;
  return (grid[k] ||= barred(cellX(i), cellY(j), 0.5, h) ? 2 : 1) === 1;
}

/** The closest spot to (x, y) with r metres of clear space around it. */
export function nearestFree(x, y, r = 1, h = 0) {
  for (let d = 0; d < 40; d += 1.5) for (let a = 0; a < 6.28; a += 0.4) {
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
    if (!barred(px, py, r, h)) return { x: px, y: py };
  }
  return { x, y };
}

/** Can something of radius r walk straight from a to b? */
export function walkable(a, b, r = 0.5, h = 0) {
  const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(d / 0.6);
  for (let i = 1; i <= n; i++) if (barred(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n, r, h)) return false;
  return true;
}
/** Can a see b? Walls block the view, and so does being on another floor. */
export function sees(a, b) {
  return Math.abs((a.h || 0) - (b.h || 0)) < 1.8 && !lineBlocked(a, b, (a.h || 0) + 1.4);
}

/** A* over the grid. Returns waypoints from `from` to (or as near as it can get to) `to`. */
export function findPath(from, to, limit = 7000, h = 0) {
  const grid = gridAt(h);
  const at = p => [Math.floor((p.x - X0) / STEP), Math.floor((p.y - Y0) / STEP)];
  const [si, sj] = at(from), [gi, gj] = at(to);
  const start = sj * W + si;
  const heuristic = (i, j) => Math.hypot(i - gi, j - gj);
  const cost = new Map([[start, 0]]), came = new Map(), done = new Set();
  const heap = [[heuristic(si, sj), start]];
  const push = item => {
    let i = heap.push(item) - 1;
    for (let p; i && heap[p = (i - 1) >> 1][0] > item[0]; i = p) heap[i] = heap[p];
    heap[i] = item;
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      let i = 0;
      for (let c; (c = 2 * i + 1) < heap.length; i = c) {
        if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
        if (heap[c][0] >= last[0]) break;
        heap[i] = heap[c];
      }
      heap[i] = last;
    }
    return top;
  };
  let best = start, bestH = heuristic(si, sj);
  while (heap.length && done.size < limit) {
    const [, k] = pop();
    if (done.has(k)) continue;
    done.add(k);
    const i = k % W, j = (k - i) / W, left = heuristic(i, j);
    if (left < bestH) { best = k; bestH = left; }
    if (left < 1) break;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if ((!di && !dj) || !open(grid, h, i + di, j + dj)) continue;
      if (di && dj && (!open(grid, h, i + di, j) || !open(grid, h, i, j + dj))) continue; // no cutting corners
      const n = k + dj * W + di, g = cost.get(k) + (di && dj ? 1.414 : 1);
      if (g < (cost.get(n) ?? Infinity)) { cost.set(n, g); came.set(n, k); push([g + heuristic(i + di, j + dj), n]); }
    }
  }
  const path = [];
  for (let k = best; k !== undefined && k !== start; k = came.get(k)) {
    const i = k % W; path.unshift({ x: cellX(i), y: cellY((k - i) / W) });
  }
  return path;
}
