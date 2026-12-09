/**
 * ---------------------------------------------------------------------------
 * SCREEN FADE: clean transitions between screens
 * ---------------------------------------------------------------------------
 * A full-screen layer in the background color that sits above everything.
 * The pattern for any screen change:
 *
 *   await fade.cover();   // fade to the background color
 *   ...swap screens...    // nobody sees this part
 *   fade.reveal();        // fade the new screen in
 * ---------------------------------------------------------------------------
 */

const DEFAULT_MS = 300;
const reducedMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;

const layer = typeof document === "undefined" ? null : document.createElement("div");
if (layer) {
    layer.setAttribute("aria-hidden", "true");
    layer.style.cssText = `position: fixed; inset: 0; z-index: 1000; opacity: 1;
        background: var(--void, #0e1626); pointer-events: auto;`;
    document.body.appendChild(layer);
}

let running = null; // the animation in progress, if any

function fadeTo(target, ms) {
    if (!layer) return Promise.resolve();
    const from = parseFloat(getComputedStyle(layer).opacity);
    running?.cancel();
    running = null;
    // Block clicks while covering; let them through as soon as a reveal starts
    layer.style.pointerEvents = target === 1 ? "auto" : "none";

    if (reducedMotion || ms === 0 || from === target) {
        layer.style.opacity = target;
        return Promise.resolve();
    }
    layer.style.opacity = from;
    const animation = layer.animate([{ opacity: from }, { opacity: target }], {
        duration: ms * Math.abs(target - from),
        easing: "ease",
    });
    running = animation;
    return animation.finished
        .then(() => { layer.style.opacity = target; })
        .catch(() => {}) // cancelled by a newer fade: that one takes over
        .finally(() => { if (running === animation) running = null; });
}

export const fade = {
    /** Fade to the background color. Resolves once the screen is fully hidden. */
    cover: (ms = DEFAULT_MS) => fadeTo(1, ms),
    /** Fade the current screen in. */
    reveal: (ms = DEFAULT_MS) => fadeTo(0, ms),
};
