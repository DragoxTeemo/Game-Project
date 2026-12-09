import { GameDirector } from "../core/GameDirector.js";
import { createOpenGrid } from "./Placement.js";
import { CHARACTER_WEAPONS, createFirearm, createBlazeArsenal } from "./weapons.js";
import { buildLoadout } from "./Loadout.js";
import { executeFirearmAction } from "./FirearmEngine.js";
import { CraftingSystem } from "../systems/craftingsystem.js";
import { StoryDirector } from "../dialogue/storyDirector.js";
import { StoryBeats } from "../dialogue/storyBeats.js";
import { Characters } from "../dialogue/dialogue.js";
import { reloadFirearm } from "./weapons.js";
import { executeSpellCast } from "./SpellExecutionEngine.js";
import { evaluateAimState } from "./tactics.js";
import { CombatAction, normalizeActionScope } from "./CombatAction.js";
import { Virus } from "../entities/Virus.js";
import { FoeArchetypes, FoeTiers } from "../data/foeConfig.js";
import { isAlive } from "../data/UnitState.js";
import { faceToward } from "../data/UnitFacing.js";
import { getSpriteSheetUrl, getVirusTierStyle, riderFacingFrame, SPRITE_SHEET_SIZE, RIDER_FRAME_SIZE, VIRUS_TIER_STYLES } from "../UI/SpriteSheets.js";
import { buildPlayerAction } from "./TurnInput.js";
import { EchoForms } from "../forms/echoForms.js";

function requireCheck(condition, message) {
    if (!condition) throw new Error(`Combat smoke test failed: ${message}`);
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Runs one deterministic end-to-end combat pass using the production combat modules. */
export async function runCombatSmokeTest() {
    const originalRandom = Math.random;
    Math.random = () => 0;
    const storyEvents = [];
    const director = new GameDirector({
        storyDirector: { trigger: event => { storyEvents.push(event); return Promise.resolve(event); } }
    });

    try {
        director.initializeParty(["STRIKE"]);
        const hero = director.party[0];
        hero.speed = 99;
        const foes = [0, 1, 2].map(index => {
            const foe = new Virus(`Smoke Virus ${index + 1}`, FoeArchetypes.VIRION, FoeTiers.RED, 1);
            foe.hp = foe.maxHp = 999;
            foe.speed = 1;
            return foe;
        });
        const grid = createOpenGrid(8, 8);
        grid[1][2].type = "wall";
        grid[2][1].blocksSight = true;
        director.startCombat({ width: 8, height: 8, encounter: foes }, grid);
        requireCheck(director.gameState === "COMBAT" && director.enemies.length === 3, "room entry creates an active encounter");
        requireCheck(foes.every(foe => Number.isInteger(foe.x) && Number.isInteger(foe.y)), "encounter units receive grid placements");

        hero.x = 1; hero.y = 1; hero.position = { x: 1, y: 1 };
        foes[0].x = 2; foes[0].y = 1; foes[0].position = { x: 2, y: 1 };
        foes[1].x = 4; foes[1].y = 1; foes[1].position = { x: 4, y: 1 };
        foes[2].x = 5; foes[2].y = 3; foes[2].position = { x: 5, y: 3 };
        requireCheck(!director.moveUnit(hero, { x: 1, y: 2 }), "movement rejects a wall tile");
        requireCheck(director.moveUnit(hero, { x: 1, y: 0 }), "movement accepts a reachable tile");
        hero.x = 1; hero.y = 1; hero.position = { x: 1, y: 1 };
        requireCheck(director.moveUnit(hero, { x: 0, y: 1 }) && hero.facing === "left", "path movement updates Rider facing");
        hero.x = 1; hero.y = 1; hero.position = { x: 1, y: 1 };
        faceToward(hero, { x: 1, y: 0 }, true);
        requireCheck(hero.facing === "right", "aim direction updates Rider facing");
        requireCheck(riderFacingFrame("front") === 0 && riderFacingFrame("left") === 1 && riderFacingFrame("right") === 2, "Rider facing matches sheet frame indices");
        requireCheck(SPRITE_SHEET_SIZE.width === 360 && SPRITE_SHEET_SIZE.height === 240 && SPRITE_SHEET_SIZE.scale === 5 && RIDER_FRAME_SIZE.width === 120 && RIDER_FRAME_SIZE.height === 240, "72×48 source sheets scale by five into three Rider frames");
        requireCheck(getSpriteSheetUrl("BlazE")?.endsWith("/image/Blaze.png"), "BlazE resolves to the supplied Blaze sprite sheet");
        requireCheck(["Virion", "Airborne", "Cytopath"].every(name => getSpriteSheetUrl(name)), "singular Virus archetypes resolve to supplied Demon sheets");
        requireCheck(Object.keys(VIRUS_TIER_STYLES).join(",") === "Red,Blue,Black,Silver" && new Set(Object.keys(VIRUS_TIER_STYLES).map(getVirusTierStyle)).size === 4, "all Virus tiers have distinct color and text treatments");
        requireCheck(EchoForms.BASE.minigameType === null && EchoForms.BLADE.minigameType === "SLIDER" && EchoForms.RANGE.minigameType === "RNG" && EchoForms.FLOW.minigameType === "TIMING" && EchoForms.SPEED.minigameType === "SPAM", "Echo forms expose their intended minigame roles");
        requireCheck(CHARACTER_WEAPONS.ECHO_BLADE.minigameType === "SLIDER" && CHARACTER_WEAPONS.ACE.minigameType === "SLIDER" && CHARACTER_WEAPONS.ROSE.minigameType === "TIMING" && CHARACTER_WEAPONS.STRIKE.minigameType === "SPAM" && CHARACTER_WEAPONS.STAR_DRAGON_CLAW.minigameType === "TIMING", "Rider weapons map blade, timing, and speed kits to their intended minigames");
        requireCheck(createFirearm("PISTOL").minigameType === "RNG" && createFirearm("RIFLE").minigameType === "RNG" && createFirearm("SHOTGUN").minigameType === "RNG", "BlazE firearm actions use RNG aim checks");

        requireCheck(evaluateAimState(hero, foes[1], 5, grid) === "red", "solid grid tile blocks aim");
        grid[2][1].blocksSight = false;
        requireCheck(evaluateAimState(hero, foes[1], 5, grid) === "white", "clear grid line permits aim");

        const physicalWeapon = CHARACTER_WEAPONS.STRIKE;
        director.inputManager.queueAction({
            item: physicalWeapon,
            target: foes[0],
            minigameResult: { multiplier: 1, text: "Smoke hit" }
        });
        const turnResult = await director.processNextTurn();
        requireCheck(turnResult === hero && foes[0].hp < 999, "queued hero turn executes physical damage");
        const heroHpBeforeFoeTurn = hero.hp;
        const foeTurn = await director.processNextTurn();
        requireCheck(foeTurn === foes[0] && hero.hp < heroHpBeforeFoeTurn, "foe dispatch executes an attack against the hero");

        const firearm = createFirearm("PISTOL");
        const firearmResult = director.resolveAction(
            hero, firearm, foes[1], director.heroMana, foes,
            { rounds: 1, minigameResult: { multiplier: 1, text: "Smoke aim" } }
        );
        requireCheck(firearmResult.success && foes[1].hp < 999 && firearmResult.shots[0].minigameResult.text === "Smoke aim", "firearm consumes the pre-resolved minigame result");
        const hpBeforeMiss = foes[2].hp;
        const missResult = director.resolveAction(hero, createFirearm("PISTOL"), foes[2], director.heroMana, foes, {
            rounds: 1, minigameResult: { multiplier: 0, text: "Miss" }
        });
        requireCheck(missResult.success && foes[2].hp === hpBeforeMiss && !missResult.shots[0].hit, "firearm does not reroll a pre-resolved miss");
        const resolvedPayload = { multiplier: 0.75, text: "Pre-resolved" };
        const builtPayload = await buildPlayerAction(hero, { name: "Slider test", minigameType: "SLIDER" }, foes[0], grid, foes, { minigameResult: resolvedPayload });
        requireCheck(builtPayload.minigameResult === resolvedPayload, "pre-resolved minigame payload avoids double prompts");
        const reloadPayload = await buildPlayerAction(hero, firearm, foes[0], grid, foes, { mode: "reload" });
        requireCheck(reloadPayload.minigameResult === null, "reload actions skip attack minigames");

        const manaBefore = director.heroMana.current;
        const spell = { name: "Smoke Spark", type: "Magic", element: "Lightning", basePower: 20, scope: "Single", range: 5, magicCost: 5 };
        const spellResult = executeSpellCast(hero, foes[2], spell, director.heroMana, foes, { multiplier: 1 }, grid);
        requireCheck(spellResult.success && foes[2].hp < 999, "spell route applies damage");
        requireCheck(director.heroMana.current === manaBefore - 5, "spell spends shared hero mana");

        const manaBeforeOutOfRange = director.heroMana.current;
        const distantTarget = new Virus("Distant Target", FoeArchetypes.VIRION, FoeTiers.RED, 1);
        distantTarget.x = 7; distantTarget.y = 7; distantTarget.position = { x: 7, y: 7 };
        const outOfRange = executeSpellCast(hero, distantTarget, spell, director.heroMana, [], { multiplier: 1 }, grid);
        requireCheck(!outOfRange.success && director.heroMana.current === manaBeforeOutOfRange, "out-of-range spell is rejected without spending mana");

        const aoe = { name: "Smoke Burst", type: "Magic", element: "Light", basePower: 8, scope: "AOE", range: 1, magicCost: 3 };
        const aoeResult = executeSpellCast(hero, null, aoe, director.heroMana, foes, { multiplier: 1 }, grid);
        requireCheck(aoeResult.success && aoeResult.hitResults.enemiesDamaged === foes.length, "AOE spell reaches the full living target pool");
        requireCheck(director.heroMana.current === manaBeforeOutOfRange - 3, "AOE spell spends shared mana once");

        const scoped = new CombatAction("Alias", "magic", "sHaDoW", 1, "sInGlE_tArGeT", 1, 1);
        requireCheck(scoped.element === "Shadow" && scoped.scope === "SINGLE" && normalizeActionScope("aLl_RaNdOm") === "ALL_RANDOM", "scope and element aliases normalize consistently");

        const reserveWeapon = createFirearm("SHOTGUN", 2);
        reserveWeapon.mag = 0;
        const partialReload = reloadFirearm(reserveWeapon);
        const emptyReload = reloadFirearm(reserveWeapon);
        requireCheck(partialReload.success && reserveWeapon.mag === 2 && reserveWeapon.reserve === 0, "reload transfers available reserve into the magazine");
        requireCheck(!emptyReload.success && emptyReload.reason === "no_reserve", "empty reserve cannot reload");
        const infiniteWeapon = createFirearm("PISTOL");
        infiniteWeapon.mag = 0;
        requireCheck(reloadFirearm(infiniteWeapon).success && infiniteWeapon.mag === infiniteWeapon.magSize, "infinite reserve refills to magazine capacity");

        const ammoInventory = {
            scrap: 100,
            ammo: { RIFLE: 0, SHOTGUN: 0 },
            magazines: { RIFLE: 1, SHOTGUN: 0 },
            items: [],
            ingredients: {},
            save() {}
        };
        const craftedArsenal = createBlazeArsenal(0, 0, ammoInventory);
        const rifleRecipe = CraftingSystem.executeCrafting("RIFLE_AMMO", ammoInventory, craftedArsenal, { level: 1 }, { level: 1 });
        requireCheck(rifleRecipe.success && craftedArsenal.RIFLE.reserve === rifleRecipe.yielded && ammoInventory.ammo.RIFLE === craftedArsenal.RIFLE.reserve, "campfire rifle ammo increments the same inventory and firearm reserve");
        const shotgunRecipe = CraftingSystem.executeCrafting("SHOTGUN_SHELL", ammoInventory, craftedArsenal, { level: 1 }, { level: 1 });
        requireCheck(shotgunRecipe.success && craftedArsenal.SHOTGUN.reserve === shotgunRecipe.yielded && ammoInventory.ammo.SHOTGUN === craftedArsenal.SHOTGUN.reserve, "campfire shotgun shells increment the same inventory and firearm reserve");
        const ammoDirector = new GameDirector();
        ammoDirector.initializeParty(["BLAZE"]);
        const ammoHero = ammoDirector.party[0];
        const ammoFoe = new Virus("Reserve Test Virus", FoeArchetypes.VIRION, FoeTiers.RED, 1);
        ammoDirector.startCombat({ width: 8, height: 8, encounter: [ammoFoe] }, createOpenGrid(8, 8));
        const activeAmmoFoe = ammoDirector.activeEnemies[0];
        ammoHero.x = 1; ammoHero.y = 1; ammoHero.position = { x: 1, y: 1 };
        activeAmmoFoe.x = 2; activeAmmoFoe.y = 1; activeAmmoFoe.position = { x: 2, y: 1 };
        const sharedRifle = buildLoadout(craftedArsenal).BLAZE.weapons.find(weapon => weapon.key === "RIFLE");
        requireCheck(ammoDirector.gameState === "COMBAT" && sharedRifle === craftedArsenal.RIFLE, "combat loadout equips the campfire arsenal instance");
        const ammoFire = executeFirearmAction(ammoHero, sharedRifle, {
            mode: "fire", target: activeAmmoFoe, rounds: 1, grid: ammoDirector.grid, enemies: [activeAmmoFoe],
            minigameResult: { multiplier: 1, text: "Crafted ammo hit" }
        });
        requireCheck(ammoFire.success && sharedRifle.mag === 0 && sharedRifle.reserve === rifleRecipe.yielded, "combat firing consumes the equipped magazine without losing reserve");
        const ammoReload = executeFirearmAction(ammoHero, sharedRifle, { mode: "reload" });
        requireCheck(ammoReload.success && sharedRifle.mag === rifleRecipe.yielded && sharedRifle.reserve === 0 && ammoInventory.ammo.RIFLE === 0, "combat reload consumes rounds crafted at campfire from the synced reserve");
        ammoDirector.clearLifecycleTimers();

        const campfireBeats = StoryBeats.filter(beat => beat.on === "campfire");
        const campfireStory = new StoryDirector({ scenes: Object.fromEntries(campfireBeats.map(beat => [beat.scene, []])), characters: Characters, beats: campfireBeats });
        campfireStory.flags.seen_safehouse_campfire = true;
        const partialParty = [{ name: "Ethan", codename: "Ace" }, { name: "Alice", codename: "Star" }];
        requireCheck(campfireStory.nextBeat("campfire", { party: partialParty })?.scene === "campfire_ethan_alice", "a missing Rebecca/Alice or Kira/JJ conversation does not block an eligible later campfire beat");

        const formDirector = new GameDirector();
        formDirector.initializeParty(["ECHO"]);
        const echo = formDirector.party[0];
        echo.transform("BLADE");
        const formPayload = await buildPlayerAction(echo, CHARACTER_WEAPONS.ECHO_HAMMER, foes[0], grid, foes);
        requireCheck(formPayload.minigameType === "SLIDER", "Echo active form selects the matching action minigame");
        echo.transform("SPEED");
        const speedStats = JSON.stringify([echo.strength, echo.defense, echo.magic, echo.ward, echo.speed]);
        const forms = Object.keys(echo.forms);
        for (let i = 0; i < 20; i++) echo.transform(forms[i % forms.length]);
        echo.transform("SPEED");
        requireCheck(JSON.stringify([echo.strength, echo.defense, echo.magic, echo.ward, echo.speed]) === speedStats, "repeated form changes do not accumulate rounding drift");

        requireCheck(isAlive(hero) && isAlive(foes[0]), "living units remain active after nonlethal attacks");
        for (const foe of foes) { foe.hp = 0; foe.isDefeated = true; }
        requireCheck(!isAlive(foes[0]) && director.checkEnemyDefeatState(), "enemy defeat enters the finisher state");
        await sleep(2050);
        requireCheck(director.gameState === "MAP_EXPLORATION" && director.enemies.length === 0, "finisher returns to map and clears encounter");
        requireCheck(storyEvents.includes("combatVictory"), "victory is reported to the StoryDirector hook");

        const rescueDirector = new GameDirector({ storyDirector: { trigger: event => { storyEvents.push(event); return Promise.resolve(event); } } });
        rescueDirector.initializeParty(["ECHO"]);
        rescueDirector.party[0].hp = 0;
        rescueDirector.party[0].isDefeated = true;
        rescueDirector.triggerRescueCutscene();
        requireCheck(rescueDirector.gameState === "CUTSCENE", "party defeat enters rescue state");
        rescueDirector.transitionToken++;
        rescueDirector.gameState = "COMBAT";
        await sleep(3050);
        requireCheck(rescueDirector.gameState === "COMBAT" && rescueDirector.party[0].hp === 0, "stale rescue callback cannot revive or replace a restarted combat");
        rescueDirector.clearLifecycleTimers();
        requireCheck(storyEvents.includes("rescue"), "rescue is reported to the StoryDirector hook");

        return { passed: true, checks: 46, storyEvents };
    } finally {
        Math.random = originalRandom;
        director.clearLifecycleTimers();
    }
}
