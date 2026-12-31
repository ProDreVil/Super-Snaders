
const testSequence = window.AnimationSequence;

testSequence.register("test", async (data) => {
    console.log(`Starting: ${data.name}`);

    await new Promise(resolve => setTimeout(resolve, 1000));

    console.log(`Finished: ${data.name}`);
});

testSequence.add("test", { name: "First" });
testSequence.add("test", { name: "Second" });

console.log("Playing:", testSequence.isQueuePlaying());
console.log("Pending:", testSequence.pendingCount());

testSequence.play();

console.log("Playing:", testSequence.isQueuePlaying());
console.log("Pending:", testSequence.pendingCount());

try {
    testSequence.add("test", { name: "Duplicate Test" }, "test-id");
    testSequence.add("test", { name: "Duplicate Test" }, "test-id");
} catch (error) {
    console.error(error.message);
}


// MOVES DEBUG

window.logMovesDebug = async function () {
    try {
        const response = await fetch("/api/game/status");
        const game = await response.json();

        if (!response.ok) {
            throw new Error(game.error || "Failed to fetch game status");
        }

        const player = game.players[game.active_player];
        const backendValue = player.stats.Moves.value;

        const element = document.querySelector('[data-stat="Moves"]');

        if (!element) {
            console.warn("Moves element not found.");
            return;
        }

        const frontendValue =
            element.querySelector(".stat-value")?.textContent;

        const tooltipValue = element.dataset.statValue;

        const visibleTooltipValue =
            document.getElementById("stat-tooltip-value")?.textContent;

        console.log("========== MOVES DEBUG ==========");
        console.log("Active player:", game.active_player);
        console.log("Backend value:", backendValue);
        console.log("Frontend display:", frontendValue);
        console.log("Tooltip source:", tooltipValue);
        console.log("Visible tooltip:", visibleTooltipValue);
        console.log("=================================");

    } catch (error) {
        console.error("Moves debug error:", error);
    }
};


window.startMovesTracking = function (backendValue) {
    const element = document.querySelector('[data-stat="Moves"]');

    if (!element) {
        console.warn("Moves element not found.");
        return;
    }

    console.log("========== MOVES TRACKING START ==========");
    console.log("Backend value:", backendValue);

    const interval = setInterval(() => {
        const frontend = element.querySelector(".stat-value")?.textContent;
        const tooltip = element.dataset.statValue;

        console.log({
            frontend,
            tooltip
        });
    }, 50);

    return function stopTracking() {
        clearInterval(interval);

        console.log("========== MOVES TRACKING END ==========");
        console.log("Final frontend:", element.querySelector(".stat-value")?.textContent);
        console.log("Final tooltip:", element.dataset.statValue);
    };
};
