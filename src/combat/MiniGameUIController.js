import { MiniGameSystem } from "./minigame.js";

function toFiniteNumber(value, fallback) {
    if (typeof value === "boolean" || value === null || value === undefined) {
        return fallback;
    }
    if (typeof value === "string" && value.trim() === "") {
        return fallback;
    }
    const num = Number(value);
    return Number.isFinite(num) ? num : fallback;
}

function clamp01to100(value, fallback = 0) {
    const num = toFiniteNumber(value, fallback);
    return Math.min(100, Math.max(0, num));
}

function normalizeSpan(startVal, endVal, defaultStart, defaultEnd) {
    const a = clamp01to100(startVal, defaultStart);
    const b = clamp01to100(endVal, defaultEnd);
    return a <= b ? [a, b] : [b, a];
}

function stepPingPong(current, direction, stepSize) {
    const rawNext = current + direction * stepSize;
    if (rawNext >= 100) {
        return { pos: 100, direction: -1 };
    }
    if (rawNext <= 0) {
        return { pos: 0, direction: 1 };
    }
    return { pos: rawNext, direction };
}

export class MiniGameUIController {
    /**
     * Spawns an interactive DOM slider minigame and returns a Promise
     * resolving to the final result object once the player clicks stop.
     */
    static promptSlider(containerElement) {
        const returnFocus = typeof document !== "undefined" ? document.activeElement : null;
        return new Promise((resolve) => {
            if (!containerElement || typeof containerElement.querySelector !== "function") {
                resolve(MiniGameSystem.resolveSliderStop(50, 60, 80, 66, 74));
                return;
            }

            containerElement.innerHTML = `
                <div class="minigame-slider-track" style="position:relative; width:300px; height:20px; background:#333;">
                    <div class="minigame-sweet-spot" style="position:absolute; top:0; height:100%; left:60%; width:20%; background:rgba(76, 175, 80, 0.5);"></div>
                    <div class="minigame-handle" style="position:absolute; top:0; height:100%; width:6px; left:0%; background:#fff;"></div>
                </div>
                <button type="button" class="minigame-stop-btn">STOP</button>
            `;

            let position = 0;
            let direction = 1;
            let active = true;
            let interval = null;

            const finish = () => {
                if (!active) return;
                active = false;
                if (interval !== null) {
                    clearInterval(interval);
                    interval = null;
                }
                const result = MiniGameSystem.resolveSliderStop(position, 60, 80, 66, 74);
                containerElement.innerHTML = "";
                resolve(result);
                if (returnFocus?.isConnected && !returnFocus.disabled) returnFocus.focus();
            };

            interval = setInterval(() => {
                if (!active) return;
                const next = stepPingPong(position, direction, 2);
                position = next.pos;
                direction = next.direction;

                const handleEl = containerElement.querySelector(".minigame-handle");
                if (handleEl && handleEl.style) {
                    handleEl.style.left = `${position}%`;
                } else {
                    finish();
                }
            }, 20);

            const stopBtn = containerElement.querySelector(".minigame-stop-btn");
            if (stopBtn) {
                stopBtn.onclick = finish;
                stopBtn.focus();
            } else {
                finish();
            }
        });
    }

    static promptTimingBar(containerElement, weaponZones = {}) {
        const returnFocus = typeof document !== "undefined" ? document.activeElement : null;
        return new Promise((resolve) => {
            const safeZones = weaponZones && typeof weaponZones === "object" ? weaponZones : {};
            const [tStart, tEnd] = normalizeSpan(safeZones.tStart, safeZones.tEnd, 25, 75);
            const [pStart, pEnd] = normalizeSpan(safeZones.pStart, safeZones.pEnd, 45, 55);

            if (!containerElement || typeof containerElement.querySelector !== "function") {
                resolve(MiniGameSystem.resolveTimingBar(50, tStart, tEnd, pStart, pEnd));
                return;
            }

            const targetWidth = Math.max(0, tEnd - tStart);
            const perfectWidth = Math.max(0, pEnd - pStart);

            containerElement.innerHTML = `
                <div class="minigame-timing-track" style="position:relative; width:300px; height:20px; background:#333;">
                    <div class="timing-target-zone" style="position:absolute; top:0; height:100%; left:${tStart}%; width:${targetWidth}%; background:rgba(255, 193, 7, 0.45);"></div>
                    <div class="timing-perfect-zone" style="position:absolute; top:0; height:100%; left:${pStart}%; width:${perfectWidth}%; background:rgba(0, 230, 118, 0.65);"></div>
                    <div class="timing-cursor" style="position:absolute; top:0; left:0%; width:4px; height:100%; background:white;"></div>
                </div>
                <button type="button" class="timing-hit-btn">ATTACK!</button>
            `;

            let pos = 0;
            let direction = 1;
            let active = true;
            let interval = null;

            const finish = () => {
                if (!active) return;
                active = false;
                if (interval !== null) {
                    clearInterval(interval);
                    interval = null;
                }
                const result = MiniGameSystem.resolveTimingBar(pos, tStart, tEnd, pStart, pEnd);
                containerElement.innerHTML = "";
                resolve(result);
                if (returnFocus?.isConnected && !returnFocus.disabled) returnFocus.focus();
            };

            interval = setInterval(() => {
                if (!active) return;
                const next = stepPingPong(pos, direction, 1.5);
                pos = next.pos;
                direction = next.direction;

                const cursorEl = containerElement.querySelector(".timing-cursor");
                if (cursorEl && cursorEl.style) {
                    cursorEl.style.left = `${pos}%`;
                } else {
                    finish();
                }
            }, 15);

            const hitBtn = containerElement.querySelector(".timing-hit-btn");
            if (hitBtn) {
                hitBtn.onclick = finish;
                hitBtn.focus();
            } else {
                finish();
            }
        });
    }

    static promptSpamClick(containerElement, targetClickNeeded = 15) {
        const returnFocus = typeof document !== "undefined" ? document.activeElement : null;
        return new Promise((resolve) => {
            const parsedTarget = toFiniteNumber(targetClickNeeded, 15);
            const validTargetClicks = parsedTarget > 0 ? parsedTarget : 15;
            const durationSeconds = 3.0;

            if (!containerElement || typeof containerElement.querySelector !== "function") {
                resolve(MiniGameSystem.runSpamClick(0, validTargetClicks));
                return;
            }

            containerElement.innerHTML = `
                <div class="spam-container">
                    <h3 class="spam-timer">Time Left: ${durationSeconds.toFixed(1)}s</h3>
                    <button type="button" class="spam-punch-btn">PUNCH!</button>
                </div>
            `;

            let clickCount = 0;
            let active = true;
            const startTime = Date.now();
            const endTime = startTime + durationSeconds * 1000;

            const punchBtn = containerElement.querySelector(".spam-punch-btn");
            if (punchBtn) {
                punchBtn.onclick = () => {
                    if (active) {
                        clickCount++;
                    }
                };
                punchBtn.focus();
            }

            const timerInterval = setInterval(() => {
                const now = Date.now();
                const remainingSec = Math.max(0, (endTime - now) / 1000);

                const timerEl = containerElement.querySelector(".spam-timer");
                if (timerEl) {
                    timerEl.textContent = `Time Left: ${remainingSec.toFixed(1)}s`;
                }

                if (now >= endTime) {
                    active = false;
                    clearInterval(timerInterval);

                    const result = MiniGameSystem.runSpamClick(clickCount, validTargetClicks);
                    containerElement.innerHTML = "";
                    resolve(result);
                    if (returnFocus?.isConnected && !returnFocus.disabled) returnFocus.focus();
                }
            }, 100);
        });
    }
}
