// SPRITE ANIMATIONS

function animateSprite(sprite) {
    if (!sprite) return;

    sprite.classList.remove("animate");

    // Restart animation even if called repeatedly
    void sprite.offsetWidth;

    sprite.classList.add("animate");
}

animateSprite(document.getElementById("player-1"));


// SPRITE POSITIONING

function getFormationOffsets(playerCount) {
    const formations = {
        1: [[0, 0]],
        2: [[-0.2, 0], [0.2, 0]],
        3: [[0, -0.2], [-0.2, 0.15], [0.2, 0.15]],
        4: [
            [-0.2, -0.2], [0.2, -0.2],
            [-0.2, 0.2], [0.2, 0.2]
        ]
    };

    if (formations[playerCount]) {
        return formations[playerCount];
    }

    const columns = Math.ceil(Math.sqrt(playerCount));
    const rows = Math.ceil(playerCount / columns);

    return Array.from({ length: playerCount }, (_, i) => {
        const col = i % columns;
        const row = Math.floor(i / columns);

        return [
            (col - (columns - 1) / 2) * 0.35,
            (row - (rows - 1) / 2) * 0.35
        ];
    });
}

const sprites = [...document.querySelectorAll(".player-sprite")];

const playerPositions = Object.fromEntries(
    sprites.map(sprite => [sprite.id, 1])
);

function updatePlayerIndicators() {
    const viewport = document.querySelector(".board-scroll");
    const indicators = document.querySelector(".player-indicators");

    if (!viewport || !indicators) return;

    const viewportRect = viewport.getBoundingClientRect();
    const indicatorsRect = indicators.getBoundingClientRect();

    Object.keys(playerPositions).forEach(playerId => {
        const sprite = document.getElementById(playerId);
        const indicator = indicators.querySelector(
            `[data-player="${playerId}"]`
        );

        if (!sprite || !indicator) return;

        const spriteRect = sprite.getBoundingClientRect();

        const above = spriteRect.bottom <= viewportRect.top;
        const below = spriteRect.top >= viewportRect.bottom;

        if (!above && !below) {
            indicator.style.visibility = "hidden";
            return;
        }

        // Follow the player's horizontal position.
        const targetX =
            spriteRect.left + spriteRect.width / 2 - indicatorsRect.left;

        const margin = indicator.offsetWidth / 2 + 4;

        const x = Math.max(
            margin,
            Math.min(indicators.clientWidth - margin, targetX)
        );

        // Stay on the nearest vertical edge.
        const y = above
            ? margin
            : indicators.clientHeight - margin;

        indicator.style.left = `${x}px`;
        indicator.style.top = `${y}px`;
        indicator.style.visibility = "visible";

        indicator.classList.remove("point-up", "point-down");
        indicator.classList.add(above ? "point-up" : "point-down");
    });
}

function trackPlayerIndicators(animation) {
    let frameId;

    function update() {
        updatePlayerIndicators();

        if (
            animation.playState === "running" ||
            animation.playState === "pending"
        ) {
            frameId = requestAnimationFrame(update);
        }
    }

    frameId = requestAnimationFrame(update);

    return () => cancelAnimationFrame(frameId);
}

function positionSprite(playerId, tileNumber, offset = [0, 0]) {
    const sprite = document.getElementById(playerId);
    const tile = document.getElementById(`tile-${tileNumber}`);
    const layer = document.getElementById("player-layer");

    if (!sprite || !tile || !layer) return;

    const tileRect = tile.getBoundingClientRect();
    const layerRect = layer.getBoundingClientRect();

    const x = tileRect.left + tileRect.width / 2 - layerRect.left
        + tileRect.width * offset[0];

    const y = tileRect.top + tileRect.height / 2 - layerRect.top
        + tileRect.height * offset[1];

    sprite.style.left = `${x}px`;
    sprite.style.top = `${y}px`;
    sprite.classList.add("positioned");
}

function updateTileFormation(tileNumber) {
    const players = Object.entries(playerPositions)
        .filter(([id, position]) => position === tileNumber)
        .map(([id]) => id);

    const offsets = getFormationOffsets(players.length);

    players.forEach((playerId, index) => {
        positionSprite(playerId, tileNumber, offsets[index]);
    });
}

updateTileFormation(1);

document.querySelector(".board-grid")?.addEventListener("scroll", updatePlayerIndicators);

window.addEventListener("resize", updatePlayerIndicators);

updatePlayerIndicators();

// SPRITE TRAVERSAL

let movementQueue = Promise.resolve();

function queueMovement(playerId, path, onStep, options = {}) {
    movementQueue = movementQueue
        .then(() => moveSprite(playerId, path, onStep, options))
        .catch(error => console.error("Animation error:", error));

    return movementQueue;
}

async function moveSprite(playerId, path, onStep, options = {}) {
    if (!Array.isArray(path) || path.length === 0) return;
    
    const sprite = document.getElementById(playerId);
    const rotation = sprite?.querySelector(".player-rotation");
    const layer = document.getElementById("player-layer");
    const previousTile = playerPositions[playerId];
    let finalTile = previousTile;

    if (!sprite || !rotation || !layer) return;

    playerPositions[playerId] = null;
    updateTileFormation(previousTile);

    const maxDuration = 400;
    const minDuration = 100;
    const acceleration = 0.18;

    for (let i = 0; i < path.length; i++) {
        const nextTile = path[i];
        const tile = document.getElementById(`tile-${nextTile}`);

        if (!tile) break;

        const baseDuration = minDuration +
            (maxDuration - minDuration) * Math.exp(-acceleration * i);

        const duration = baseDuration / (options.speedMultiplier ?? 1);

        const tileRect = tile.getBoundingClientRect();
        const layerRect = layer.getBoundingClientRect();

        const x = tileRect.left + tileRect.width / 2 - layerRect.left;
        const y = tileRect.top + tileRect.height / 2 - layerRect.top;

        sprite.style.transitionDuration = `${duration}ms`;
        rotation.style.animationDuration = `${duration}ms`;

        rotation.classList.remove("animate");
        onStep?.(path.length - i - 1, i);
        void rotation.offsetWidth;
        rotation.classList.add("animate");

        const animation = sprite.animate(
            [
                { left: sprite.style.left, top: sprite.style.top },
                { left: `${x}px`, top: `${y}px` }
            ],
            {
                duration: duration,
                easing: "cubic-bezier(0.22, 1, 0.36, 1)",
                fill: "forwards"
            }
        );

        const stopTracking = trackPlayerIndicators(animation);

        await animation.finished;
        stopTracking();

        sprite.style.left = `${x}px`;
        sprite.style.top = `${y}px`;

        animation.cancel();

        updatePlayerIndicators();

        finalTile = nextTile;
        rotation.classList.remove("animate");

        options.onTile?.(nextTile, i);
    }

    playerPositions[playerId] = finalTile;
    updateTileFormation(finalTile);
    updatePlayerIndicators();
}

window.AnimationSequence.register("movement", async (event) => {
    if (event.path.length > 0) {
        await queueMovement(event.player, event.path);
    }
});