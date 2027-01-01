async function requestDice(action, confirmed = false) {
    const response = await fetch("/api/dice", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ action, confirmed })
    });

    const result = await response.json();

    if (!response.ok) {
        throw new Error(result.error || "Dice action failed");
    }

    return result;
}

const firstDie = document.querySelector("#dice-slots .action-item");

if (firstDie) {
    const rollButton = firstDie.querySelector(".die-roll");
    const shakeButton = firstDie.querySelector(".action-sub-area button:first-child");
    const shakeCostDisplay = firstDie.querySelector(".action-cost-s");
    const rollCostDisplay = firstDie.querySelector(".action-cost-r");
    const resultDisplay = firstDie.querySelector(".die-value b");
    const diePip = firstDie.querySelector(".die-pip");
    const infoButton = firstDie.querySelector(".action-info");
    const oddsTooltip = document.querySelector("#dice-odds-tooltip");
    const oddsContent = document.querySelector("#dice-odds-content");
    let currentOdds = {};
    let diceStatusLoaded = false;
    let currentFaceImages = {};
    let currentDieImage = "";
    let currentTopFace = null;
    let busy = false;

    const faceCss = face => `url("/assets/images/build/dice/${currentFaceImages[face]}-pip.png")`;
    const faceList = () => [...new Set(Object.values(currentFaceImages))]
        .map(name => `url("/assets/images/build/dice/${name}-pip.png")`);

    function preloadFaces() {
        new Set(Object.values(currentFaceImages)).forEach(name => {
            new Image().src = `/assets/images/build/dice/${name}-pip.png`;
        });
    }

    function applyButtons(status) {
        if (!status) return;
        shakeButton.disabled = !status.can_shake;
        rollButton.disabled = !status.can_roll;
    }

    async function updateDiceStatus(updateFace = false, holdButtons = false) {
        try {
            const response = await fetch("/api/dice/status");
            const status = await response.json();

            if (!response.ok) {
                throw new Error(status.error || "Failed to get dice status");
            }

            if (!holdButtons) applyButtons(status);
            shakeCostDisplay.textContent = status.shake_cost;
            rollCostDisplay.textContent = status.roll_cost;
            currentFaceImages = status.face_images;
            currentOdds = status.odds;
            currentTopFace = status.top_face;
            diceStatusLoaded = true;
            preloadFaces();

            const dieSlug = status.name
                .toLowerCase()
                .replace(/'/g, "")
                .replace(/\s+/g, "-");
            currentDieImage = `${dieSlug}-flat.png`;

            if (updateFace) {
                resultDisplay.textContent = "–";
                diePip.style.setProperty(
                    "--pip-image",
                    `url("/assets/images/build/dice/${currentFaceImages[status.top_face]}-pip.png")`
                );
            }

            return status;
        } catch (error) {
            console.error("Dice status error:", error);
            return null;
        }
    }

    window.updateDiceStatus = updateDiceStatus;

    function renderDiceOdds() {
        oddsContent.innerHTML = "";

        const rankedFaces = Object.entries(currentOdds).sort((a, b) => Number(b[1]) - Number(a[1]));
        const faceRanks = {};
        rankedFaces.forEach(([face, odds], index) => {
            const previous = rankedFaces[index - 1];
            faceRanks[face] = previous && Number(previous[1]) === Number(odds)
                ? faceRanks[previous[0]]
                : index + 1;
        });

        Object.entries(currentOdds)
            .sort(([a], [b]) => Number(a) - Number(b))
            .forEach(([face, odds]) => {
                const row = document.createElement("div");
                row.className = "dice-odds-row flex-row items-center";
                row.innerHTML = `
                    <span class="dice-odds-rank text-muted">#${faceRanks[face]}</span>
                    <div class="dice-odds-face relative flex-shrink-0">
                        <img class="dice-odds-flat w-full h-full" src="/assets/images/build/dice/${currentDieImage}" alt="">
                        <span
                            class="dice-odds-pip absolute"
                            style="--pip-image: url('/assets/images/build/dice/${currentFaceImages[face]}-pip.png')"
                            role="img"
                            aria-label="Face ${face}"
                        ></span>
                    </div>
                    <span class="dice-odds-value">
                        <span class="odds-whole">${Math.floor(odds)}</span>
                        <span class="odds-decimal">${(odds % 1).toFixed(2).slice(1)}%</span>
                    </span>
                `;
                oddsContent.appendChild(row);
            });
    }

    let oddsTooltipTimeout = null;

    function positionOddsTooltip(event) {
        oddsTooltip.style.left = `${event.clientX + 6}px`;
        oddsTooltip.style.top = `${event.clientY - oddsTooltip.offsetHeight - 6}px`;
    }

    infoButton.addEventListener("mouseenter", (event) => {
        if (!diceStatusLoaded) return;

        clearTimeout(oddsTooltipTimeout);

        oddsTooltipTimeout = setTimeout(() => {
            renderDiceOdds();

            oddsTooltip.hidden = false;
            positionOddsTooltip(event);
            oddsTooltip.style.opacity = "0";

            requestAnimationFrame(() => {
                oddsTooltip.style.opacity = "1";
            });
        }, 200);
    });

    infoButton.addEventListener("mousemove", positionOddsTooltip);

    infoButton.addEventListener("mouseleave", () => {
        clearTimeout(oddsTooltipTimeout);

        oddsTooltip.style.opacity = "0";

        setTimeout(() => {
            oddsTooltip.hidden = true;
        }, 150);
    });

    updateDiceStatus(true);

    /* ---------- SHAKE ----------
       The animation starts on click and the server answers in parallel.
       run.land() waits for the rattle to finish, then pops onto the new top face. */
    shakeButton.addEventListener("click", async () => {
        if (busy) return;
        busy = true;
        shakeButton.disabled = true;
        rollButton.disabled = true;

        let run = DiceAnim.play("shake", firstDie, { faces: faceList() });

        try {
            let result = await requestDice("shake");
            updateStat("Mana");

            if (result.confirmation_required) {
                run.cancel();

                if (!window.confirm("Shake this die while reserving enough Mana for a roll?")) {
                    return;
                }

                run = DiceAnim.play("shake", firstDie, { faces: faceList() });
                result = await requestDice("shake", true);
                updateStat("Mana");
            }
        } catch (error) {
            console.error("Dice shake error:", error);
            run.cancel();
        } finally {
            const status = await updateDiceStatus(false, true);

            if (run.active && status) {
                await run.land(faceCss(status.top_face), () => {
                    resultDisplay.textContent = "-";
                });
            }

            applyButtons(status);
            busy = false;
        }
    });

    /* ---------- ROLL ----------
       Hops and spins while the server decides, then lands on the real result. */
    rollButton.addEventListener("click", async () => {
        if (busy) return;
        busy = true;
        shakeButton.disabled = true;
        rollButton.disabled = true;

        const run = DiceAnim.play("roll", firstDie, { faces: faceList() });
        let result = null;

        try {
            result = await requestDice("roll");
            updateStat("Mana");
        } catch (error) {
            console.error("Dice roll error:", error);
            run.cancel();
        } finally {
            const status = await updateDiceStatus(false, true);

            if (result) {
                const originalRoll = result.original_roll;

                const show = () => {
                    resultDisplay.textContent = result.last_roll;
                };

                if (run.active) {
                    await run.land(faceCss(originalRoll), show);
                } else {
                    show();
                    diePip.style.setProperty("--pip-image", faceCss(originalRoll));
                }
            }

            applyButtons(status);
            busy = false;
        }
    });
}