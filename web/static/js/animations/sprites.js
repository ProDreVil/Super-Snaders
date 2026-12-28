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


// SPRITE TRAVERSAL

function waitForTransition(element, properties) {
    return new Promise(resolve => {
        const pending = new Set(properties);

        function onTransitionEnd(event) {
            if (event.target !== element) return;

            pending.delete(event.propertyName);

            if (pending.size === 0) {
                element.removeEventListener("transitionend", onTransitionEnd);
                resolve();
            }
        }

        if (pending.size === 0) {
            resolve();
            return;
        }

        element.addEventListener("transitionend", onTransitionEnd);
    });
}

let currentTile = 1;
let isMoving = false;

async function moveSprite(playerId, path) {
    if (isMoving || !Array.isArray(path) || path.length === 0) return;

    const sprite = document.getElementById(playerId);
    const rotation = sprite?.querySelector(".player-rotation");
    const layer = document.getElementById("player-layer");

    if (!sprite || !rotation || !layer) return;

    isMoving = true;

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
        void rotation.offsetWidth;
        rotation.classList.add("animate");

        const properties = [];

        if (sprite.style.left !== `${x}px`) properties.push("left");
        if (sprite.style.top !== `${y}px`) properties.push("top");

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

        currentTile = nextTile;
        rotation.classList.remove("animate");
    }

    isMoving = false;
}

// moveSprite("player-1", [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);