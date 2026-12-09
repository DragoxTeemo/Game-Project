import { CHARACTER_WEAPONS, createFirearm } from "./weapons.js";
import { isAlive } from "../data/UnitState.js";

const css = `
.combat-hud { position:fixed; z-index:150; left:1rem; right:1rem; bottom:1rem; padding:1rem;
    color:#f8fafc; background:rgba(9,16,30,.97); border:1px solid #64748b; border-radius:.75rem;
    box-shadow:0 8px 30px #0009; font:14px/1.4 system-ui,sans-serif; }
.combat-hud__actions { display:flex; flex-wrap:wrap; gap:.5rem; margin-top:.75rem; }
.combat-hud button { padding:.55rem .8rem; color:#fff; background:#2563eb; border:0; border-radius:.4rem; cursor:pointer; }
.combat-hud button:disabled { opacity:.55; cursor:wait; }
`;

/** Mounts the lightweight combat controls used from micro-map E interaction. */
export function mountCombatHUD(director, { actor = null, onReturn = null } = {}) {
    if (typeof document === "undefined" || !director) return null;
    document.querySelector(".combat-hud")?.remove();
    let style = document.getElementById("combatHudStyles");
    if (!style) {
        style = document.createElement("style");
        style.id = "combatHudStyles";
        style.textContent = css;
        document.head.appendChild(style);
    }

    const panel = document.createElement("section");
    panel.className = "combat-hud";
    panel.setAttribute("aria-label", "Combat actions");
    panel.innerHTML = `<strong>Combat</strong><div class="combat-hud__status" aria-live="polite"></div><div class="combat-hud__actions">
        <button type="button" data-combat="physical">Physical attack</button>
        <button type="button" data-combat="firearm">Firearm</button>
        <button type="button" data-combat="reload">Reload firearm</button>
        <button type="button" data-combat="spell">Lightning spell (5 MP)</button>
    </div>`;
    document.body.appendChild(panel);

    const status = panel.querySelector(".combat-hud__status");
    const buttons = [...panel.querySelectorAll("button")];
    const hero = isAlive(actor) ? actor : director.party.find(isAlive);
    const foe = () => director.activeEnemies.find(isAlive);
    const physical = hero?.weapon ?? { ...CHARACTER_WEAPONS.STRIKE, range: 99 };
    const firearm = createFirearm("PISTOL");
    firearm.range = 99;
    const spell = { name: "Spark", type: "Magic", element: "Lightning", basePower: 25, scope: "SINGLE", range: 99, magicCost: 5 };
    let busy = false;
    let disposed = false;

    const refresh = (message = "") => {
        if (disposed) return;
        if (director.gameState === "MAP_EXPLORATION") {
            disposed = true;
            panel.remove();
            onReturn?.();
            return;
        }
        const next = director.turnQueue.find(isAlive);
        const targets = director.activeEnemies.filter(isAlive);
        const targetStatus = targets.map(enemy => `${enemy.title}: ${enemy.hp}/${enemy.maxHp}`).join("; ") || "No living enemies";
        status.textContent = `${message ? `${message} ` : ""}${director.gameState} | HP ${hero?.hp ?? 0}/${hero?.maxHp ?? 0} | ${targetStatus} | Mana ${director.heroMana.current} | Next: ${next?.codename ?? next?.title ?? "round rollover"}`;
        buttons.forEach(button => { button.disabled = busy || director.gameState !== "COMBAT"; });
    };

    const onClick = async event => {
        const kind = event.currentTarget.dataset.combat;
        const target = foe();
        if (busy || director.gameState !== "COMBAT" || !isAlive(hero) || !target) return;
        const item = kind === "physical" ? physical : kind === "spell" ? spell : firearm;
        if (kind === "spell" && !director.heroMana.canAfford(item.magicCost)) {
            refresh("Not enough shared mana.");
            return;
        }
        busy = true;
        refresh("Resolving turn.");
        director.inputManager.queueAction({
            item,
            target,
            mode: kind === "reload" ? "reload" : "fire",
            rounds: 1,
            aimDirection: { x: 1, y: 0 },
            minigameResult: { multiplier: 1, text: "Hit!" }
        });
        try {
            while (director.gameState === "COMBAT" && director.inputManager.pendingAction) {
                await director.processNextTurn();
            }
            while (director.gameState === "COMBAT" && director.turnQueue.some(isAlive)) {
                const next = director.turnQueue.find(isAlive);
                if (!next || next.faction === "hero") break;
                await director.processNextTurn();
            }
            refresh(`${item.name} resolved.`);
            if (director.gameState === "FINISHER") setTimeout(() => refresh(), 2100);
            if (director.gameState === "CUTSCENE") setTimeout(() => refresh(), 3100);
        } catch (error) {
            refresh(`Combat error: ${error.message}`);
        } finally {
            busy = false;
            refresh();
        }
    };

    buttons.forEach(button => button.addEventListener("click", onClick));
    refresh("Room entered.");
    return {
        element: panel,
        dispose() {
            disposed = true;
            buttons.forEach(button => button.removeEventListener("click", onClick));
            panel.remove();
        }
    };
}
