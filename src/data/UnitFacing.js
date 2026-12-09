export function facingFromDelta(dx, dy, fallback = "front") {
    const x = Number(dx);
    const y = Number(dy);
    if (!Number.isFinite(x) || !Number.isFinite(y) || (x === 0 && y === 0)) return fallback;
    if (Math.abs(x) > Math.abs(y)) return x < 0 ? "left" : "right";
    return "front";
}

export function faceToward(unit, targetOrDirection, isDirection = false) {
    if (!unit || !targetOrDirection) return unit?.facing ?? "front";
    const dx = Number(targetOrDirection.x);
    const dy = Number(targetOrDirection.y);
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return unit.facing ?? "front";
    const origin = unit.position ?? unit;
    const deltaX = isDirection ? dx : dx - (Number(origin.x) || 0);
    const deltaY = isDirection ? dy : dy - (Number(origin.y) || 0);
    unit.facing = facingFromDelta(deltaX, deltaY, unit.facing ?? "front");
    return unit.facing;
}

export function faceAlongMove(unit, from, to) {
    if (!unit || !from || !to) return unit?.facing ?? "front";
    unit.facing = facingFromDelta(Number(to.x) - Number(from.x), Number(to.y) - Number(from.y), unit.facing ?? "front");
    return unit.facing;
}
