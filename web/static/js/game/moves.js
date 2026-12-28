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

        await moveSprite(playerId, result.path);

        return result;
    } catch (error) {
        console.error("Movement error:", error);
    }
}

movePlayer("player-1", 3);