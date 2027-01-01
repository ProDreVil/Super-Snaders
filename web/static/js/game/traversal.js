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

async function refreshActivePlayerUI() {
    await window.updateDiceStatus(true);
}

async function skipPlayer() {
    const button = document.querySelector(".action-skip");
    window.actionsPanel.setRequestDisabled(button, true);

    try {
        const response = await fetch("/api/skip", {
            method: "POST"
        });
        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Skipping turn failed");
        }

        const events = result.game_events.filter(event =>
            !(event.type === "stat_change" &&
            event.stat === "Cash" &&
            event.player === result.next_player)
        );

        window.EventDispatcher.dispatchGameEvents(events);
        window.AnimationSequence.add("player_transition", {
            transition_cash: result.transition_cash
        });
        window.AnimationSequence.add("player_transition");
        await window.AnimationSequence.play();

        await refreshActivePlayerUI();
    } catch (error) {
        console.error("Skip error:", error);
    } finally {
        window.actionsPanel.setRequestDisabled(button, false);
    }
}

async function goPlayer() {
    const button = document.querySelector(".action-go");

    window.actionsPanel.setRequestDisabled(button, true);

    try {
        const response = await fetch("/api/go", {
            method: "POST"
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Movement failed");
        }

        console.log("GO RESPONSE:", result);
        console.log("STAT EVENTS:", result.game_events?.filter(
            event => event.type === "stat_change" && event.stat === "Moves"
        ));

        const events = result.game_events.filter(event =>
            !(event.type === "stat_change" &&
            event.stat === "Cash" &&
            event.player === result.next_player)
        );

        window.EventDispatcher.dispatchGameEvents(events, result.move_counter);
        window.AnimationSequence.add("player_transition", {
            transition_cash: result.transition_cash
        });
        await window.AnimationSequence.play();
        
        window.actionsPanel.setMoveCount(0);

        await refreshActivePlayerUI();

    } catch (error) {
        console.error("Go error:", error);
    } finally {
        window.actionsPanel.setRequestDisabled(button, false);
    }
}

document.querySelector(".action-skip").addEventListener("click", skipPlayer);
document.querySelector(".action-go").addEventListener("click", goPlayer);