import { getSpriteSheetUrl, riderFacingFrame } from "../UI/SpriteSheets.js";

/**
 * ---------------------------------------------------------------------------
 * VISUAL NOVEL ENGINE
 * ---------------------------------------------------------------------------
 * Three pieces:
 *   1. VNRunner   - pure logic. Walks through scene data, tracks flags and
 *                   who is on screen. No DOM, so it can be tested in Node.
 *   2. VNRenderer - draws the scene using the bw- classes from bw-ui.css.
 *   3. VisualNovel.play(sceneId, config) - glues them together and returns a
 *                   Promise that resolves when the scene hits an { end } node.
 *
 * Usage:
 *   import { VisualNovel } from "./dialogue/vnEngine.js";
 *   import { Scenes, Characters, Backgrounds } from "./dialogue/dialogue.js";
 *   const result = await VisualNovel.play("intro_opening",
 *       { scenes: Scenes, characters: Characters, backgrounds: Backgrounds, flags: storyFlags });
 *
 * ---------------------------------------------------------------------------
 * SCENE NODE CHEAT SHEET (a scene is just an array of these objects)
 * ---------------------------------------------------------------------------
 *   { text: "..." }                          narration (no name plate)
 *   { speaker: "Ethan", text: "..." }        dialogue line
 *   { speaker: "Alice", expr: "smile", text } line + change that sprite's face
 *   { bg: "school_gate" }                    change background
 *   { show: "Ethan", expr: "neutral", pos: "left" }   put a sprite on screen
 *   { hide: "Ethan" }  /  { hide: "all" }    remove sprite(s)
 *   { set: { visited_ethan: true } }         set story flags
 *   { notify: "Cody unlocked a recipe: Gimbap" }      system message
 *   { choice: [ { text, goto?, then?, set?, if? } ], prompt?: "..." }
 *   { goto: "scene_id" }                     jump to another scene
 *   { then: [ ...nodes ] }                   run an inline block of nodes
 *   { call: (flags) => {...} }               hook into game code
 *   { end: "digital_world" }                 finish; play() resolves with this
 *
 *   Any node can have  if: "flag" | "!flag" | (flags) => boolean
 *   and is skipped when the condition is false.
 *
 *   When a scene finishes, every scene it passed through gets a flag
 *   seen_<sceneId>, so you can write  if: "seen_campfire_gimbap".
 * ---------------------------------------------------------------------------
 */

import { fade } from "../UI/ScreenFade.js";

const MAX_SILENT_STEPS = 1000; // guards against goto loops with no dialogue

export class VNRunner {
    constructor(scenes, flags = {}) {
        this.scenes = scenes;
        this.flags = flags;      // shared object, so flags persist between scenes
        this.stack = [];         // frames of { nodes, i }
        this.stage = { bg: null, cast: {} };
        this.pendingChoice = null;
        this.entered = new Set();   // every scene passed through, including via goto
    }

    start(sceneId) {
        this.stage = { bg: null, cast: {} };
        this.pendingChoice = null;
        this.jump(sceneId);
        return this.next();
    }

    jump(sceneId) {
        const nodes = this.scenes[sceneId];
        if (!nodes) throw new Error(`VN: no scene named "${sceneId}"`);
        this.entered.add(sceneId);
        this.stack = [{ nodes, i: 0 }];
    }

    check(condition) {
        if (condition === undefined) return true;
        if (typeof condition === "function") return !!condition(this.flags);
        if (condition.startsWith("!")) return !this.flags[condition.slice(1)];
        return !!this.flags[condition];
    }

    /** Advance until something the player has to see (line, choice, notify, end). */
    next() {
        if (this.pendingChoice) throw new Error("VN: waiting on a choice, call choose()");

        for (let guard = 0; guard < MAX_SILENT_STEPS; guard++) {
            const frame = this.stack[this.stack.length - 1];
            if (!frame) return { type: "end", result: null };
            if (frame.i >= frame.nodes.length) {
                this.stack.pop();
                continue;
            }
            const step = this.exec(frame.nodes[frame.i++]);
            if (step) return step;
        }
        throw new Error("VN: too many steps with no dialogue. Check for a goto loop.");
    }

    choose(index) {
        const option = this.pendingChoice?.[index];
        if (!option) throw new Error(`VN: no choice at index ${index}`);
        this.pendingChoice = null;

        if (option.set) Object.assign(this.flags, option.set);
        // goto replaces the stack, then "then" goes on top so its lines play first
        if (option.goto) this.jump(option.goto);
        if (option.then) this.stack.push({ nodes: option.then, i: 0 });
        return this.next();
    }

    exec(node) {
        if (!this.check(node.if)) return null;

        // Non-blocking stage/state changes
        if (node.set) Object.assign(this.flags, node.set);
        if (node.bg !== undefined) this.stage.bg = node.bg;
        if (node.show) this.showCharacter(node.show, node.expr, node.pos);
        if (node.hide) {
            if (node.hide === "all") this.stage.cast = {};
            else delete this.stage.cast[node.hide];
        }
        if (node.call) node.call(this.flags, this);

        // Blocking: the player sees these
        if (node.end !== undefined) {
            this.stack = [];
            return { type: "end", result: node.end };
        }
        if (node.choice) {
            const options = node.choice.filter(opt => this.check(opt.if));
            if (options.length === 0) return null; // nothing to pick, keep going
            this.pendingChoice = options;
            return { type: "choice", prompt: node.prompt ?? null, options: options.map(opt => opt.text) };
        }
        if (node.notify) return { type: "notify", text: node.notify };
        if (node.text !== undefined) {
            const text = typeof node.text === "function" ? node.text(this.flags) : node.text;
            if (node.speaker && node.expr && this.stage.cast[node.speaker]) {
                this.stage.cast[node.speaker].expr = node.expr;
            }
            return { type: "line", speaker: node.speaker ?? null, text };
        }

        // Flow control
        if (node.goto) {
            this.jump(node.goto);
            return null;
        }
        if (node.then) this.stack.push({ nodes: node.then, i: 0 });
        return null;
    }

    showCharacter(name, expr = "neutral", pos) {
        const taken = Object.values(this.stage.cast).map(c => c.pos);
        const slot = pos
            ?? this.stage.cast[name]?.pos
            ?? ["left", "right", "center"].find(p => !taken.includes(p))
            ?? "center";
        this.stage.cast[name] = { expr, pos: slot };
    }
}

/* ------------------------------------------------------------------------- */
/*  RENDERER                                                                 */
/*  Look comes from bw-ui.css. This only adds layout: where things sit.      */
/* ------------------------------------------------------------------------- */

const VN_LAYOUT = `
.vn-root { position: fixed; inset: 0; z-index: 200; overflow: hidden; user-select: none; cursor: pointer;
    background: var(--void); font-family: var(--font-read); color: var(--ink); }
.vn-bg { position: absolute; inset: 0; background-size: cover; background-position: center; }
.vn-bg-label { position: absolute; top: 16px; left: 24px; font: 400 13px/18px var(--font-read); color: var(--ink-muted); }
.vn-sprite { position: absolute; bottom: 190px; width: 120px; height: 240px; overflow: hidden; transform: translateX(-50%); image-rendering: pixelated; }
.vn-sprite img { position: absolute; top: 0; width: 360px; height: 240px; max-width: none; image-rendering: pixelated; }
.vn-sprite img.vn-portrait { width: 100%; height: 100%; object-fit: contain; object-position: bottom; }
.vn-sprite.vn-dim { filter: brightness(0.5); }
.vn-dialogue { position: absolute; left: var(--space-6); right: var(--space-6); bottom: var(--space-6);
    max-width: 960px; margin: 0 auto; }
.vn-dialogue.vn-narration { padding-top: 0; }
.vn-dialogue.vn-narration .bw-nameplate { display: none; }
.vn-choices { position: absolute; left: 50%; bottom: 220px; transform: translateX(-50%);
    width: min(520px, calc(100% - 48px)); }
.vn-prompt { margin: 0 0 var(--space-3); text-align: center; font: 700 22px/28px var(--font-display);
    text-shadow: 0 2px 8px rgba(0, 0, 0, 0.6); }
.vn-notify { position: absolute; top: var(--space-8); left: 0; right: 0; text-align: center; }
.vn-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
`;

const SPRITE_X = { left: "20%", center: "50%", right: "80%" };

// Pick black or white text for a name plate, based on how light the color is
function textOn(hex) {
    const n = parseInt(hex.replace("#", ""), 16);
    const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255];
    return (0.299 * r + 0.587 * g + 0.114 * b) > 110 ? "var(--on-element)" : "var(--on-shadow)";
}

export class VNRenderer {
    constructor({ characters = {}, backgrounds = {}, parent = document.body } = {}) {
        this.returnFocus = document.activeElement;
        this.characters = characters;
        this.backgrounds = backgrounds;
        this.typingTimer = null;
        this.fullText = "";
        this.isTyping = false;
        this.choosing = false;
        this.onAdvance = () => {};
        this.onChoose = () => {};
        this.reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

        if (!document.getElementById("vn-layout")) {
            const style = document.createElement("style");
            style.id = "vn-layout";
            style.textContent = VN_LAYOUT;
            document.head.appendChild(style);
        }

        this.root = document.createElement("div");
        this.root.className = "vn-root";
        this.root.setAttribute("role", "dialog");
        this.root.setAttribute("aria-modal", "true");
        this.root.setAttribute("aria-label", "Story scene");
        this.root.tabIndex = -1;
        this.root.innerHTML = `
            <div class="vn-bg"><div class="vn-bg-label"></div></div>
            <div class="vn-cast"></div>
            <div class="vn-notify"></div>
            <div class="vn-choices"></div>
            <div class="vn-sr-only" aria-live="polite" aria-atomic="true"></div>
            <div class="vn-dialogue bw-dialogue">
                <div class="bw-nameplate"><span></span></div>
                <div class="bw-box">
                    <p class="bw-dialogue__text"></p>
                    <span class="bw-advance" aria-hidden="true"></span>
                </div>
            </div>`;
        parent.appendChild(this.root);
        // Stop the page underneath from scrolling (and showing a scrollbar) during the scene
        this.oldOverflow = document.documentElement.style.overflow;
        document.documentElement.style.overflow = "hidden";

        this.el = {
            bg: this.root.querySelector(".vn-bg"),
            bgLabel: this.root.querySelector(".vn-bg-label"),
            cast: this.root.querySelector(".vn-cast"),
            notify: this.root.querySelector(".vn-notify"),
            choices: this.root.querySelector(".vn-choices"),
            dialogue: this.root.querySelector(".vn-dialogue"),
            name: this.root.querySelector(".bw-nameplate span"),
            text: this.root.querySelector(".bw-dialogue__text"),
            next: this.root.querySelector(".bw-advance"),
            announcer: this.root.querySelector("[aria-live]")
        };
        this.root.focus();

        this.handleClick = (e) => {
            if (this.choosing || e.target.closest(".bw-choice")) return;
            this.onAdvance();
        };
        this.handleKey = (e) => {
            if (e.key === "Escape") {
                e.preventDefault();
                if (!this.choosing) {
                    if (this.isTyping) this.finishTyping();
                    else this.onAdvance();
                }
                return;
            }
            if (this.choosing) {
                const buttons = [...this.el.choices.querySelectorAll(".bw-choice")];
                const n = parseInt(e.key, 10);
                if (n >= 1 && n <= buttons.length) {
                    e.preventDefault();
                    this.onChoose(n - 1);
                } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                    // Arrow keys move the cursor; Enter/Space then presses the focused choice
                    e.preventDefault();
                    const i = buttons.indexOf(document.activeElement);
                    const step = e.key === "ArrowDown" ? 1 : -1;
                    buttons[(i + step + buttons.length) % buttons.length]?.focus();
                }
                return;
            }
            if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                this.onAdvance();
            }
        };
        this.root.addEventListener("click", this.handleClick);
        window.addEventListener("keydown", this.handleKey);
    }

    colorFor(name) {
        return this.characters[name]?.color ?? "#4ea8de";
    }

    renderStage(stage, speaker) {
        const bg = this.backgrounds[stage.bg];
        this.el.bg.style.backgroundColor = bg?.color ?? "";
        this.el.bg.style.backgroundImage = bg?.image ? `url("${bg.image}")` : "none";
        this.el.bgLabel.textContent = bg?.image ? "" : (bg?.label ?? stage.bg ?? "");

        this.el.cast.innerHTML = "";
        for (const [name, { expr, pos }] of Object.entries(stage.cast)) {
            const sprite = document.createElement("div");
            sprite.className = "vn-sprite";
            sprite.style.left = SPRITE_X[pos] ?? SPRITE_X.center;
            sprite.style.setProperty("--speaker", this.colorFor(name));
            // Dim whoever isn't talking (narration keeps everyone lit)
            if (speaker && speaker !== name) sprite.classList.add("vn-dim");

            const customSprite = this.characters[name]?.sprites?.[expr];
            const codename = this.characters[name]?.codename ?? name;
            const src = customSprite ?? getSpriteSheetUrl(codename);
            if (!src) continue;
            const image = document.createElement("img");
            image.src = src;
            image.alt = "";
            if (customSprite) image.classList.add("vn-portrait");
            else {
                const facing = pos === "left" ? "right" : pos === "right" ? "left" : "front";
                image.style.left = `${-riderFacingFrame(facing) * 120}px`;
            }
            image.onerror = () => image.remove();
            sprite.appendChild(image);
            this.el.cast.appendChild(sprite);
        }
    }

    showText({ type, speaker, text }) {
        this.clearChoices();
        if (type === "notify") {
            this.el.notify.innerHTML = `<div class="bw-notify"><span></span></div>`;
            this.el.notify.querySelector("span").textContent = text;
            this.el.announcer.textContent = `Notification: ${text}`;
            this.fullText = this.el.text.textContent;
            this.el.next.style.visibility = "visible";
            return;
        }
        this.el.notify.innerHTML = "";

        const color = this.colorFor(speaker);
        this.el.dialogue.classList.toggle("vn-narration", !speaker);
        this.el.dialogue.style.setProperty("--speaker", color);
        this.el.dialogue.querySelector(".bw-nameplate").style.color = textOn(color);
        this.el.name.textContent = speaker ?? "";
        this.el.announcer.textContent = speaker ? `${speaker}: ${text}` : text;
        this.el.text.classList.toggle("bw-dialogue__text--narration", !speaker);
        this.typeOut(text);
    }

    typeOut(text) {
        clearTimeout(this.typingTimer);
        this.fullText = text;
        this.el.next.style.visibility = "hidden";

        if (this.reducedMotion) return this.finishTyping();

        this.isTyping = true;
        let i = 0;
        const tick = () => {
            i++;
            this.el.text.textContent = text.slice(0, i);
            if (i >= text.length) return this.finishTyping();
            // Small pause after punctuation so lines breathe
            const ch = text[i - 1];
            const delay = ".!?…".includes(ch) ? 180 : ch === "," ? 90 : 22;
            this.typingTimer = setTimeout(tick, delay);
        };
        tick();
    }

    finishTyping() {
        clearTimeout(this.typingTimer);
        this.isTyping = false;
        this.el.text.textContent = this.fullText;
        this.el.next.style.visibility = "visible";
    }

    showChoices(prompt, options) {
        this.choosing = true;
        this.el.next.style.visibility = "hidden";
        this.el.notify.innerHTML = "";
        this.el.choices.innerHTML = "";
        if (prompt) {
            const p = document.createElement("p");
            p.className = "vn-prompt";
            p.textContent = prompt;
            this.el.choices.appendChild(p);
        }
        this.el.announcer.textContent = `${prompt ? `${prompt}. ` : "Choose an option. "}${options.map((label, i) => `${i + 1}: ${label}`).join(". ")}`;
        const list = document.createElement("ul");
        list.className = "bw-choices";
        options.forEach((label, i) => {
            const li = document.createElement("li");
            const btn = document.createElement("button");
            btn.className = "bw-choice";
            btn.innerHTML = `<span class="bw-choice__key">${i + 1}</span><span></span>`;
            btn.lastChild.textContent = label;
            btn.addEventListener("click", () => this.onChoose(i));
            li.appendChild(btn);
            list.appendChild(li);
        });
        this.el.choices.appendChild(list);
        list.querySelector("button")?.focus();
    }

    clearChoices() {
        this.choosing = false;
        this.el.choices.innerHTML = "";
    }

    destroy() {
        clearTimeout(this.typingTimer);
        window.removeEventListener("keydown", this.handleKey);
        this.root.remove();
        document.documentElement.style.overflow = this.oldOverflow;
        const focusTarget = this.returnFocus?.isConnected && this.returnFocus !== document.body
            ? this.returnFocus
            : document.getElementById("mapCanvas");
        focusTarget?.focus?.();
    }
}

/* ------------------------------------------------------------------------- */
/*  GLUE                                                                     */
/* ------------------------------------------------------------------------- */

export const VisualNovel = {
    /**
     * Plays a scene and resolves with the value of the { end } node it reaches.
     * Pass the same `flags` object every time so choices are remembered.
     */
    play(sceneId, { scenes, characters, backgrounds, flags = {}, parent } = {}) {
        return new Promise((resolve, reject) => {
            const runner = new VNRunner(scenes, flags);
            const view = new VNRenderer({ characters, backgrounds, parent });

            const handle = (step) => {
                if (step.type === "end") {
                    // Mark every scene the player went through as seen (flag: seen_<id>)
                    runner.entered.forEach(id => { flags[`seen_${id}`] = true; });
                    // Fade to dark before removing the scene, so the next screen is never seen half-ready
                    view.onAdvance = view.onChoose = () => {};
                    fade.cover().then(() => {
                        view.destroy();
                        return fade.reveal();
                    }).then(() => {
                        resolve(step.result);
                    });
                    return;
                }
                if (step.type === "choice") {
                    // Keep the previous line visible behind the choices
                    view.renderStage(runner.stage, null);
                    view.showChoices(step.prompt, step.options);
                    return;
                }
                view.renderStage(runner.stage, step.type === "line" ? step.speaker : null);
                view.showText(step);
            };

            const safely = (fn) => {
                try { handle(fn()); } catch (err) { view.destroy(); reject(err); }
            };

            view.onAdvance = () => {
                if (view.isTyping) view.finishTyping();
                else safely(() => runner.next());
            };
            view.onChoose = (i) => safely(() => runner.choose(i));

            safely(() => runner.start(sceneId));
            fade.reveal();
        });
    },
};
