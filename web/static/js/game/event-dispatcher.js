// EVENT DISPATCHER

const sequence = window.AnimationSequence;

function dispatchGameEvents(events, moveCounter) {
    if (!Array.isArray(events)) return;

    events.forEach(event => {
        switch (event.type) {
            case "stat_change":
                sequence.add("stat_change", event);
                break;

            case "dice_result":
                break;

            case "movement":
            sequence.add("movement", {
                ...event,
                move_counter: moveCounter
            });
            break;

            default:
                console.warn(`Unknown game event: ${event.type}`);
        }
    });
}

sequence.register("movement", async event => {
    window.actionsPanel.setMoveCount(event.move_counter);
    await new Promise(resolve => setTimeout(resolve, 1200));

    if (event.path.length > 0) {
        await queueMovement(
            event.player,
            event.path,
            remaining => window.actionsPanel.setMoveCount(remaining)
        );
    }
});

window.EventDispatcher = {
    dispatchGameEvents
};
