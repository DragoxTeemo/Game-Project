/** Campfire conversations and a short safehouse rest scene. */
export const SafehouseScenes = {
    safehouse_campfire: [
        { bg: "digital_world" },
        { show: "Cody", pos: "left" },
        { show: "Ethan", pos: "right" },
        { speaker: "Cody", text: "Let's rest, share what we have, and get ready for the next room." },
        { speaker: "Ethan", text: "I can check the gear while everyone catches their breath." },
        { end: "campfire_rest" },
    ],
    campfire_rebecca_alice: [
        { bg: "digital_world" }, { show: "Rebecca", pos: "left" }, { show: "Alice", pos: "right" },
        { speaker: "Alice", text: "Say, is this legal to do back in Georgia?" },
        { speaker: "Rebecca", text: "I'm sixteen. My grandma would kill me if she saw me anywhere near a gun." },
        { speaker: "Alice", text: "You fight monsters. Why are you afraid of your grandma?" },
        { speaker: "Rebecca", text: "I'm not afraid. I just don't want to see her disappointed." },
        { end: "campfire_story" },
    ],
    campfire_kira_jj: [
        { bg: "digital_world" }, { show: "Kira", pos: "left" }, { show: "JJ", pos: "right" },
        { speaker: "Kira", text: "What's it like having siblings?" },
        { speaker: "JJ", text: "Loud. I have three older siblings and a younger sister. There's always somebody around." },
        { speaker: "Kira", text: "I can't even imagine that much chaos." },
        { end: "campfire_story" },
    ],
    campfire_ethan_alice: [
        { bg: "digital_world" }, { show: "Ethan", pos: "left" }, { show: "Alice", pos: "right" },
        { speaker: "Ethan", text: "So... you're Alice?" },
        { speaker: "Alice", text: "The real Alice died when she was seven. I'm a reconstruction, and I don't have all her memories." },
        { speaker: "Ethan", text: "Don't let anyone else decide who you are. You're yourself, and you're Star." },
        { speaker: "Alice", expr: "smile", text: "Yeah. I am." },
        { end: "campfire_story" },
    ],
};
