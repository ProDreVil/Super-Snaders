// EVENT DISPATCHER

const sequence = window.AnimationSequence;
const eventHandlers = {};
let movementEventId = null;

function registerEventHandler(eventType, handler) {
    eventHandlers[eventType] = handler;
}

function dispatchGameEvents(events, moveCounter) {
    if (!Array.isArray(events)) return;

    movementEventId = null;

    events.forEach(event => {
        const handler = eventHandlers[event.type];

        if (!handler) {
            console.warn(`Unknown game event: ${event.type}`);
            return;
        }

        handler(event, moveCounter);
    });
}

// Built-in event handlers
registerEventHandler("stat_change", event => {
    if (
        event.traversal_tile !== undefined ||
        event.backtrack_tile !== undefined ||
        event.backtrack_refund
    ) return;

    sequence.add("stat_change", event);
});

registerEventHandler("movement", (event, moveCounter) => {
    movementEventId = sequence.add("movement", {
        ...event,
        move_counter: moveCounter
    });
});

registerEventHandler("backtrack_movement", event => {
    const data = { ...event };

    if (movementEventId) {
        sequence.insertAfter(
            movementEventId,
            "backtrack_movement",
            data
        );
    } else {
        sequence.add("backtrack_movement", data);
    }
});

sequence.register("stat_change", async event => {
    await window.animateStatChange(event);
}, {
    execution: event => {
        switch (event.source) {
            case "tile_traversal":
            case "backtrack_traversal":
                return "concurrent";

            default:
                return "blocking";
        }
    }
});

// Movement animation
sequence.register("movement", async event => {
    window.actionsPanel.setMoveCount(event.move_counter);
    await new Promise(resolve => setTimeout(resolve, 1200));

    if (event.path.length > 0) {
        await queueMovement(
            event.player,
            event.path,
            (remaining, index) => {
                window.actionsPanel.setMoveCount(
                    event.move_counter - index - 1
                );
            },
            {
                onTile: (tile, index) => {
                    const step = event.steps?.[index];

                    step?.stat_events?.forEach(statEvent => {
                        sequence.run("stat_change", statEvent);
                    });

                    if (step?.dead) {
                        document.getElementById(event.player)?.classList.add("eliminated");

                        document.querySelector(
                            `.player-indicator[data-player="${event.player}"]`
                        )?.classList.add("eliminated");
                    }
                }
            }
        );
    }
});

// Backtrack animation
sequence.register("backtrack_movement", async event => {
    if (event.refund_event) {
        window.animateStatChange(event.refund_event);
    }
    await queueMovement(
        event.player,
        event.path,
        undefined,
        {
            speedMultiplier: 3,
            onTile: (tile, index) => {
                const step = event.steps?.[index];

                step?.stat_events?.forEach(statEvent => {
                    window.animateStatChange(statEvent);
                });
            }
        }
    );
});

window.EventDispatcher = {
    dispatchGameEvents,
    registerEventHandler
};