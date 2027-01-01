const statState = {
    playerKey: null,
    direction: 1,
    needsFresh: true,
    transition: null,
    panelReady: false
};

const pendingStatEvents = {};
const previousCashValues = {};
const processingStatEvents = {};

let updateSeq = 0;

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

function statValueText(value, definition) {
    const format = number => Number(Number(number).toFixed(2));

    if (typeof value === "object" && value !== null) {
        return `${format(value.current)}/${format(value.maximum)}`;
    }

    const pointValue = definition?.point_value || "";
    const numericValue = Number(value);

    if (!Number.isFinite(numericValue)) {
        return value;
    }

    if (pointValue.endsWith("%")) {
        return `${format(numericValue * 100)}%`;
    }

    if (pointValue.endsWith("x")) {
        return `${format(numericValue)}x`;
    }

    return format(numericValue);
}

function formatStatHTML(value) {
    const match = String(value).match(/^(-?\d+)(\.\d+)?(.*)$/);

    if (!match) return value;

    return `${match[1]}<span class="stat-decimal">${match[2] || ""}</span>${match[3]}`;
}

function statTypeOf(element) {
    if (element.classList.contains("stat")) return "resource";
    if (element.classList.contains("quick-access-stat")) return "quick-access";
    return "unlocked";
}

function animateIncomingCash(event) {
    if (!event || !window.StatAnim) return;

    const element = [...document.querySelectorAll("[data-stat]")]
        .find(el => el.dataset.stat === "Cash");

    if (!element) return;

    const pointValue = element.dataset.pointValue || "";

    StatAnim.prepare(element, event.old_value, pointValue);

    element.dataset.statValue = statValueText(
        event.new_value,
        { point_value: pointValue }
    );

    return StatAnim.update(
        element,
        statTypeOf(element),
        event.new_value,
        pointValue
    );
}

async function playStatChange(event) {
    const element = [...document.querySelectorAll("[data-stat]")]
        .find(element => element.dataset.stat === event.stat);

    if (!element || !window.StatAnim) return;

    const pointValue = element.dataset.pointValue || "";
    const definition = { point_value: pointValue };

    StatAnim.prepare(element, event.old_value, pointValue);

    element.dataset.statValue = statValueText(event.new_value, definition);

    await StatAnim.update(
        element,
        statTypeOf(element),
        event.new_value,
        pointValue
    );
}

async function animateStatChange(event) {
    // Traversal-related events retain their independent animations.
    const independent =
        event.traversal_tile !== undefined ||
        event.backtrack_tile !== undefined ||
        event.backtrack_refund;

    if (independent) {
        return playStatChange(event);
    }

    const playerKey = String(event.player);

    if (!pendingStatEvents[playerKey]) {
        pendingStatEvents[playerKey] = [];
    }

    pendingStatEvents[playerKey].push(event);

    // Only process events for the player currently displayed.
    if (statState.panelReady && statState.playerKey === playerKey) {
        return playPendingStatEvents(playerKey);
    }
}

async function playPendingStatEvents(playerKey) {
    if (processingStatEvents[playerKey]) {
        await processingStatEvents[playerKey];

        const pending = pendingStatEvents[playerKey];

        if (
            pending?.length &&
            statState.panelReady &&
            statState.playerKey === playerKey
        ) {
            return playPendingStatEvents(playerKey);
        }

        return;
    }

    const processing = (async () => {
        while (
            pendingStatEvents[playerKey]?.length &&
            statState.panelReady &&
            statState.playerKey === playerKey
        ) {
            const event = pendingStatEvents[playerKey].shift();
            await playStatChange(event);
        }
    })();

    processingStatEvents[playerKey] = processing;

    try {
        await processing;
    } finally {
        if (processingStatEvents[playerKey] === processing) {
            delete processingStatEvents[playerKey];
        }
    }

    if (
        pendingStatEvents[playerKey]?.length &&
        statState.panelReady &&
        statState.playerKey === playerKey
    ) {
        return playPendingStatEvents(playerKey);
    }

    if (!pendingStatEvents[playerKey]?.length) {
        delete pendingStatEvents[playerKey];
    }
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
                <div class="stat-trail" data-stat-trail></div>
                <div class="stat-progress w-full h-full" data-stat-progress></div>
            </div>
            <p class="stat-value important" data-stat-value></p>
        `;

        const percentage = value.maximum > 0
            ? (value.current / value.maximum) * 100
            : 0;

        element.querySelector("[data-stat-progress]").style.width =
            `${Math.min(100, Math.max(0, percentage))}%`;

        element.querySelector("[data-stat-value]").innerHTML =
            formatStatHTML(`${value.current}/${value.maximum}`);

    } else if (type === "quick-access") {
        element.style.setProperty("--stat-color", `var(--${iconName}-color)`);
        element.className = "quick-access-stat flex-row flex-centered";
        element.innerHTML = `
            <img src="../../../assets/images/emblems/stats/${iconName}-icon.png" class="stat-icon">
            <p class="stat-value"></p>
        `;

        element.querySelector(".stat-value").innerHTML =
            formatStatHTML(statValueText(value, definition));

    } else {
        element.className = "unlocked-stat flex-centered";
        element.innerHTML = `
            <img src="../../../assets/images/emblems/stats/${iconName}-icon.png" class="stat-icon">
            <p class="stat-value"></p>
            <p class="stat-name"></p>
        `;

        element.querySelector(".stat-value").innerHTML =
            formatStatHTML(statValueText(value, definition));

        element.querySelector(".stat-name").textContent =
            definition.abbreviation || name;
    }

    element.dataset.stat = name;
    element.dataset.pointValue = definition.point_value || "";
    element.dataset.statValue = statValueText(value, definition);
    element.dataset.statDescription = JSON.stringify(definition.description_data || {});

    if (type === "quick-access" || type === "unlocked") {
        element.addEventListener("dblclick", () => {
            toggleQuickAccess(name);
        });
    }

    return element;
}

async function refreshStatElement(element, definition, stat, type) {
    const value = stat.value;

    element.dataset.statValue = statValueText(value, definition);

    if (definition) {
        element.dataset.statDescription = JSON.stringify(definition.description_data || {});
    }

    if (window.StatAnim) {
        await StatAnim.update(
            element,
            type,
            value,
            element.dataset.pointValue || ""
        );
        return;
    }

    if (element.querySelector("[data-stat-progress]")) {
        const percentage = value.maximum > 0
            ? (value.current / value.maximum) * 100
            : 0;

        element.querySelector("[data-stat-progress]").style.width =
            `${Math.min(100, Math.max(0, percentage))}%`;
    }

    const valueElement = element.querySelector(".stat-value");

    if (valueElement) {
        valueElement.innerHTML = formatStatHTML(statValueText(value, definition));
    }
}

function syncChildren(container, elements) {
    let cursor = container.firstElementChild;

    elements.forEach(element => {
        if (element === cursor) {
            cursor = cursor.nextElementSibling;
        } else {
            container.insertBefore(element, cursor);
        }
    });

    while (cursor) {
        const next = cursor.nextElementSibling;
        cursor.remove();
        cursor = next;
    }
}

async function syncStatGroup(container, entries, fresh, group) {
    const existing = new Map(
        [...container.children].map(child => [child.dataset.stat, child])
    );

    const desired = [];
    const created = [];
    const updates = [];
    const entrances = [];

    entries.forEach((entry, index) => {
        let element = fresh ? null : existing.get(entry.name);

        if (element) {
            updates.push(
                refreshStatElement(element, entry.definition, entry.stat, entry.type)
            );
        } else {
            element = createStatElement(entry.name, entry.definition, entry.stat, entry.type);
            created.push({ element, entry, index });
        }

        desired.push(element);
    });

    await Promise.all(updates);

    syncChildren(container, desired);

    created.forEach(({ element, entry, index }) => {
        if (window.StatAnim) {
            entrances.push(
                StatAnim.enter(
                    element,
                    entry.type,
                    entry.stat.value,
                    { fresh, group, index },
                    element.dataset.pointValue || ""
                )
            );
        }
    });

    await Promise.all(entrances);
}

function playerDirection(previousKey, key, players) {
    const keys = Array.isArray(players)
        ? players.map((_, index) => String(index))
        : Object.keys(players);

    const from = keys.indexOf(previousKey);
    const to = keys.indexOf(key);

    if (from < 0 || to < 0) return 1;

    const count = keys.length;
    const forward = (to - from + count) % count;

    return forward <= count / 2 ? 1 : -1;
}

async function updatePlayerStats() {
    const seq = ++updateSeq;

    window.actionsPanel?.setStatusTransitionDisabled(true);

    try {
        const [game, definitions] = await Promise.all([
            fetchGameStatus(),
            fetchStatDefinitions()
        ]);

        if (!game || !definitions || seq !== updateSeq) return;

        const activePlayer = game.players[game.active_player];
        if (!activePlayer) return;

        const area = document.querySelector(".stats-area");
        const key = String(game.active_player);

        const switching = statState.playerKey !== key;

        if (switching && statState.playerKey !== null) {
            await playPendingStatEvents(statState.playerKey);

            if (seq !== updateSeq) return;
        }

        statState.panelReady = false;

        if (switching) {
            const hadPlayer = statState.playerKey !== null;

            statState.direction = playerDirection(
                statState.playerKey,
                key,
                game.players
            );
            statState.needsFresh = true;

            if (hadPlayer && window.StatAnim) {
                statState.transition = StatAnim.leave(area, {
                    direction: statState.direction
                });
            }
        }

        const pending = statState.transition;

        if (pending) {
            await pending;

            if (statState.transition === pending) {
                statState.transition = null;
            }

            if (seq !== updateSeq) return;
        }

        const fresh = statState.needsFresh;
        statState.needsFresh = false;

        await renderStats(activePlayer, definitions, fresh);

        if (fresh && window.StatAnim) {
            await StatAnim.enterArea(area, {
                direction: statState.direction
            });
        }

        statState.playerKey = key;
        statState.panelReady = true;

        await playPendingStatEvents(key);

    } finally {
        if (seq === updateSeq) {
            window.actionsPanel?.setStatusTransitionDisabled(false);
        }
    }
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

    if (statState.transition) return;

    const activePlayer = game.players[game.active_player];
    if (!activePlayer) return;

    const stat = activePlayer.stats[statName];
    if (!stat) return;

    const element = [...document.querySelectorAll("[data-stat]")]
        .find(element => element.dataset.stat === statName);

    if (!element) return;

    await refreshStatElement(element, null, stat, statTypeOf(element));
}

async function renderStats(activePlayer, definitions, fresh) {
    const displayableStats = filterDisplayableStats(definitions);

    const resourceContainer = document.querySelector(".resource-stats");
    const quickAccessContainer = document.querySelector(".quick-access-stats");
    const unlockedContainer = document.querySelector(".unlocked-stats");

    if (fresh) {
        resourceContainer.innerHTML = "";
        quickAccessContainer.innerHTML = "";
        unlockedContainer.innerHTML = "";
    }

    const resourceOrder = ["Health", "Mana", "Experience"];
    const resourceEntries = [];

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
            resourceEntries.push({ name, definition, stat, type: "resource" });
        }
    });

    await syncStatGroup(resourceContainer, resourceEntries, fresh, 0);

    const count = activePlayer.quick_access.length;
    quickAccessContainer.style.justifyContent =
        count === 1 ? "center" :
        count === 2 ? "space-evenly" :
        "space-between";

    const quickAccessEntries = [];

    activePlayer.quick_access.forEach(name => {
        const definition = definitions[name];
        const stat = activePlayer.stats[name];

        if (!definition || !stat) return;

        quickAccessEntries.push({ name, definition, stat, type: "quick-access" });
    });

    await syncStatGroup(quickAccessContainer, quickAccessEntries, fresh, 1);

    const resourceNames = new Set(resourceOrder);
    const quickAccessNames = new Set(activePlayer.quick_access);

    const unlockedEntries = [];

    displayableStats
        .filter(([name]) =>
            activePlayer.unlocked_stats.includes(name) &&
            !resourceNames.has(name) &&
            !quickAccessNames.has(name)
        )
        .forEach(([name, definition]) => {
            const stat = activePlayer.stats[name];
            if (!stat) return;

            unlockedEntries.push({ name, definition, stat, type: "unlocked" });
        });

    await syncStatGroup(unlockedContainer, unlockedEntries, fresh, 2);
}

window.AnimationSequence.register("player_transition", async event => {
    await updatePlayerStats();

    if (event?.transition_cash) {
        await animateIncomingCash(event.transition_cash);
    }
});

window.animateStatChange = animateStatChange;

updatePlayerStats();