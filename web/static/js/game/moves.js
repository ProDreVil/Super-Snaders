async function requestMovement(playerId, movement) {
    const response = await fetch("/api/traverse", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            player: playerId,
            movement: movement
        })
    });

    const result = await response.json();

    if (!response.ok) {
        throw new Error(result.error || "Movement request failed");
    }

    return result;
}

async function movePlayer(playerId, movement) {
    try {
        const result = await requestMovement(playerId, movement);

        if (result.path.length > 0) {
            await queueMovement(playerId, result.path);
        }

        return result;
    } catch (error) {
        console.error("Movement error:", error);
        throw error;
    }
}

async function goPlayer() {
    const button = document.querySelector(".action-go");
    const counter = document.getElementById("move-counter");

    button.disabled = true;

    try {
        const response = await fetch("/api/go", {
            method: "POST"
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Movement failed");
        }

        counter.textContent = result.move_counter;

        if (result.path.length > 0) {
            await queueMovement(
                result.player,
                result.path,
                remaining => counter.textContent = remaining
            );
        }

        counter.textContent = "0";

    } catch (error) {
        console.error("Go error:", error);
    } finally {
        button.disabled = false;
    }
}

document.querySelector(".action-go").addEventListener("click", goPlayer);