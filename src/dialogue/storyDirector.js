/**
 * ---------------------------------------------------------------------------
 * STORY DIRECTOR
 * ---------------------------------------------------------------------------
 * Decides WHICH story scene plays WHEN, and makes sure each one plays once.
 *
 *   - Every scene that finishes is marked "seen" (flag: seen_<sceneId>).
 *   - Flags are saved in the browser, so refreshing the page or coming back
 *     tomorrow doesn't replay the story.
 *   - The game reports events ("campfire", "rescue", ...). The director picks
 *     the next unseen beat for that event whose conditions are met, from the
 *     list in storyBeats.js, and plays it. At most one beat per event.
 *
 * Usage:
 *   const story = new StoryDirector({ scenes, characters, backgrounds, beats: StoryBeats });
 *   await story.playOnce("intro_opening");                 // one specific scene
 *   await story.trigger("campfire", { level: 12, party }); // whatever fits now
 *   story.reset();                                          // new game / testing
 * ---------------------------------------------------------------------------
 */
import { VisualNovel } from "./vnEngine.js";
import { loadStoryFlags, saveStoryFlags } from "../systems/SaveState.js";

export class StoryDirector {
    constructor({ scenes, characters = {}, backgrounds = {}, beats = [] }) {
        this.scenes = scenes;
        this.characters = characters;
        this.backgrounds = backgrounds;
        this.beats = beats;
        this.flags = loadStoryFlags();
        this.playing = false;

        // Catch typos early: a beat pointing at a scene that doesn't exist
        for (const beat of beats) {
            if (!scenes[beat.scene]) console.warn(`Story: beat "${beat.scene}" has no matching scene`);
            for (const id of [].concat(beat.after ?? [])) {
                if (!scenes[id]) console.warn(`Story: beat "${beat.scene}" waits for unknown scene "${id}"`);
            }
        }
    }

    hasSeen(sceneId) {
        return !!this.flags[`seen_${sceneId}`];
    }

    /** Plays a scene no matter what, then saves (it's now marked seen). */
    async play(sceneId) {
        this.playing = true;
        let result;
        try {
            result = await VisualNovel.play(sceneId, {
                scenes: this.scenes,
                characters: this.characters,
                backgrounds: this.backgrounds,
                flags: this.flags,
            });
        } finally {
            this.playing = false;
        }
        // The engine marks every scene played as seen_<id> when it finishes.
        // Saving only now means closing the tab mid-scene replays it next time.
        saveStoryFlags(this.flags);
        return result;
    }

    /** Plays a scene only if it hasn't been seen. Returns null if skipped. */
    async playOnce(sceneId) {
        if (this.playing || this.hasSeen(sceneId)) return null;
        return this.play(sceneId);
    }

    /** The beat that would play for this event right now, or null. */
    nextBeat(event, context = {}) {
        const ready = this.beats.filter(beat =>
            beat.on === event && !this.hasSeen(beat.scene) && this.isReady(beat, context, event));
        // Higher priority first; equal priority keeps the order beats are listed in
        ready.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
        return ready[0] ?? null;
    }

    /**
     * Report that something happened in the game. Plays at most one beat.
     * Returns the scene id that played, or null if nothing was due.
     */
    async trigger(event, context = {}) {
        if (this.playing) return null;
        const beat = this.nextBeat(event, context);
        if (!beat) return null;
        await this.play(beat.scene);
        return beat.scene;
    }

    isReady(beat, context, event = beat.on) {
        if (beat.minLevel && (context.level ?? 0) < beat.minLevel) return false;

        for (const id of [].concat(beat.after ?? [])) {
            if (this.hasSeen(id)) continue;
            const dependency = this.beats.find(candidate => candidate.on === event && candidate.scene === id);
            if (dependency && this.isDeferredForParty(dependency, context)) continue;
            return false;
        }

        // Only checked when the game says who's in the party
        if (beat.needs && context.party) {
            const inParty = new Set(context.party.map(p => this.nameOf(p)));
            if (!beat.needs.every(name => inParty.has(name))) return false;
        }

        if (beat.when && !beat.when(this.flags, context)) return false;
        return true;
    }

    isDeferredForParty(beat, context) {
        if (!beat.needs || !Array.isArray(context.party)) return false;
        const roster = new Set(context.party.map(member => this.nameOf(member)));
        return !beat.needs.every(name => roster.has(name));
    }

    /** Accepts a rider object, a name ("Ethan") or a codename ("Ace"); returns the name. */
    nameOf(member) {
        const key = typeof member === "string" ? member : (member.name ?? member.codename);
        for (const [name, info] of Object.entries(this.characters)) {
            if (info.codename === key) return name;
        }
        return key;
    }

    /** Forget everything: use for "New game", or to replay scenes while testing. */
    reset() {
        for (const key of Object.keys(this.flags)) delete this.flags[key];
        saveStoryFlags(this.flags);
    }
}
