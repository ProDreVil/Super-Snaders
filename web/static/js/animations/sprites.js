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

function positionSprite(playerId, tileNumber) {
    const sprite = document.getElementById(playerId);
    const tile = document.getElementById(`tile-${tileNumber}`);
    const layer = document.getElementById("player-layer");

    if (!sprite || !tile || !layer) return;

    const tileRect = tile.getBoundingClientRect();
    const layerRect = layer.getBoundingClientRect();

    const x = tileRect.left + tileRect.width / 2 - layerRect.left;
    const y = tileRect.top + tileRect.height / 2 - layerRect.top;

    sprite.style.left = `${x}px`;
    sprite.style.top = `${y}px`;
    sprite.classList.add("positioned");
}

positionSprite("player-1", 1);

document.querySelector(".action-go").addEventListener("click", () => {
    moveSprite("player-1");
});


// SPRITE TRAVERSAL

let currentTile = 1;
let isMoving = false;

async function moveSprite(playerId) {
    if (isMoving || currentTile >= 100) return;

    const sprite = document.getElementById(playerId);
    const rotation = sprite.querySelector(".player-rotation");
    const layer = document.getElementById("player-layer");

    const nextTile = currentTile + 1;
    const tile = document.getElementById(`tile-${nextTile}`);

    if (!sprite || !rotation || !tile || !layer) return;

    isMoving = true;

    const tileRect = tile.getBoundingClientRect();
    const layerRect = layer.getBoundingClientRect();

    const x = tileRect.left + tileRect.width / 2 - layerRect.left;
    const y = tileRect.top + tileRect.height / 2 - layerRect.top;

    rotation.classList.remove("animate");
    void rotation.offsetWidth;
    rotation.classList.add("animate");

    sprite.addEventListener("transitionend", function onMoveEnd(e) {
        if (e.propertyName !== "left" && e.propertyName !== "top") return;

        sprite.removeEventListener("transitionend", onMoveEnd);

        currentTile = nextTile;
        isMoving = false;

        rotation.classList.remove("animate");
    });

    sprite.style.left = `${x}px`;
    sprite.style.top = `${y}px`;
}