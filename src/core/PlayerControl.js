import { faceAlongMove } from "../data/UnitFacing.js";

const DIRECTIONS = Object.freeze({
    arrowup: { x: 0, y: -1 }, w: { x: 0, y: -1 },
    arrowdown: { x: 0, y: 1 }, s: { x: 0, y: 1 },
    arrowleft: { x: -1, y: 0 }, a: { x: -1, y: 0 },
    arrowright: { x: 1, y: 0 }, d: { x: 1, y: 0 },
});

/** Keyboard movement controller for the micro-map exploration view. */
export class PlayerControl {
    constructor(director, { startPosition = { x: 0, y: 0 }, step = 8, onInteract = null } = {}) {
        this.director = director;
        this.player = director?.party?.[0] ?? null;
        this.position = { ...startPosition };
        this.bounds = null;
        this.canMove = () => true;
        this.onMove = null;
        this.onInteract = onInteract;
        this.step = Math.max(1, Number(step) || 8);
        this.movementInput = { clear() {} };
        this._attached = false;
        this._onKeyDown = event => this.handleKeyDown(event);
    }

    attach() {
        if (this._attached || typeof window === "undefined") return;
        window.addEventListener("keydown", this._onKeyDown);
        this._attached = true;
    }

    detach() {
        if (!this._attached || typeof window === "undefined") return;
        window.removeEventListener("keydown", this._onKeyDown);
        this._attached = false;
    }

    handleKeyDown(event) {
        if (!event || event.repeat) return;
        const key = String(event.key ?? "").toLowerCase();
        const direction = DIRECTIONS[key];
        if (!direction) {
            if (key === "e") this.onInteract?.(this.player, this.position);
            return;
        }
        const next = {
            x: Math.max(0, Math.min(this.bounds?.width ?? Infinity, this.position.x + direction.x * this.step)),
            y: Math.max(0, Math.min(this.bounds?.height ?? Infinity, this.position.y + direction.y * this.step)),
        };
        if (!this.canMove(next)) return;
        faceAlongMove(this.player, this.position, next);
        this.position = next;
        if (this.player) this.player.position = { ...next };
        this.onMove?.(this.position, this.player);
    }
}
