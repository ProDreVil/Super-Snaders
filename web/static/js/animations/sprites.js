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
    const centerX = viewportRect.width / 2;
    const centerY = viewportRect.height / 2;

    const directions = ["left", "right", "up", "down"];

    Object.keys(playerPositions).forEach(playerId => {
        const sprite = document.getElementById(playerId);
        const indicator = indicators.querySelector(
            `[data-player="${playerId}"]`
        );

        if (!sprite || !indicator) return;

        const spriteRect = sprite.getBoundingClientRect();

        const outside =
            spriteRect.right <= viewportRect.left ||
            spriteRect.left >= viewportRect.right ||
            spriteRect.bottom <= viewportRect.top ||
            spriteRect.top >= viewportRect.bottom;

        if (!outside) {
            indicator.style.visibility = "hidden";
            return;
        }

        const targetX = spriteRect.left + spriteRect.width / 2 - viewportRect.left;
        const targetY = spriteRect.top + spriteRect.height / 2 - viewportRect.top;

        const dx = targetX - centerX;
        const dy = targetY - centerY;

        const halfWidth = centerX - indicator.offsetWidth / 2 - 4;
        const halfHeight = centerY - indicator.offsetHeight / 2 - 4;

        const tx = dx === 0 ? Infinity : halfWidth / Math.abs(dx);
        const ty = dy === 0 ? Infinity : halfHeight / Math.abs(dy);

        const horizontal = tx < ty;
        const scale = Math.min(tx, ty);

        const x = centerX + dx * scale;
        const y = centerY + dy * scale;

        indicator.style.left = `${x}px`;
        indicator.style.top = `${y}px`;
        indicator.style.visibility = "visible";

        directions.forEach(direction =>
            indicator.classList.remove(`point-${direction}`)
        );

        const direction = horizontal
            ? (dx < 0 ? "left" : "right")
            : (dy < 0 ? "up" : "down");

        indicator.classList.add(`point-${direction}`);
    });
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

function queueMovement(playerId, path, onStep) {
    movementQueue = movementQueue
        .then(() => moveSprite(playerId, path, onStep))
        .catch(error => console.error("Animation error:", error));

    return movementQueue;
}

async function moveSprite(playerId, path, onStep) {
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

        const duration = minDuration +
            (maxDuration - minDuration) * Math.exp(-acceleration * i);

        const tileRect = tile.getBoundingClientRect();
        const layerRect = layer.getBoundingClientRect();

        const x = tileRect.left + tileRect.width / 2 - layerRect.left;
        const y = tileRect.top + tileRect.height / 2 - layerRect.top;

        sprite.style.transitionDuration = `${duration}ms`;
        rotation.style.animationDuration = `${duration}ms`;

        rotation.classList.remove("animate");
        onStep?.(path.length - i - 1);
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

        await animation.finished;

        sprite.style.left = `${x}px`;
        sprite.style.top = `${y}px`;

        animation.cancel();

        updatePlayerIndicators();

        finalTile = nextTile;
        rotation.classList.remove("animate");
    }

    playerPositions[playerId] = finalTile;
    updateTileFormation(finalTile);
    updatePlayerIndicators();
}