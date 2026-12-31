// EVENT DISPATCHER

const sequence = window.AnimationSequence;
const eventHandlers = {};

function registerEventHandler(eventType, handler) {
    eventHandlers[eventType] = handler;
}

function dispatchGameEvents(events, moveCounter) {
    if (!Array.isArray(events)) return;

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
    sequence.add("stat_change", event);
});

registerEventHandler("movement", (event, moveCounter) => {
    sequence.add("movement", {
        ...event,
        move_counter: moveCounter
    });
});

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
    dispatchGameEvents,
    registerEventHandler
};