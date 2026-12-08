import { isPassable } from "./Pathfinding.js";

function shuffleInPlace(items) {
    for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
}

export function createOpenGrid(width = 15, height = 15) {
    const safeW = Math.max(1, Math.floor(Number(width) || 15));
    const safeH = Math.max(1, Math.floor(Number(height) || 15));

    return Array.from({ length: safeW }, (_, x) =>
        Array.from({ length: safeH }, (__, y) => ({
            x,
            y,
            type: "floor",
            cost: 1,
            isIndestructible: false,
            isCover: false
        }))
    );
}

// Heroes start on the left edge band, foes on the right. Never on blocked tiles or on each other.
export function placeUnits(grid, heroes = [], foes = []) {
    if (!Array.isArray(grid) || grid.length === 0 || !Array.isArray(grid[0]) || grid[0].length === 0) {
        return { placed: 0, unplaced: [...(heroes || []), ...(foes || [])] };
    }

    const w = grid.length;
    const h = grid[0].length;
    const taken = new Set();
    const unplaced = [];
    let placedCount = 0;

    const place = (units, xMin, xMax) => {
        if (!Array.isArray(units) || units.length === 0) return;

        let lo = Math.max(0, Math.min(w - 1, xMin));
        let hi = Math.max(0, Math.min(w - 1, xMax));
        if (lo > hi) [lo, hi] = [hi, lo];

        const collectFree = () => {
            const out = [];
            for (let x = lo; x <= hi; x++) {
                const colLen = Array.isArray(grid[x]) ? grid[x].length : h;
                for (let y = 0; y < colLen; y++) {
                    const key = `${x},${y}`;
                    if (isPassable(grid, x, y) && !taken.has(key)) {
                        out.push({ x, y });
                    }
                }
            }
            return out;
        };

        let spots = collectFree();
        while (spots.length < units.length && (lo > 0 || hi < w - 1)) {
            const prevLo = lo;
            const prevHi = hi;
            lo = Math.max(0, lo - 1);
            hi = Math.min(w - 1, hi + 1);
            if (lo === prevLo && hi === prevHi) break;
            spots = collectFree();
        }

        shuffleInPlace(spots);

        for (let i = 0; i < units.length; i++) {
            const unit = units[i];
            if (!unit) continue;
            if (i < spots.length) {
                unit.x = spots[i].x;
                unit.y = spots[i].y;
                taken.add(`${unit.x},${unit.y}`);
                placedCount++;
            } else {
                unplaced.push(unit);
            }
        }
    };

    place(heroes, 0, Math.min(2, w - 1));
    place(foes, Math.max(0, w - 3), w - 1);

    return { placed: placedCount, unplaced };
}