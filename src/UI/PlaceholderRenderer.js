const RIDER_COLORS = Object.freeze({
    Echo: "#55d6be",
    Ace: "#f4c542",
    BlazE: "#ef493f",
    Rose: "#ed78a8",
    Strike: "#68a7ff",
    Star: "#bd8cff",
});

const VIRUS_TIER_COLORS = Object.freeze({
    Red: "#f04452",
    Blue: "#4189ed",
    Black: "#3c3948",
    Silver: "#b9c6d4",
});

const VIRUS_SHAPES = Object.freeze({
    Virions: [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]],
    Airbornes: [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1], [-1, 0], [3, 0]],
    Cytopaths: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]],
});

function drawPixelPattern(ctx, centerX, topY, size, color, pattern) {
    ctx.fillStyle = color;
    for (const [column, row] of pattern) {
        ctx.fillRect(centerX + column * size, topY + row * size, size - 1, size - 1);
    }
}

/** Draws a labeled, pixel-style combat placeholder. `baselineY` is the sprite's bottom edge. */
export function drawUnitPlaceholder(ctx, unit, centerX, baselineY, pixelSize = 8) {
    if (!ctx || typeof ctx.fillRect !== "function" || !unit) return false;
    const size = Math.max(3, Number(pixelSize) || 8);
    const isVirus = Boolean(unit.archetype || unit.tier);
    const name = isVirus
        ? (unit.title || unit.name || unit.archetype || "Virus")
        : (unit.codename || unit.name || "Rider");
    const tier = unit.tier || "";
    const color = isVirus
        ? (VIRUS_TIER_COLORS[tier] || "#dc4b70")
        : (RIDER_COLORS[name] || "#8da0b8");
    const pattern = isVirus
        ? (VIRUS_SHAPES[unit.archetype] || VIRUS_SHAPES.Virions)
        : [[0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [2, 1], [3, 1], [0, 2], [1, 2], [2, 2]];
    const left = centerX - (size * 2);
    const height = (Math.max(...pattern.map(([, row]) => row)) + 1) * size;
    const top = baselineY - height;

    ctx.save?.();
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.font = `${Math.max(10, size + 3)}px sans-serif`;
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#111827";
    const label = isVirus && tier ? `${name} · ${tier}` : name;
    ctx.strokeText?.(label, centerX, top - 3);
    ctx.fillStyle = "#ffffff";
    ctx.fillText?.(label, centerX, top - 3);

    drawPixelPattern(ctx, left, top, size, color, pattern);
    // Bright center pixels make tier and rider colors readable at small sizes.
    ctx.fillStyle = isVirus ? "#fff1bd" : "#f7f7ff";
    ctx.fillRect(centerX, top + size, Math.max(2, size - 1), Math.max(2, size - 1));
    ctx.restore?.();
    return true;
}

export function drawPlaceholderParty(ctx, units, positions, pixelSize = 8) {
    if (!Array.isArray(units) || !Array.isArray(positions)) return 0;
    return units.reduce((drawn, unit, index) => {
        const position = positions[index];
        if (!position) return drawn;
        return drawn + (drawUnitPlaceholder(ctx, unit, position.x, position.y, pixelSize) ? 1 : 0);
    }, 0);
}
