// Colors follow each Rider's element (Ace = Ice, BlazE = Lightning, etc.)
// Sprites for character art
export const Characters = {
    Cody:    { codename: "Echo",   color: "#000000", sprites: {} },
    Ethan:   { codename: "Ace",    color: "#4ea8de", sprites: {} },
    Rebecca: { codename: "BlazE",  color: "#ffb703", sprites: {} },
    Kira:    { codename: "Rose",   color: "#ff4500", sprites: {} },
    JJ:      { codename: "Strike", color: "#38b000", sprites: {} },
    Alice:   { codename: "Star",   color: "#7209b7", sprites: {} },
};

// Swap color for image once backgrounds exist
export const Backgrounds = {
    school_gate:   { color: "#1f2a44", label: "Swiftview High, front gate (afternoon)" },
    phone_call:    { color: "#1a1530", label: "Phone call" },
    meetup:        { color: "#13213a", label: "The usual meetup spot" },
    digital_world: { color: "#101d2b", label: "Digital World" },
};

// Hub options disappear once visited; this checks whether all five are done
const visitedEveryone = (f) =>
    Boolean(f.visited_ethan && f.visited_rebecca && f.visited_kira && f.visited_jj && f.visited_alice);

export const Scenes = {
    /* ===================================================================== */
    /*  OPENING                                                              */
    /* ===================================================================== */
    intro_opening: [
        { bg: "school_gate" },
        { text: "The last bell of the day rings out across Swiftview High." },
        { show: "Cody", pos: "center" },
        { speaker: "Cody", text: "High school is over... What should I do?" },
        { speaker: "Cody", text: "The Digital World isn't going anywhere. Probably." },
        { speaker: "Cody", text: "Maybe I should check in on everyone first." },
        { hide: "Cody" },
        { goto: "intro_hub" },
    ],

    intro_hub: [
        { bg: "school_gate" },
        { if: visitedEveryone, text: "That's everyone. Time to head out." },
        {
            prompt: "Where to?",
            choice: [
                { text: "Visit Ethan",   if: "!visited_ethan",   goto: "visit_ethan" },
                { text: "Visit Rebecca", if: "!visited_rebecca", goto: "visit_rebecca" },
                { text: "Visit Kira",    if: "!visited_kira",    goto: "visit_kira" },
                { text: "Visit JJ",      if: "!visited_jj",      goto: "visit_jj" },
                { text: "Call Alice",    if: "!visited_alice",   goto: "visit_alice" },
                { text: "Go to the Digital World", goto: "intro_departure" },
            ],
        },
    ],

    /* ===================================================================== */
    /*  VISITS                                                               */
    /* ===================================================================== */
    visit_ethan: [
        { bg: "school_gate" },
        { show: "Ethan" },
        { speaker: "Ethan", text: "Cody! Perfect timing. Which one of these is less blurry?" },
        { text: "Every photo is a smear of claws and static. One of them might be a Virus. One of them might be a thumb." },
        {
            choice: [
                {
                    text: "The second one, I guess?",
                    then: [
                        { speaker: "Ethan", text: "That's what I said! The editor said it looks like a smudge with anger issues." },
                    ],
                },
                {
                    text: "They're all garbage.",
                    then: [
                        { speaker: "Ethan", text: "Wow. Brutal." },
                        { speaker: "Ethan", text: "...Accurate, but brutal. You try framing a shot while something's trying to eat you." },
                    ],
                },
            ],
        },
        { speaker: "Ethan", text: "The club wants real footage of the Digital World. Like I can just ask the monsters to hold still." },
        { speaker: "Ethan", text: "Whatever. If we're heading in later, I'm bringing the good camera. And a better strap. RIP the last one." },
        { set: { visited_ethan: true } },
        { hide: "Ethan" },
        { goto: "intro_hub" },
    ],

    visit_rebecca: [
        { bg: "school_gate" },
        { text: "Rebecca is sitting on the front steps, staring at her phone." },
        { show: "Rebecca" },
        { speaker: "Cody", text: "Hey. You good?" },
        { speaker: "Rebecca", text: "Hm? Oh, hey Cody. Yeah. Just texting my mom." },
        { speaker: "Rebecca", text: "The doctors say my brother's stable." },
        { speaker: "Rebecca", text: "Which is good! It's good. I just hope he wakes up soon." },
        {
            choice: [
                {
                    text: "He's tough. He'll pull through.",
                    then: [
                        { speaker: "Rebecca", text: "Yeah. He is. Annoyingly tough, honestly." },
                    ],
                },
                {
                    text: "He'll be fine. Next thing you know he'll be back to his antics and pissing everyone off.",
                    then: [
                        { speaker: "Rebecca", text: "Okay, that's fair. I don't miss his pestering." },
                    ],
                },
            ],
        },
        { speaker: "Rebecca", text: "Anyway. If we're going in later, count me in. I could use something to aim at." },
        { set: { visited_rebecca: true } },
        { hide: "Rebecca" },
        { goto: "intro_hub" },
    ],

    visit_kira: [
        { bg: "school_gate" },
        { text: "Kira is crossing the parking lot with a violin case, a stack of textbooks, and an iced coffee. Somehow none of it is falling." },
        { show: "Kira" },
        { speaker: "Kira", text: "Cody. What's up? I have four minutes." },
        { speaker: "Cody", text: "Four minutes?" },
        { speaker: "Kira", text: "Quiz at SU this afternoon, then violin practice. I'm listening to the lecture recording on the drive." },
        {
            choice: [
                {
                    text: "How are you even alive?",
                    then: [
                        { speaker: "Kira", expr: "smirk", text: "Iced coffee and spite. Mostly coffee." },
                    ],
                },
                {
                    text: "Sounds like you're having a great time.",
                    then: [
                        { speaker: "Kira", text: "Oh, extremely. I'm basically on vacation." },
                        { speaker: "Kira", text: "Don't make me laugh, I'll spill this." },
                    ],
                },
            ],
        },
        { speaker: "Kira", text: "If you're going into the Digital World tonight, text me. I'll come after practice." },
        { speaker: "Kira", text: "Somebody has to stop you guys from charging in blind." },
        { set: { visited_kira: true } },
        { hide: "Kira" },
        { goto: "intro_hub" },
    ],

    visit_jj: [
        { bg: "school_gate" },
        { show: "JJ" },
        { speaker: "JJ", text: "CODY! Help! My sister took the TV and my brothers are being SO annoying." },
        { speaker: "Cody", text: "Which sister?" },
        { speaker: "JJ", text: "The little one! She's tiny and she's a dictator." },
        {
            choice: [
                {
                    text: "Sounds rough, buddy.",
                    then: [
                        { speaker: "JJ", expr: "pout", text: "It's SO rough. Nobody in this house respects me." },
                    ],
                },
                {
                    text: "Maybe you're the annoying one.",
                    then: [
                        { speaker: "JJ", text: "Wow. WOW. I thought you were on my side!" },
                        { speaker: "JJ", text: "...Okay, sometimes. But not today!" },
                    ],
                },
            ],
        },
        { speaker: "JJ", text: "Are we going to the Digital World? Please say yes. Please please please." },
        { speaker: "Cody", text: "MAYBE I'll bring you. Just don't cause me any trouble." },
        { set: { visited_jj: true } },
        { hide: "JJ" },
        { goto: "intro_hub" },
    ],

    visit_alice: [
        { bg: "phone_call" },
        { text: "Cody taps Alice's name. The line crackles with static for a second." },
        { show: "Alice", pos: "center" },
        { speaker: "Alice", text: "Cody? Hi! Sorry, I was in the middle of reading something." },
        { speaker: "Cody", text: "What are you reading?" },
        { speaker: "Alice", text: "My dad's old notes. The ones I can open, anyway. Half are locked and the other half are just math." },
        { speaker: "Alice", text: "I keep thinking I'll find something that explains me." },
        {
            choice: [
                {
                    text: "Find anything good?",
                    then: [
                        { speaker: "Alice", text: "No, nothing helpful at all." },
                    ],
                },
                {
                    text: "Sounds boring.",
                    then: [
                        { speaker: "Alice", text: "It is SO boring! Thank you. Everyone else keeps saying it sounds interesting." },
                    ],
                },
            ],
        },
        { speaker: "Alice", text: "Are you all coming in today?" },
        { speaker: "Cody", text: "Yeah. Soon." },
        { set: { visited_alice: true } },
        { hide: "Alice" },
        { goto: "intro_hub" },
    ],

    /* ===================================================================== */
    /*  DEPARTURE                                                            */
    /* ===================================================================== */
    intro_departure: [
        { bg: "meetup" },
        { text: "Everyone meets up at the usual spot." },
        { show: "Ethan", pos: "center" },
        { speaker: "Ethan", text: "Ready for the Digital World?" },
        {
            choice: [
                {
                    text: "Hell yeah!",
                    then: [{ speaker: "Ethan", text: "Let's go!" }],
                },
                {
                    text: "What do you think?",
                    then: [{ speaker: "Ethan", text: "Man, you're pumped!" }],
                },
            ],
        },
        { set: { intro_complete: true } },
        { end: "digital_world" },
    ],

    dungeon_first_entry: [
        { bg: "digital_world" },
        { show: "Cody", pos: "center" },
        { speaker: "Cody", text: "We made it. Stay close while we find a safe route through the static." },
        { end: "dungeon_entry" },
    ],
    combat_first_victory: [
        { bg: "digital_world" },
        { show: "Ethan", pos: "center" },
        { speaker: "Ethan", text: "First Virus cleared. Keep your formation ready; there may be more ahead." },
        { end: "combat_victory" },
    ],
    rescue_first_time: [
        { bg: "digital_world" },
        { show: "Cody", pos: "center" },
        { speaker: "Cody", text: "We got separated. Catch your breath, regroup, and we will try again." },
        { end: "rescue" },
    ],
};

export const RescueDialogue = {
    Echo: {
        defeated: [
            "Stay back... I can still stand.",
        ],
        benchedSaving: [
            "I've got your back!",
        ],
        specificSaving: {
            Star: "I got you! Please don't leave me!",
        },
    },
    Ace: {
        defeated: [
            "Guard slipped... hold the line.",
        ],
        benchedSaving: [
            "Hold position, I'm stepping in!",
        ],
    },
    BlazE: {
        defeated: [
            "I didn't see them...?",
        ],
        benchedSaving: [
            "Get down!",
        ],
        specificSaving: {
            Rose: "KIRA!!!!",
        },
    },
    Rose: {
        defeated: [
            "I'm sorry...",
            "They were too strong for me...",
            "They outmaneuvered me?",
        ],
        benchedSaving: [
            "I got you!",
            "Hold Tight!",
        ],
        specificSaving: {
            BlazE: "REBECCA!!!",
        },
    },
    Strike: {
        defeated: [
            "FUCK!!!",
        ],
        benchedSaving: [
            "Watch your blind spot!",
        ],
    },
    Star: {
        defeated: [
            "We took too many heavy hits",
            "I- I'm scared",
        ],
        benchedSaving: [
            "Stay with me—I'm right here!",
        ],
        specificSaving: {
            Echo: "I got you! Please don't leave me!",
        },
    },
};

export const RetryDialogue = [
    "I won't mess up this time.",
    "Let's adjust and try again.",
];

export const DungeonEntryDialogue = [
    "Let us begin",
    "Let's do this!",
];

function evaluateCondition(cond, flags = {}) {
    if (typeof cond === "function") {
        return Boolean(cond(flags));
    }
    if (typeof cond === "string") {
        const trimmed = cond.trim();
        if (trimmed.startsWith("!")) {
            return !flags[trimmed.slice(1).trim()];
        }
        return Boolean(flags[trimmed]);
    }
    return Boolean(cond);
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

export class SceneRunner {
    constructor(scenes = Scenes, initialFlags = {}) {
        this.scenes = scenes && typeof scenes === "object" ? scenes : {};
        this.flags = { ...initialFlags };
        this.activeCharacters = new Map();
        this.currentBackground = null;
        this.unlockedRecipes = new Set();
    }

    unlockRecipe(recipeName) {
        if (typeof recipeName !== "string" || !recipeName.trim()) {
            return null;
        }
        const cleanName = recipeName.trim();
        this.unlockedRecipes.add(cleanName);
        return `[Cody has unlocked recipe to make ${cleanName}]`;
    }

    /**
     * Steps through a scene and collects emitted lines, choices, state updates,
     * and transitions. Supports an optional interactive `chooseFn(prompt, options)` callback.
     */
    async runScene(startSceneId, chooseFn = null) {
        const log = [];
        let sceneId = startSceneId;
        const visitedSteps = new Set();

        while (sceneId && Array.isArray(this.scenes[sceneId])) {
            const steps = this.scenes[sceneId];
            let nextSceneId = null;
            let ended = null;

            for (let i = 0; i < steps.length; i++) {
                const stepKey = `${sceneId}:${i}`;
                if (visitedSteps.has(stepKey)) {
                    ended = ended ?? "loop_guard";
                    break;
                }
                visitedSteps.add(stepKey);

                const step = steps[i];
                if (!step || typeof step !== "object") continue;

                if (Object.prototype.hasOwnProperty.call(step, "if")) {
                    if (!evaluateCondition(step.if, this.flags)) continue;
                }

                if (step.bg) {
                    this.currentBackground = step.bg;
                    log.push({ type: "bg", bg: step.bg, meta: Backgrounds[step.bg] ?? null });
                }

                if (step.show) {
                    this.activeCharacters.set(step.show, { pos: step.pos ?? "center", expr: step.expr ?? "neutral" });
                    log.push({ type: "show", character: step.show, pos: step.pos ?? "center" });
                }

                if (step.hide) {
                    this.activeCharacters.delete(step.hide);
                    log.push({ type: "hide", character: step.hide });
                }

                if (step.set && typeof step.set === "object") {
                    Object.assign(this.flags, step.set);
                    log.push({ type: "set", flags: { ...step.set } });
                }

                if (typeof step.text === "string" && !step.prompt) {
                    log.push({
                        type: "line",
                        speaker: step.speaker ?? null,
                        expr: step.expr ?? null,
                        text: step.text,
                    });
                }

                if (Array.isArray(step.choice) && step.choice.length > 0) {
                    const availableChoices = step.choice.filter(opt =>
                        !opt || !Object.prototype.hasOwnProperty.call(opt, "if") || evaluateCondition(opt.if, this.flags)
                    );

                    if (availableChoices.length > 0) {
                        let picked = availableChoices[0];
                        if (typeof chooseFn === "function") {
                            const selection = await chooseFn(step.prompt ?? "Choose:", availableChoices, this.flags);
                            if (typeof selection === "number" && availableChoices[selection]) {
                                picked = availableChoices[selection];
                            } else if (selection && availableChoices.includes(selection)) {
                                picked = selection;
                            }
                        }

                        log.push({
                            type: "choice",
                            prompt: step.prompt ?? null,
                            selected: picked.text ?? "",
                        });

                        if (Array.isArray(picked.then)) {
                            for (const subStep of picked.then) {
                                if (!subStep || typeof subStep !== "object") continue;
                                if (typeof subStep.text === "string") {
                                    log.push({
                                        type: "line",
                                        speaker: subStep.speaker ?? null,
                                        expr: subStep.expr ?? null,
                                        text: subStep.text,
                                    });
                                }
                                if (subStep.set && typeof subStep.set === "object") {
                                    Object.assign(this.flags, subStep.set);
                                }
                            }
                        }

                        if (picked.goto) {
                            nextSceneId = picked.goto;
                            break;
                        }
                    }
                }

                if (step.goto) {
                    nextSceneId = step.goto;
                    break;
                }

                if (step.end) {
                    ended = step.end;
                    break;
                }
            }

            if (ended) {
                return { ended, flags: { ...this.flags }, log };
            }

            sceneId = nextSceneId;
        }

        return { ended: "completed", flags: { ...this.flags }, log };
    }
}

export const DialogueSystem = {
    activeBox: null,
    runner: new SceneRunner(Scenes),

    init() {
        if (typeof document === "undefined") return null;
        const existing = document.getElementById("dialogueBox");
        if (!existing) {
            this.activeBox = document.createElement("div");
            this.activeBox.id = "dialogueBox";
            this.activeBox.style.cssText = `
                position: absolute; bottom: 20px; left: 20px; right: 20px;
                background: rgba(0, 0, 0, 0.88); color: #fff; padding: 18px;
                font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                border: 2px solid #4ea8de; border-radius: 6px; z-index: 100;
                box-shadow: 0 4px 12px rgba(0,0,0,0.5); display: none;
            `;
            document.body.appendChild(this.activeBox);
        } else {
            this.activeBox = existing;
        }
        return this.activeBox;
    },

    showLine(speaker, text) {
        if (!this.activeBox) this.init();
        if (!this.activeBox) return;

        const safeText = typeof text === "string" && text.trim() ? escapeHtml(text) : "...";
        const speakerHtml = speaker
            ? `<strong style="color: #4ea8de; font-size: 1.1em;">${escapeHtml(speaker)}:</strong> `
            : "";

        this.activeBox.innerHTML = `${speakerHtml}${safeText}`;
        this.activeBox.style.display = "block";
    },

    showAliceQuote(textKey) {
        if (!this.activeBox) this.init();
        if (!this.activeBox) return;

        const quotes = {
            level_40: `"Careful... as we get stronger, so do they. The 'Digital World' is reacting to us getting stronger... how did my dad program this?"`,
            condensed: `"The world feels condensed... these boundaries are keeping something out, or keeping us locked in."`,
        };

        const message = Object.prototype.hasOwnProperty.call(quotes, textKey)
            ? quotes[textKey]
            : `"I'm still figuring out what all of this means."`;

        this.activeBox.innerHTML = `<strong style="color: #4ea8de; font-size: 1.1em;">Alice:</strong> ${escapeHtml(message)}`;
        this.activeBox.style.display = "block";
    },

    getConditionalScript(benchedCodename, activeCodename, category = "benchedSaving") {
        const characterPool = RescueDialogue[benchedCodename];
        if (!characterPool || typeof characterPool !== "object") {
            return "Let's Move!";
        }

        if (
            category === "benchedSaving" &&
            characterPool.specificSaving &&
            typeof characterPool.specificSaving[activeCodename] === "string" &&
            characterPool.specificSaving[activeCodename].trim()
        ) {
            if (Math.random() < 0.5) {
                return characterPool.specificSaving[activeCodename];
            }
        }

        const candidatePool = characterPool[category];
        const linePool = Array.isArray(candidatePool) && candidatePool.length > 0
            ? candidatePool
            : (Array.isArray(characterPool.benchedSaving) ? characterPool.benchedSaving : []);

        if (linePool.length === 0) {
            return "Let's Move!";
        }

        const randomIndex = Math.floor(Math.random() * linePool.length);
        return linePool[randomIndex] ?? "Let's Move!";
    },

    getRetryLine() {
        const idx = Math.floor(Math.random() * RetryDialogue.length);
        return RetryDialogue[idx] ?? "I won't mess up this time.";
    },

    getDungeonEntryLine() {
        const idx = Math.floor(Math.random() * DungeonEntryDialogue.length);
        return DungeonEntryDialogue[idx] ?? "Let's do this!";
    },

    unlockRecipeNotification(recipeName) {
        const notice = this.runner.unlockRecipe(recipeName);
        if (notice) {
            this.showLine(null, notice);
        }
        return notice;
    },

    async playScene(startSceneId, chooseFn = null) {
        return this.runner.runScene(startSceneId, chooseFn);
    },

    hide() {
        if (this.activeBox) {
            this.activeBox.style.display = "none";
        }
    },
};
