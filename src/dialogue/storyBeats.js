/**
 * ---------------------------------------------------------------------------
 * STORY BEATS: the story's order, all in one list
 * ---------------------------------------------------------------------------
 * Each beat says: "when THIS happens in the game, and THESE conditions are
 * true, play THAT scene." Every beat plays once. When an event happens, the
 * first ready beat in this list wins, so list beats in the order you want
 * players to see them. Unready or already-seen beats are skipped.
 *
 *   on:       the game event: "enterDungeon", "campfire", "rescue", ...
 *   scene:    the scene id to play (from dialogue.js or safehouseDialogue.js)
 *   after:    scene id(s) that must already be seen
 *   minLevel: the party's group level must be at least this
 *   needs:    names that must be in the party: ["Kira", "JJ"]
 *   priority: optional; a higher number jumps ahead of the list order
 *   when:     optional custom check: (flags, context) => true/false
 *
 * The level numbers below are placeholders. Tune them once you know how
 * fast players level up.
 * ---------------------------------------------------------------------------
 */
export const StoryBeats = [
    // First step into the Digital World, right after the intro
    { on: "enterDungeon", scene: "dungeon_first_entry", after: "intro_departure" },
    { on: "combatVictory", scene: "combat_first_victory" },
    { on: "rescue", scene: "rescue_first_time", when: (_flags, context) => context.fullParty === true },

    // One campfire conversation is queued for each rest, in order.
    { on: "campfire", scene: "safehouse_campfire" },
    { on: "campfire", scene: "campfire_rebecca_alice", after: "safehouse_campfire", needs: ["Rebecca", "Alice"] },
    { on: "campfire", scene: "campfire_kira_jj", after: "campfire_rebecca_alice", needs: ["Kira", "JJ"] },
    { on: "campfire", scene: "campfire_ethan_alice", after: "campfire_kira_jj", needs: ["Ethan", "Alice"] },
];
