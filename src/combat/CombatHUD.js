import { CHARACTER_WEAPONS } from "./weapons.js";
import { buildLoadout } from "./Loadout.js";
import { getReachableTiles, unitMovePoints } from "./Pathfinding.js";
import { chebyshev } from "./tactics.js";
import { isAlive } from "../data/UnitState.js";
import { drawUnitSprite, preloadSpriteSheets } from "../UI/SpriteSheets.js";

const css = `
.combat-hud { position:fixed; z-index:150; left:1rem; right:1rem; bottom:1rem; padding:1rem;
    color:#f8fafc; background:rgba(9,16,30,.97); border:1px solid #64748b; border-radius:.75rem;
    box-shadow:0 8px 30px #0009; font:14px/1.4 system-ui,sans-serif; }
.combat-hud__actions { display:flex; flex-wrap:wrap; gap:.5rem; margin-top:.75rem; }
.combat-hud__sprites { display:block; width:100%; height:auto; max-height:180px; object-fit:contain; object-position:left center; image-rendering:pixelated; }
.combat-hud__minigame { margin-top:.5rem; }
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
    panel.innerHTML = `<strong>Combat</strong><canvas class="combat-hud__sprites" width="1560" height="260" aria-hidden="true"></canvas><div class="combat-hud__status" aria-live="polite"></div><div class="combat-hud__minigame" id="minigame-overlay-container" role="region" aria-label="Attack minigame"></div><div class="combat-hud__actions">
        <button type="button" data-combat="move">Move toward Virus</button>
        <button type="button" data-combat="physical">Physical attack</button>
        <button type="button" data-combat="firearm">Firearm</button>
        <button type="button" data-combat="reload">Reload firearm</button>
        <button type="button" data-combat="spell">Lightning spell (5 MP)</button>
    </div>`;
    document.body.appendChild(panel);

    const status = panel.querySelector(".combat-hud__status");
    const spriteCanvas = panel.querySelector(".combat-hud__sprites");
    const spriteContext = spriteCanvas.getContext("2d");
    const buttons = [...panel.querySelectorAll("button")];
    const foe = () => director.activeEnemies.find(isAlive);
    const loadouts = buildLoadout();
    const formWeapons = {
        ECHO: { BASE: CHARACTER_WEAPONS.ECHO_HAMMER, BLADE: CHARACTER_WEAPONS.ECHO_BLADE, RANGE: "Echo Range", FLOW: CHARACTER_WEAPONS.ECHO_FLOW, SPEED: CHARACTER_WEAPONS.ECHO_SPEED },
        ACE: { DEFAULT: CHARACTER_WEAPONS.ACE },
        ROSE: { DEFAULT: CHARACTER_WEAPONS.ROSE },
        STRIKE: { DEFAULT: CHARACTER_WEAPONS.STRIKE },
        STAR: { PRINCESS: CHARACTER_WEAPONS.STAR_ROYAL_SCEPTER, DRAGON: CHARACTER_WEAPONS.STAR_DRAGON_CLAW, PHOENIX: CHARACTER_WEAPONS.STAR_ROYAL_SCEPTER, UNICORN: CHARACTER_WEAPONS.STAR_UNI_LANCE, PIXIE: "Pixie Blaster", PEACOCK: CHARACTER_WEAPONS.STAR_FEATHER_SWORD }
    };
    const physicalButton = panel.querySelector('[data-combat="physical"]');
    const firearmButton = panel.querySelector('[data-combat="firearm"]');
    const reloadButton = panel.querySelector('[data-combat="reload"]');
    const spellButton = panel.querySelector('[data-combat="spell"]');
    let busy = false;
    let disposed = false;

    const getActingHero = () => director.pendingActor?.faction === "hero" && isAlive(director.pendingActor)
        ? director.pendingActor
        : director.turnQueue.find(unit => unit.faction === "hero" && isAlive(unit))
            ?? (isAlive(actor) ? actor : director.party.find(isAlive));
    const getKit = hero => {
        const riderKey = String(hero?.id ?? "").toUpperCase();
        const riderLoadout = loadouts[riderKey] ?? { weapons: [], spells: [] };
        const selectedWeapon = formWeapons[riderKey]?.[hero?.activeFormKey] ?? formWeapons[riderKey]?.DEFAULT;
        const physical = hero?.weapon ?? (typeof selectedWeapon === "string"
            ? riderLoadout.weapons.find(item => item?.name === selectedWeapon)
            : selectedWeapon) ?? { name: "Physical Strike", type: "MELEE", basePower: 20, range: 1, scope: "SINGLE" };
        return {
            physical,
            firearm: riderLoadout.weapons.find(item => item?.type === "FIREARM") ?? null,
            spell: riderLoadout.spells.find(item => item.element === hero?.elements) ?? riderLoadout.spells[0] ?? null
        };
    };

    const renderSprites = () => {
        if (!spriteContext) return;
        spriteContext.clearRect(0, 0, spriteCanvas.width, spriteCanvas.height);
        const hero = getActingHero();
        if (hero) drawUnitSprite(spriteContext, hero, 0, 10);
        director.activeEnemies.filter(isAlive).forEach((enemy, index) => {
            drawUnitSprite(spriteContext, enemy, 150 + index * 360, 10);
        });
    };

    const refresh = (message = "") => {
        if (disposed) return;
        if (director.gameState === "MAP_EXPLORATION") {
            disposed = true;
            panel.remove();
            onReturn?.();
            return;
        }
        const next = director.turnQueue.find(isAlive);
        const hero = getActingHero();
        const kit = getKit(hero);
        const targets = director.activeEnemies.filter(isAlive);
        const targetStatus = targets.map(enemy => `${enemy.title}: ${enemy.hp}/${enemy.maxHp}`).join("; ") || "No living enemies";
        status.textContent = `${message ? `${message} ` : ""}${director.gameState} | HP ${hero?.hp ?? 0}/${hero?.maxHp ?? 0} | ${targetStatus} | Mana ${director.heroMana.current} | Next: ${next?.codename ?? next?.title ?? "round rollover"}`;
        physicalButton.textContent = kit.physical?.name ?? "Physical attack";
        firearmButton.textContent = kit.firearm?.name ?? "No firearm equipped";
        reloadButton.textContent = kit.firearm ? `Reload ${kit.firearm.name}` : "Reload unavailable";
        spellButton.textContent = kit.spell ? `${kit.spell.name} (${kit.spell.magicCost ?? 0} MP)` : "No spell equipped";
        renderSprites();
        buttons.forEach(button => {
            const unavailable = (button.dataset.combat === "firearm" || button.dataset.combat === "reload") && !kit.firearm
                || button.dataset.combat === "spell" && !kit.spell;
            button.disabled = unavailable || busy || director.gameState !== "COMBAT";
        });
    };

    const onClick = async event => {
        const kind = event.currentTarget.dataset.combat;
        const target = foe();
        const hero = getActingHero();
        const kit = getKit(hero);
        if (busy || director.gameState !== "COMBAT" || !isAlive(hero) || !target) return;
        let moveTo = null;
        if (kind === "move") {
            const currentDistance = chebyshev(hero, target);
            const occupied = [...director.party, ...director.activeEnemies].filter(isAlive);
            moveTo = getReachableTiles(director.grid, hero, unitMovePoints(hero), occupied, hero)
                .filter(tile => chebyshev(tile, target) < currentDistance)
                .sort((a, b) => chebyshev(a, target) - chebyshev(b, target))[0] ?? null;
            if (!moveTo) {
                refresh("No reachable tile moves closer to a Virus.");
                return;
            }
        }
        const item = kind === "physical" ? kit.physical : kind === "spell" ? kit.spell : kit.firearm;
        if (kind !== "move" && !item) return;
        if (kind === "spell" && !director.heroMana.canAfford(item.magicCost)) {
            refresh("Not enough shared mana.");
            return;
        }
        busy = true;
        refresh("Resolving turn.");
        try {
            if (kind === "move") director.inputManager.queueAction({ moveTo });
            else await director.inputManager.resolvePlayerTurn(
                    hero,
                    item,
                    target,
                    director.grid,
                    director.activeEnemies,
                    { mode: kind === "reload" ? "reload" : "fire", rounds: 1, aimDirection: target ? { x: target.x - hero.x, y: target.y - hero.y } : null }
                );
            while (director.gameState === "COMBAT" && director.inputManager.pendingAction) {
                await director.processNextTurn();
            }
            while (director.gameState === "COMBAT" && director.turnQueue.some(isAlive)) {
                const next = director.turnQueue.find(isAlive);
                if (!next || next.faction === "hero") break;
                await director.processNextTurn();
            }
            refresh(kind === "move" ? "Moved toward the nearest Virus." : `${item.name} resolved.`);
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
    preloadSpriteSheets().then(renderSprites);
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
