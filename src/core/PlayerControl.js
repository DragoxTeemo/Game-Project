import { faceAlongMove } from "../data/UnitFacing.js";
import { tileCost, unitMovePoints } from "../combat/Pathfinding.js";

const DIRECTIONS = Object.freeze({
    arrowup: { x: 0, y: -1 }, w: { x: 0, y: -1 },
    arrowdown: { x: 0, y: 1 }, s: { x: 0, y: 1 },
    arrowleft: { x: -1, y: 0 }, a: { x: -1, y: 0 },
    arrowright: { x: 1, y: 0 }, d: { x: 1, y: 0 },
});

/** Keyboard movement controller for the micro-map exploration view. */
export class PlayerControl {
    constructor(director, { startPosition = { x: 0, y: 0 }, step = 8, tileMode = false, onInteract = null } = {}) {
        this.director = director;
        this.player = director?.party?.[0] ?? null;
        this.position = { ...startPosition };
        this.bounds = null;
        this.canMove = () => true;
        this.onMove = null;
        this.onInteract = onInteract;
        this.step = Math.max(1, Number(step) || 8);
        this.tileMode = tileMode;
        this.movesRemaining = unitMovePoints(this.player);
        this.getMoveCost = tile => tileCost(tile, this.player);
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
        if (event.target?.closest?.("input, textarea, select, [contenteditable='true']")) return;
        const key = String(event.key ?? "").toLowerCase();
        if ((key === " " || key === "enter") && event.target?.closest?.("button, a")) return;
        const direction = DIRECTIONS[key];
        if (!direction) {
            if (key === "e") this.onInteract?.(this.player, this.position);
            else if ((key === " " || key === "end") && this.tileMode) {
                event.preventDefault?.();
                this.endTurn();
            }
            return;
        }
        event.preventDefault?.();
        const next = {
            x: Math.max(0, Math.min(this.bounds?.width ?? Infinity, this.position.x + direction.x * (this.tileMode ? 1 : this.step))),
            y: Math.max(0, Math.min(this.bounds?.height ?? Infinity, this.position.y + direction.y * (this.tileMode ? 1 : this.step))),
        };
        if (!this.canMove(next)) return;
        const cost = this.tileMode ? this.getMoveCost(next) : 0;
        if (this.tileMode && (!Number.isFinite(cost) || cost > this.movesRemaining)) return;
        faceAlongMove(this.player, this.position, next);
        this.position = next;
        if (this.player) {
            this.player.position = { ...next };
            if (this.tileMode) { this.player.x = next.x; this.player.y = next.y; }
        }
        if (this.tileMode) this.movesRemaining -= cost;
        this.onMove?.(this.position, this.player);
        if (this.tileMode && this.movesRemaining <= 0) this.endTurn();
    }

    endTurn() {
        const party = this.director?.party ?? [];
        if (!this.tileMode || party.length < 2 || this.director.gameState !== "MAP_EXPLORATION") return false;
        const index = party.indexOf(this.player);
        this.player = party[(index + 1 + party.length) % party.length];
        this.position = { ...(this.player.position ?? { x: this.player.x, y: this.player.y }) };
        this.movesRemaining = unitMovePoints(this.player);
        this.onMove?.(this.position, this.player);
        return true;
    }
}
