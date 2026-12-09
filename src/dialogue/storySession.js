import { StoryDirector } from "./storyDirector.js";
import { Backgrounds, Characters, Scenes } from "./dialogue.js";
import { StoryBeats } from "./storyBeats.js";

export const storyDirector = new StoryDirector({
    scenes: Scenes,
    characters: Characters,
    backgrounds: Backgrounds,
    beats: StoryBeats
});
