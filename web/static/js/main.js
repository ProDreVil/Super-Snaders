
// =========================================================
// STAT ANIMATION DEBUG HARNESS
// =========================================================

const debugSequence = window.AnimationSequence;
const debugEvents = [];
const originalAdd = debugSequence.add;

debugSequence.add = function(type, data = {}, id = null) {
    if (type === "stat_change") {
        debugEvents.push(data);

        console.log("[DEBUG] Stat event captured:", {
            ...data
        });
    }

    return originalAdd.call(this, type, data, id);
};

window.statDebug = {
    events: debugEvents,

    latest() {
        const event = debugEvents.at(-1);

        console.log("Latest stat event:", event);
        return event;
    },

    inspect() {
        console.log("Captured events:", debugEvents);
        console.log("debugSequence state:", debugSequence.getState());

        console.log("Registered animation test:", {
            animateStatChange: typeof window.animateStatChange,
            animationdebugSequence: typeof debugSequence,
            statElements: document.querySelectorAll("[data-stat]").length
        });
    },

    testHandler() {
        debugSequence.register("stat_debug_test", async event => {
            console.log("[DEBUG] Handler executed:", event);
        });

        debugSequence.add("stat_debug_test", {
            message: "Handler registration works!"
        });

        return debugSequence.play();
    },

    clear() {
        debugEvents.length = 0;
        console.log("Debug events cleared.");
    }
};

console.log("Stat Debug Harness ready.");
console.log("Commands: statDebug.inspect(), statDebug.latest()");
