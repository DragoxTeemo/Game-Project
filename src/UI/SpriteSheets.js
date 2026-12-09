export const SPRITE_SHEET_SIZE = Object.freeze({ width: 360, height: 240, scale: 5 });
export const RIDER_FRAME_SIZE = Object.freeze({ width: 120, height: 240, sourceWidth: 24, sourceHeight: 48 });
export const RIDER_FACING_FRAME = Object.freeze({ front: 0, left: 1, right: 2 });
export const VIRUS_TIER_STYLES = Object.freeze({
    Red: Object.freeze({ color: "#dc2626", text: "#ffffff" }),
    Blue: Object.freeze({ color: "#2563eb", text: "#ffffff" }),
    Black: Object.freeze({ color: "#111827", text: "#ffffff" }),
    Silver: Object.freeze({ color: "#cbd5e1", text: "#111827" }),
});

const SHEET_FILES = Object.freeze({
    Echo: "Echo.png", Ace: "Ace.png", BlazE: "Blaze.png", Rose: "Rose.png", Strike: "Strike.png", Star: "Star.png",
    Virions: "Demon_Basic.png", Airbornes: "Demon_Range.png", Cytopaths: "Demon_Strong.png",
});
const ARCHETYPE_ALIASES = Object.freeze({ Virion: "Virions", Airborne: "Airbornes", Cytopath: "Cytopaths" });
const VIRUS_KEYS = new Set(["Virions", "Airbornes", "Cytopaths"]);
const SHEET_URLS = Object.freeze(Object.fromEntries(
    Object.entries(SHEET_FILES).map(([key, file]) => [key, new URL(`../../image/${file}`, import.meta.url).href])
));
const imageCache = new Map();
const imageLoads = new Map();

export function riderFacingFrame(facing = "front") {
    return RIDER_FACING_FRAME[facing] ?? RIDER_FACING_FRAME.front;
}

export function getSpriteSheetKey(unit) {
    if (!unit || typeof unit !== "object") return null;
    if (unit.archetype) {
        const archetype = ARCHETYPE_ALIASES[unit.archetype] ?? unit.archetype;
        if (SHEET_URLS[archetype]) return archetype;
    }
    const codename = unit.codename ?? unit.riderCodename ?? unit.name;
    return SHEET_URLS[codename] ? codename : null;
}

export function getSpriteSheetUrl(unitOrKey) {
    const rawKey = typeof unitOrKey === "string" ? unitOrKey : getSpriteSheetKey(unitOrKey);
    const key = ARCHETYPE_ALIASES[rawKey] ?? rawKey;
    return key ? SHEET_URLS[key] ?? null : null;
}

export function getVirusTierStyle(tier) {
    return VIRUS_TIER_STYLES[tier] ?? null;
}

function drawVirusTierTreatment(ctx, unit, x, y, width, height, size) {
    const tier = String(unit?.tier ?? "");
    const style = getVirusTierStyle(tier);
    if (!style) return;

    ctx.save?.();
    ctx.beginPath?.();
    ctx.rect?.(x, y, width, height);
    ctx.clip?.();
    ctx.globalCompositeOperation = "source-atop";
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = style.color;
    ctx.fillRect(x, y, width, height);
    ctx.restore?.();

    ctx.save?.();
    const badgeX = Math.round(x + 8 * size);
    const badgeY = Math.round(y + 8 * size);
    const badgeWidth = Math.round(58 * size);
    const badgeHeight = Math.round(22 * size);
    ctx.fillStyle = style.color;
    ctx.strokeStyle = "#080b12";
    ctx.lineWidth = Math.max(1, Math.round(2 * size));
    ctx.fillRect(badgeX, badgeY, badgeWidth, badgeHeight);
    ctx.strokeRect(badgeX, badgeY, badgeWidth, badgeHeight);
    ctx.fillStyle = style.text;
    ctx.font = `bold ${Math.max(10, Math.round(12 * size))}px system-ui, sans-serif`;
    ctx.textBaseline = "middle";
    ctx.fillText(tier, badgeX + Math.round(5 * size), badgeY + Math.round(badgeHeight / 2));
    ctx.restore?.();
}

function getImage(key) {
    if (typeof Image === "undefined" || !SHEET_URLS[key]) return null;
    let image = imageCache.get(key);
    if (!image) {
        image = new Image();
        image.decoding = "async";
        imageCache.set(key, image);
    }
    return image;
}

function loadSheet(key) {
    const image = getImage(key);
    if (!image) return Promise.resolve(false);
    if (image.src && image.complete) return Promise.resolve(image.naturalWidth === 360 && image.naturalHeight === 240);
    if (imageLoads.has(key)) return imageLoads.get(key);
    const loading = new Promise(resolve => {
        image.addEventListener("load", () => resolve(image.naturalWidth === 360 && image.naturalHeight === 240), { once: true });
        image.addEventListener("error", () => resolve(false), { once: true });
    });
    imageLoads.set(key, loading);
    image.src = SHEET_URLS[key];
    return loading;
}

export function preloadSpriteSheets() {
    if (typeof Image === "undefined") return Promise.resolve([]);
    return Promise.all(Object.keys(SHEET_URLS).map(loadSheet));
}

/** Draws a 120×240 Rider facing frame or a 360×240 front-facing Virus sheet. */
export function drawUnitSprite(ctx, unit, x, y, { facing = unit?.facing ?? "front", scale = 1 } = {}) {
    if (!ctx || typeof ctx.drawImage !== "function") return false;
    const key = getSpriteSheetKey(unit);
    const image = key && getImage(key);
    if (key && image && !image.src) loadSheet(key);
    if (!image?.complete || image.naturalWidth !== 360 || image.naturalHeight !== 240) return false;
    const isVirus = VIRUS_KEYS.has(key);
    const size = Math.max(0.01, Number(scale) || 1);
    const width = Math.round((isVirus ? 360 : 120) * size);
    const height = Math.round(240 * size);
    ctx.save?.();
    ctx.imageSmoothingEnabled = false;
    try {
        if (isVirus) {
            ctx.drawImage(image, 0, 0, 360, 240, Math.round(x), Math.round(y), width, height);
            drawVirusTierTreatment(ctx, unit, Math.round(x), Math.round(y), width, height, size);
        }
        else ctx.drawImage(image, riderFacingFrame(facing) * 120, 0, 120, 240, Math.round(x), Math.round(y), width, height);
    } catch {
        ctx.restore?.();
        return false;
    }
    ctx.restore?.();
    return true;
}
