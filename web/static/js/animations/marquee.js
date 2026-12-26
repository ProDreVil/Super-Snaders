// INVENTORY MARQUEE

function updateInventoryLabels() {
    document.querySelectorAll(".inventory-label").forEach(label => {
        const track = label.querySelector(".inventory-label-track");
        const original = track?.querySelector("span");

        if (!track || !original) return;

        const textHeight = original.getBoundingClientRect().height;
        const containerHeight = label.clientHeight;

        const key = `${textHeight}:${containerHeight}`;
        if (track.dataset.measured === key) return;
        track.dataset.measured = key;

        track.classList.remove("is-overflowing");
        track.replaceChildren(original);

        if (textHeight <= containerHeight + 1) return;

        const duplicate = original.cloneNode(true);
        duplicate.setAttribute("aria-hidden", "true");
        track.appendChild(duplicate);
        track.classList.add("is-overflowing");

        const distance =
            duplicate.getBoundingClientRect().top -
            original.getBoundingClientRect().top;

        track.style.setProperty("--marquee-distance", `${distance}px`);
        track.style.setProperty("--marquee-duration", `${distance / 12}s`);
    });
}

updateInventoryLabels();
window.addEventListener("resize", updateInventoryLabels);
document.fonts.ready.then(updateInventoryLabels);