export const SPRITE_SHEET_SIZE = Object.freeze({ width: 360, height: 240, scale: 5 });
export const RIDER_FRAME_SIZE = Object.freeze({ width: 120, height: 240, sourceWidth: 24, sourceHeight: 48 });
export const RIDER_FACING_FRAME = Object.freeze({ front: 0, left: 1, right: 2 });

const SHEET_FILES = Object.freeze({
    Echo: "Echo.png", Ace: "Ace.png", BlazE: "Blaze.png", Rose: "Rose.png", Strike: "Strike.png", Star: "Star.png",
    Virion: "Demon_Basic.png", Virions: "Demon_Basic.png", Airborne: "Demon_Range.png", Airbornes: "Demon_Range.png",
    Cytopath: "Demon_Strong.png", Cytopaths: "Demon_Strong.png",
});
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
    if (unit.archetype && SHEET_URLS[unit.archetype]) return unit.archetype;
    const codename = unit.codename ?? unit.riderCodename ?? unit.name;
    return SHEET_URLS[codename] ? codename : null;
}

export function getSpriteSheetUrl(unitOrKey) {
    const key = typeof unitOrKey === "string" ? unitOrKey : getSpriteSheetKey(unitOrKey);
    return key ? SHEET_URLS[key] ?? null : null;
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
    const isVirus = Boolean(unit?.archetype && SHEET_URLS[unit.archetype]);
    const size = Math.max(0.01, Number(scale) || 1);
    const width = Math.round((isVirus ? 360 : 120) * size);
    const height = Math.round(240 * size);
    ctx.save?.();
    ctx.imageSmoothingEnabled = false;
    try {
        if (isVirus) ctx.drawImage(image, 0, 0, 360, 240, Math.round(x), Math.round(y), width, height);
        else ctx.drawImage(image, riderFacingFrame(facing) * 120, 0, 120, 240, Math.round(x), Math.round(y), width, height);
    } catch {
        ctx.restore?.();
        return false;
    }
    ctx.restore?.();
    return true;
}
