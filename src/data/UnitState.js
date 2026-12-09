// Single definition of "still in the fight". 
export const isAlive = u => !!u && u.hp > 0 && !u.isDefeated;

export function reviveUnit(unit, hp = null) {
    if (!unit || typeof unit !== "object") return false;
    const maxHp = Math.max(1, Number(unit.maxHp ?? unit.maxHP) || 1);
    const requestedHp = hp === null ? Math.max(1, Math.floor(maxHp * 0.25)) : Number(hp);
    if (!Number.isFinite(requestedHp) || requestedHp <= 0) return false;
    unit.hp = Math.min(maxHp, Math.max(1, requestedHp));
    unit.isDefeated = false;
    return true;
}
