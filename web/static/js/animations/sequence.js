const queue = [];
const handlers = {};

let isPlaying = false;
let currentId = null;
let nextId = 1;

function createAnimation(type, data = {}, id = null) {
    const animationId = id || `animation-${nextId++}`;

    if (animationId === currentId || queue.some(item => item.id === animationId)) {
        throw new Error(`Duplicate animation ID: ${animationId}`);
    }

    return {
        id: animationId,
        type,
        data
    };
}

function add(type, data = {}, id = null) {
    const animation = createAnimation(type, data, id);
    queue.push(animation);
    return animation.id;
}

function insertBefore(targetId, type, data = {}) {
    const index = queue.findIndex(item => item.id === targetId);

    if (index === -1) return false;

    const animation = createAnimation(type, data);
    queue.splice(index, 0, animation);

    return animation.id;
}

function insertAfter(targetId, type, data = {}) {
    if (targetId === currentId && isPlaying) {
        const animation = createAnimation(type, data);
        queue.unshift(animation);
        return animation.id;
    }

    const index = queue.findIndex(item => item.id === targetId);

    if (index === -1) return false;

    const animation = createAnimation(type, data);
    queue.splice(index + 1, 0, animation);

    return animation.id;
}

function remove(id) {
    const index = queue.findIndex(item => item.id === id);

    if (index === -1) return false;

    queue.splice(index, 1);
    return true;
}

function register(type, handler) {
    handlers[type] = handler;
}

async function play() {
    if (isPlaying) return;

    isPlaying = true;
    window.actionsPanel?.setActionsDisabled(true);

    try {
        while (queue.length > 0) {
            const animation = queue.shift();
            currentId = animation.id;

            const handler = handlers[animation.type];

            if (handler) {
                await handler(animation.data, animation);
            } else {
                console.warn(`No handler registered for: ${animation.type}`);
            }
        }
    } finally {
        currentId = null;
        isPlaying = false;
        window.actionsPanel?.setActionsDisabled(false);
    }
}

function clear() {
    queue.length = 0;
}

function isQueuePlaying() {
    return isPlaying;
}

function pendingCount() {
    return queue.length;
}

window.AnimationSequence = {
    add,
    insertBefore,
    insertAfter,
    remove,
    register,
    play,
    clear,
    isQueuePlaying,
    pendingCount
};