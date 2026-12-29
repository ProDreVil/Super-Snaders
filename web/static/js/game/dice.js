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

const firstDie = document.querySelector("#dice-slots .inventory-item");

if (firstDie) {
    const rollButton = firstDie.querySelector(".die-roll");
    const shakeButton = firstDie.querySelector(".inventory-actions button:first-child");
    const resultDisplay = firstDie.querySelector(".die-value b");

    async function updateDiceStatus() {
        try {
            const response = await fetch("/api/dice/status");
            const status = await response.json();

            if (!response.ok) {
                throw new Error(status.error || "Failed to get dice status");
            }

            shakeButton.disabled = !status.can_shake;
            rollButton.disabled = !status.can_roll;
        } catch (error) {
            console.error("Dice status error:", error);
        }
    }

    updateDiceStatus();

    rollButton.addEventListener("click", async () => {
        rollButton.disabled = true;

        try {
            const result = await requestDice("roll");
            resultDisplay.textContent = result.last_roll;
        } catch (error) {
            console.error("Dice roll error:", error);
        } finally {
            await updateDiceStatus();
        }
    });

    shakeButton.addEventListener("click", async () => {
        shakeButton.disabled = true;

        try {
            let result = await requestDice("shake");

            if (result.confirmation_required) {
                if (!window.confirm("Shake this die while reserving enough Mana for a roll?")) {
                    return;
                }

                result = await requestDice("shake", true);
            }
        } catch (error) {
            console.error("Dice shake error:", error);
        } finally {
            await updateDiceStatus();
        }
    });
}