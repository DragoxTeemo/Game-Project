import { isAlive } from "../data/UnitState.js";
import { facingFromDelta } from "../data/UnitFacing.js";

// grid[x][y]; units carry tile coords on unit.x / unit.y.
// Impassable: column, wall, natural_wall, scrap, other living units. Mud costs 2 (unless mover.isImmuneToMud).
const BLOCKED = new Set(["column", "natural_wall", "wall", "scrap"]);
const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]];

class MinHeap {
    constructor(compareFn) {
        this._heap = [];
        this._compare = compareFn;
    }

    get size() {
        return this._heap.length;
    }

    push(item) {
        this._heap.push(item);
        this._bubbleUp(this._heap.length - 1);
    }

    pop() {
        if (this._heap.length === 0) return undefined;
        const top = this._heap[0];
        const last = this._heap.pop();
        if (this._heap.length > 0) {
            this._heap[0] = last;
            this._sinkDown(0);
        }
        return top;
    }

    _bubbleUp(idx) {
        while (idx > 0) {
            const parentIdx = (idx - 1) >> 1;
            if (this._compare(this._heap[idx], this._heap[parentIdx]) >= 0) break;
            [this._heap[idx], this._heap[parentIdx]] = [this._heap[parentIdx], this._heap[idx]];
            idx = parentIdx;
        }
    }

    _sinkDown(idx) {
        const len = this._heap.length;
        while (true) {
            let smallest = idx;
            const left = (idx << 1) + 1;
            const right = left + 1;

            if (left < len && this._compare(this._heap[left], this._heap[smallest]) < 0) {
                smallest = left;
            }
            if (right < len && this._compare(this._heap[right], this._heap[smallest]) < 0) {
                smallest = right;
            }
            if (smallest === idx) break;
            [this._heap[idx], this._heap[smallest]] = [this._heap[smallest], this._heap[idx]];
            idx = smallest;
        }
    }
}

function isValidCoord(grid, pos) {
    if (!pos || typeof pos.x !== "number" || typeof pos.y !== "number") return false;
    if (!Number.isInteger(pos.x) || !Number.isInteger(pos.y)) return false;
    if (!Array.isArray(grid) || pos.x < 0 || pos.x >= grid.length) return false;
    const col = grid[pos.x];
    return Array.isArray(col) && pos.y >= 0 && pos.y < col.length;
}

export const tileDistance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// Speed -> Movement points
export function movementBudget(speed = 0) {
    const s = Number.isFinite(Number(speed)) ? Number(speed) : 0;
    if (s >= 65) return 8;
    if (s >= 45) return 7;
    if (s >= 30) return 6;
    if (s >= 20) return 5;
    if (s >= 10) return 4;
    return 3;
}

export const unitMovePoints = unit => {
    const bonus = Number.isFinite(Number(unit?.moveBonus)) ? Number(unit.moveBonus) : 0;
    return Math.max(0, movementBudget(unit?.speed) + bonus);
};

export function isPassable(grid, x, y) {
    if (!Array.isArray(grid) || x < 0 || x >= grid.length) return false;
    const col = grid[x];
    if (!Array.isArray(col) || y < 0 || y >= col.length) return false;
    const tile = col[y];
    return !!tile && !BLOCKED.has(tile.type) && !tile.isIndestructible;
}

export const tileCost = (tile, mover = null) => {
    if (!tile) return Infinity;
    if (typeof tile.cost === "number" && Number.isFinite(tile.cost) && tile.cost > 0) {
        if (tile.type === "mud" && mover?.isImmuneToMud) return 1;
        return tile.cost;
    }
    return tile.type === "mud" && !mover?.isImmuneToMud ? 2 : 1;
};

function occupiedKeys(units, mover) {
    const keys = new Set();
    if (!Array.isArray(units)) return keys;
    for (const u of units) {
        if (u !== mover && isAlive(u) && typeof u.x === "number" && typeof u.y === "number") {
            keys.add(`${u.x},${u.y}`);
        }
    }
    return keys;
}

// Dijkstra flood limited by budget using a min-heap priority queue.
export function getReachableTiles(grid, start, budget, units = [], mover = null) {
    const numericBudget = Number(budget);
    if (!Number.isFinite(numericBudget) || numericBudget < 0) return [];
    if (!isValidCoord(grid, start) || !isPassable(grid, start.x, start.y)) return [];

    const occupied = occupiedKeys(units, mover);
    const startKey = `${start.x},${start.y}`;
    if (occupied.has(startKey)) return [];

    const best = new Map([[startKey, 0]]);
    const open = new MinHeap((a, b) => a.cost - b.cost);
    open.push({ x: start.x, y: start.y, cost: 0 });

    while (open.size > 0) {
        const cur = open.pop();
        const curKey = `${cur.x},${cur.y}`;
        if (cur.cost > (best.get(curKey) ?? Infinity)) continue;

        for (const [dx, dy] of DIRS) {
            const nx = cur.x + dx;
            const ny = cur.y + dy;
            const key = `${nx},${ny}`;
            if (!isPassable(grid, nx, ny) || occupied.has(key)) continue;

            const stepCost = tileCost(grid[nx][ny], mover);
            if (!Number.isFinite(stepCost) || stepCost < 0) continue;

            const cost = cur.cost + stepCost;
            if (cost > numericBudget || cost >= (best.get(key) ?? Infinity)) continue;

            best.set(key, cost);
            open.push({ x: nx, y: ny, cost });
        }
    }

    return [...best.entries()].map(([k, cost]) => {
        const [x, y] = k.split(",").map(Number);
        return { x, y, cost };
    });
}

// A* using a min-heap priority queue. Returns [start, ..., target] or [].
// The target tile may be occupied (it is the goal), nothing else may.
export function findPath(grid, start, target, units = [], mover = null) {
    if (!isValidCoord(grid, start) || !isValidCoord(grid, target)) return [];
    if (!isPassable(grid, start.x, start.y) || !isPassable(grid, target.x, target.y)) return [];

    if (start.x === target.x && start.y === target.y) {
        return [{ x: start.x, y: start.y }];
    }

    const occupied = occupiedKeys(units, mover);
    const startKey = `${start.x},${start.y}`;
    const tKey = `${target.x},${target.y}`;
    if (occupied.has(startKey) && startKey !== tKey) return [];

    const minHeuristicStep = mover?.isImmuneToMud ? 1 : 1;
    const hStart = tileDistance(start, target) * minHeuristicStep;

    const bestG = new Map([[startKey, 0]]);
    const open = new MinHeap((a, b) => a.f - b.f);
    open.push({ x: start.x, y: start.y, g: 0, f: hStart, parent: null });

    while (open.size > 0) {
        const cur = open.pop();
        const curKey = `${cur.x},${cur.y}`;
        if (cur.g > (bestG.get(curKey) ?? Infinity)) continue;

        if (cur.x === target.x && cur.y === target.y) {
            const path = [];
            for (let n = cur; n; n = n.parent) {
                path.unshift({ x: n.x, y: n.y });
            }
            return path;
        }

        for (const [dx, dy] of DIRS) {
            const nx = cur.x + dx;
            const ny = cur.y + dy;
            const key = `${nx},${ny}`;
            if (!isPassable(grid, nx, ny)) continue;
            if (occupied.has(key) && key !== tKey) continue;

            const stepCost = tileCost(grid[nx][ny], mover);
            if (!Number.isFinite(stepCost) || stepCost < 0) continue;

            const g = cur.g + stepCost;
            if (g >= (bestG.get(key) ?? Infinity)) continue;

            bestG.set(key, g);
            const h = tileDistance({ x: nx, y: ny }, target) * minHeuristicStep;
            open.push({ x: nx, y: ny, g, f: g + h, parent: cur });
        }
    }

    return [];
}
/** Facing after a path move is the direction of its final traversed tile. */
export function getPathFacing(grid, start, target, units = [], mover = null, fallback = "front") {
    const path = findPath(grid, start, target, units, mover);
    if (path.length < 2) return fallback;
    const from = path[path.length - 2];
    const to = path[path.length - 1];
    return facingFromDelta(to.x - from.x, to.y - from.y, fallback);
}
