async function fetchGameStatus() {
    try {
        const response = await fetch("/api/game/status");
        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Failed to fetch game status");
        }

        return result;
    } catch (error) {
        console.error("Game status error:", error);
        return null;
    }
}

async function fetchStatDefinitions() {
    try {
        const response = await fetch("/api/stats/definitions");
        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Failed to fetch stat definitions");
        }

        return result;
    } catch (error) {
        console.error("Stat definitions error:", error);
        return null;
    }
}

function filterDisplayableStats(definitions) {
    const displayableCategories = ["PRIMARY", "SECONDARY", "TERTIARY"];

    return Object.entries(definitions).filter(
        ([name, definition]) => displayableCategories.includes(definition.category)
    );
}

async function updatePlayerStats() {
    const game = await fetchGameStatus();
    const definitions = await fetchStatDefinitions();

    if (!game || !definitions) return;

    const activePlayer = game.players[game.active_player];
    if (!activePlayer) return;

    const displayableStats = filterDisplayableStats(definitions);

    const unlockedStats = displayableStats.filter(
        ([name]) => activePlayer.unlocked_stats.includes(name)
    );

    document.querySelectorAll("[data-stat]").forEach(element => {
        const statName = element.dataset.stat;
        const stat = activePlayer.stats[statName];

        if (!stat) return;

        const value = stat.value;
        const valueElement = element.querySelector("[data-stat-value]");
        const progressElement = element.querySelector("[data-stat-progress]");

        if (valueElement) {
            if (typeof value === "object") {
                valueElement.textContent = `${value.current}/${value.maximum}`;
            } else {
                valueElement.textContent = value;
            }
        }

        if (progressElement && typeof value === "object") {
            const percentage = value.maximum > 0
                ? (value.current / value.maximum) * 100
                : 0;

            progressElement.style.width = `${Math.min(100, Math.max(0, percentage))}%`;
        }
    });
}

updatePlayerStats();
console.log(unlockedStats);