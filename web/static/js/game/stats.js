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

function createStatElement(name, definition, stat, type) {
    const element = document.createElement("div");
    const iconName = name.toLowerCase().replace(/\s+/g, "-");
    const value = stat.value;

    if (type === "resource") {
        element.style.setProperty("--stat-color", `var(--${iconName}-color)`);
        element.className = `stat ${iconName}`;
        element.innerHTML = `
            <img src="../../../assets/images/emblems/stats/${iconName}-icon.png" class="stat-icon">
            <div class="stat-bar flex-1 relative">
                <div class="stat-progress w-full h-full" data-stat-progress></div>
            </div>
            <p class="stat-value important" data-stat-value></p>
        `;

        const percentage = value.maximum > 0
            ? (value.current / value.maximum) * 100
            : 0;

        element.querySelector("[data-stat-progress]").style.width =
            `${Math.min(100, Math.max(0, percentage))}%`;

        element.querySelector("[data-stat-value]").textContent =
            `${value.current}/${value.maximum}`;

    } else if (type === "quick-access") {
        element.style.setProperty("--stat-color", `var(--${iconName}-color)`);
        element.className = "quick-access-stat flex-row flex-centered";
        element.innerHTML = `
            <img src="../../../assets/images/emblems/stats/${iconName}-icon.png" class="stat-icon">
            <p class="stat-value"></p>
        `;

        element.querySelector(".stat-value").textContent =
            typeof value === "object"
                ? `${value.current}/${value.maximum}`
                : value;

    } else {
        element.className = "unlocked-stat flex-centered";
        element.innerHTML = `
            <img src="../../../assets/images/emblems/stats/${iconName}-icon.png" class="stat-icon">
            <p class="stat-value"></p>
            <p class="stat-name"></p>
        `;

        element.querySelector(".stat-value").textContent =
            typeof value === "object"
                ? `${value.current}/${value.maximum}`
                : value;

        element.querySelector(".stat-name").textContent =
            definition.abbreviation || name;
    }

    element.dataset.stat = name;
    element.dataset.statValue = typeof value === "object"
        ? `${value.current}/${value.maximum}`
        : value;
    element.dataset.statDescription = JSON.stringify(definition.description_data || {});

    if (type === "quick-access" || type === "unlocked") {
        element.addEventListener("dblclick", () => {
            toggleQuickAccess(name);
        });
    }

    return element;
}

async function toggleQuickAccess(statName) {
    try {
        const response = await fetch("/api/stats/quick-access", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ stat: statName })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Failed to update Quick Access");
        }

        await updatePlayerStats();

    } catch (error) {
        console.error("Quick Access error:", error);
    }
}

async function updateStat(statName) {
    const start = performance.now();

    const game = await fetchGameStatus();
    console.log("Game fetch:", performance.now() - start);
    if (!game) return;

    const activePlayer = game.players[game.active_player];
    if (!activePlayer) return;

    const stat = activePlayer.stats[statName];

    if (!stat) return;

    const element = [...document.querySelectorAll("[data-stat]")]
        .find(element => element.dataset.stat === statName);

    if (!element) return;

    const value = stat.value;
    
    element.dataset.statValue = typeof value === "object"
        ? `${value.current}/${value.maximum}`
        : value;

    if (element.querySelector("[data-stat-progress]")) {
        const percentage = value.maximum > 0
            ? (value.current / value.maximum) * 100
            : 0;

        element.querySelector("[data-stat-progress]").style.width =
            `${Math.min(100, Math.max(0, percentage))}%`;

        element.querySelector("[data-stat-value]").textContent =
            `${value.current}/${value.maximum}`;
    } else {
        element.querySelector(".stat-value").textContent =
            typeof value === "object"
                ? `${value.current}/${value.maximum}`
                : value;
    }
}

async function updatePlayerStats() {
    const [game, definitions] = await Promise.all([
        fetchGameStatus(),
        fetchStatDefinitions()
    ]);

    if (!game || !definitions) return;

    const activePlayer = game.players[game.active_player];
    if (!activePlayer) return;

    const displayableStats = filterDisplayableStats(definitions);

    const resourceContainer = document.querySelector(".resource-stats");
    const resourceOrder = ["Health", "Mana", "Experience"];
    resourceContainer.innerHTML = "";

    resourceOrder.forEach(name => {
        const definition = definitions[name];
        const stat = activePlayer.stats[name];
        if (!stat) return;

        const value = stat.value;

        if (
            typeof value === "object" &&
            value !== null &&
            "current" in value &&
            "maximum" in value
        ) {
            const element = createStatElement(name, definition, stat, "resource");
            resourceContainer.appendChild(element);
        }
    });

    const quickAccessContainer = document.querySelector(".quick-access-stats");
    quickAccessContainer.innerHTML = "";

    const count = activePlayer.quick_access.length;
    quickAccessContainer.style.justifyContent =
        count === 1 ? "center" :
        count === 2 ? "space-evenly" :
        "space-between";

    activePlayer.quick_access.forEach(name => {
        const definition = definitions[name];
        const stat = activePlayer.stats[name];

        if (!definition || !stat) return;

        const element = createStatElement(name, definition, stat, "quick-access");
        quickAccessContainer.appendChild(element);
    });

    const unlockedContainer = document.querySelector(".unlocked-stats");
    unlockedContainer.innerHTML = "";

    const resourceNames = new Set(resourceOrder);
    const quickAccessNames = new Set(activePlayer.quick_access);

    const unlockedStats = displayableStats.filter(([name]) =>
        activePlayer.unlocked_stats.includes(name) &&
        !resourceNames.has(name) &&
        !quickAccessNames.has(name)
    );

    unlockedStats.forEach(([name, definition]) => {
        const stat = activePlayer.stats[name];
        if (!stat) return;

        const element = createStatElement(name, definition, stat, "unlocked");
        unlockedContainer.appendChild(element);
    });
}

updatePlayerStats();