/**
 * ---------------------------------------------------------------------------
 * TITLE SCREEN
 * ---------------------------------------------------------------------------
 * A big title over a plain background, with a short menu.
 * Uses the colors and fonts from bw-ui.css.
 *
 *   const choice = await showTitleScreen({ hasSave: true });
 *   // choice is "continue" or "new"
 *
 * Controls: Up/Down or W/S to choose, Enter/Space/E to select. The mouse works too.
 * "Continue" only shows when there's a save. Starting a new game over an
 * existing save asks for confirmation first.
 * ---------------------------------------------------------------------------
 */

import { fade } from "./ScreenFade.js";

const TITLE_LAYOUT = `
.title-root { position: fixed; inset: 0; z-index: 300; overflow: hidden; color: var(--ink);
    background-color: var(--void);
    background-size: cover; background-position: center;
    font-family: var(--font-read); display: flex; flex-direction: column; align-items: center;
    justify-content: center; gap: 52px; padding: 24px 16px; box-sizing: border-box; }

.title-block { position: relative; text-align: center; margin-top: -6vh; }
.title-name { margin: 0; font: 700 clamp(46px, 9vw, 112px)/1 var(--font-display); letter-spacing: 0.02em;
    color: var(--ink); text-shadow: 0 0 28px rgba(78, 168, 222, 0.55), 0 4px 18px rgba(0, 0, 0, 0.6); }
.title-sub { display: flex; align-items: center; justify-content: center; gap: 14px; margin-top: 14px;
    font: 400 clamp(14px, 1.9vw, 19px)/1 var(--font-read); letter-spacing: 0.28em; color: var(--ink-muted); }
.title-sub::before, .title-sub::after { content: ""; width: clamp(24px, 7vw, 80px); height: 1px; background: var(--ink-muted); opacity: 0.6; }
.title-sub span { padding-left: 0.28em; } /* balances the letter-spacing on the last letter */

.title-menu { position: relative; display: flex; flex-direction: column; align-items: center; gap: 6px;
    margin: 0; padding: 0; list-style: none; min-height: 130px; }
.title-item { position: relative; display: block; min-width: 220px; padding: 8px 24px; border: 0; background: none;
    font: 400 clamp(20px, 2.4vw, 24px)/1.2 var(--font-read); color: var(--ink-muted); cursor: pointer;
    border-radius: var(--radius-md); }
.title-item::before { content: ""; position: absolute; left: 2px; top: 50%; margin-top: -6px;
    border-top: 6px solid transparent; border-bottom: 6px solid transparent; border-left: 9px solid var(--signal);
    opacity: 0; }
.title-item.is-selected { color: var(--ink); }
.title-item.is-selected::before { opacity: 1; }
.title-item:focus-visible { outline: none; } /* the arrow already marks the selected item */
.title-confirm { margin: 0 0 6px; max-width: 34ch; text-align: center; font: 400 17px/24px var(--font-read);
    color: var(--ink-muted); }

.title-hint { position: absolute; left: 24px; bottom: 20px; font: 400 13px/18px var(--font-read); color: var(--ink-muted); }
.title-version { position: absolute; right: 24px; bottom: 20px; font: 400 13px/18px var(--font-read); color: var(--ink-muted); }
@media (max-width: 560px) { .title-hint { display: none; } }
`;

const SELECT_KEYS = new Set(["enter", " ", "e"]);
const UP_KEYS = new Set(["arrowup", "w"]);
const DOWN_KEYS = new Set(["arrowdown", "s"]);

/* The screen */
export function showTitleScreen({ hasSave = false, version = "v0.1", artwork = null } = {}) {
    return new Promise((resolve) => {
        const previousFocus = document.activeElement;
        if (!document.getElementById("title-layout")) {
            const style = document.createElement("style");
            style.id = "title-layout";
            style.textContent = TITLE_LAYOUT;
            document.head.appendChild(style);
        }

        const root = document.createElement("div");
        root.className = "title-root";
        root.innerHTML = `
            <div class="title-block">
                <h1 class="title-name">Between Worlds</h1>
                <div class="title-sub"><span>DIGITAL PARADISE</span></div>
            </div>
            <div class="title-menu" role="menu"></div>
            <div class="title-hint">↑ ↓ to choose · Enter to select</div>
            <div class="title-version"></div>`;
        root.querySelector(".title-version").textContent = version;
        document.body.appendChild(root);
        // Stop the page underneath from scrolling (and showing a scrollbar) while this is up
        const oldOverflow = document.documentElement.style.overflow;
        document.documentElement.style.overflow = "hidden";

        // Real artwork replaces the plain background
        if (artwork) {
            root.style.backgroundImage = `linear-gradient(rgba(7, 11, 20, 0.35), rgba(7, 11, 20, 0.55)), url("${artwork}")`;
        }

        const menu = root.querySelector(".title-menu");
        let items = [];
        let selected = 0;

        // Each menu is a list of { label, action }; an optional message goes above it
        function showMenu(options, message = null, startAt = 0) {
            menu.innerHTML = "";
            if (message) {
                const p = document.createElement("p");
                p.className = "title-confirm";
                p.textContent = message;
                menu.appendChild(p);
            }
            items = options.map((option, i) => {
                const button = document.createElement("button");
                button.className = "title-item";
                button.setAttribute("role", "menuitem");
                button.textContent = option.label;
                button.addEventListener("mouseenter", () => select(i));
                button.addEventListener("click", () => option.action());
                menu.appendChild(button);
                return button;
            });
            select(startAt);
        }

        function select(i) {
            selected = (i + items.length) % items.length;
            items.forEach((item, n) => item.classList.toggle("is-selected", n === selected));
            items[selected].focus({ preventScroll: true });
        }

        // Fade to dark first, so whatever comes next is never seen half-ready
        async function finish(choice) {
            window.removeEventListener("keydown", onKey, true);
            await fade.cover();
            root.remove();
            document.documentElement.style.overflow = oldOverflow;
            const focusTarget = previousFocus?.isConnected && previousFocus !== document.body
                ? previousFocus
                : document.getElementById("mapCanvas");
            focusTarget?.focus?.();
            resolve(choice);
        }

        function mainMenu(startAt = 0) {
            const options = [];
            if (hasSave) options.push({ label: "Continue", action: () => finish("continue") });
            options.push({ label: "New Game", action: () => (hasSave ? confirmNewGame() : finish("new")) });
            showMenu(options, null, startAt);
        }

        function confirmNewGame() {
            showMenu([
                { label: "Back", action: () => mainMenu(1) },
                { label: "Start New Game", action: () => finish("new") },
            ], "Start a new game? Your story progress will be erased.");
        }

        // Capture phase, so game controls underneath never see these keys
        function onKey(event) {
            const key = event.key.toLowerCase();
            if (UP_KEYS.has(key)) select(selected - 1);
            else if (DOWN_KEYS.has(key)) select(selected + 1);
            else if (SELECT_KEYS.has(key)) { if (!event.repeat) items[selected].click(); }
            else if (key === "escape" && menu.querySelector(".title-confirm")) mainMenu(1);
            else return;
            event.preventDefault();
            event.stopPropagation();
        }
        window.addEventListener("keydown", onKey, true);

        mainMenu();
        fade.reveal(500);
    });
}
