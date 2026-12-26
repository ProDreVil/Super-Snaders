// SPRITE ANIMATIONS

function animateSprite(sprite) {
    if (!sprite) return;

    sprite.classList.remove("animate");

    // Restart animation even if called repeatedly
    void sprite.offsetWidth;

    sprite.classList.add("animate");
}

animateSprite(document.getElementById("player-1"));