import { StoryDirector } from "./storyDirector.js";
import { Backgrounds, Characters, Scenes } from "./dialogue.js";
import { StoryBeats } from "./storyBeats.js";
import { SafehouseScenes } from "./safehouseDialogue.js";

export const storyDirector = new StoryDirector({
    scenes: { ...Scenes, ...SafehouseScenes },
    characters: Characters,
    backgrounds: Backgrounds,
    beats: StoryBeats
});
