const queue = [];
const handlers = {};

const concurrentTasks = new Set();

let isPlaying = false;
let currentId = null;
let currentAnimation = null;
let nextId = 1;

function createAnimation(type, data = {}, id = null) {
    const animationId = id || `animation-${nextId++}`;

    if (
        animationId === currentId ||
        queue.some(item => item.id === animationId)
    ) {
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

function insertBefore(targetId, type, data = {}, id = null) {
    const index = queue.findIndex(item => item.id === targetId);

    if (index === -1) return null;

    const animation = createAnimation(type, data, id);
    queue.splice(index, 0, animation);

    return animation.id;
}

function insertAfter(targetId, type, data = {}, id = null) {
    const index = queue.findIndex(item => item.id === targetId);

    if (index === -1) return null;

    const animation = createAnimation(type, data, id);
    queue.splice(index + 1, 0, animation);

    return animation.id;
}

function remove(id) {
    const index = queue.findIndex(item => item.id === id);

    if (index === -1) return false;

    queue.splice(index, 1);
    return true;
}

function register(type, handler, options = {}) {
    if (typeof handler !== "function") {
        throw new TypeError(`Handler for "${type}" must be a function.`);
    }

    const execution = options.execution || "blocking";

    if (
        typeof execution !== "function" &&
        !["blocking", "concurrent", "barrier"].includes(execution)
    ) {
        throw new Error(`Invalid execution behavior: ${execution}`);
    }

    handlers[type] = {
        handler,
        execution
    };
}

async function waitForConcurrentTasks() {
    while (concurrentTasks.size > 0) {
        await Promise.all([...concurrentTasks]);
    }
}

function startConcurrent(animation, handler) {
    const task = Promise.resolve()
        .then(() => handler(animation.data, animation))
        .catch(error => {
            console.error(
                `Concurrent animation failed: ${animation.id} (${animation.type})`,
                error
            );
        });

    concurrentTasks.add(task);

    task.finally(() => {
        concurrentTasks.delete(task);
    });
}

async function play() {
    if (isPlaying) return;

    isPlaying = true;
    window.actionsPanel?.setActionsDisabled(true);

    try {
        while (queue.length > 0) {
            const animation = queue.shift();

            currentId = animation.id;
            currentAnimation = animation;

            const registered = handlers[animation.type];

            if (!registered) {
                console.warn(
                    `No handler registered for: ${animation.type}`
                );
                continue;
            }

            const { handler } = registered;

            const execution = typeof registered.execution === "function"
                ? registered.execution(animation.data, animation)
                : registered.execution;

            if (!["blocking", "concurrent", "barrier"].includes(execution)) {
                throw new Error(`Invalid execution behavior: ${execution}`);
            }

            try {
                if (execution === "concurrent") {
                    startConcurrent(animation, handler);
                } else {
                    if (execution === "barrier") {
                        await waitForConcurrentTasks();
                    }

                    await handler(animation.data, animation);
                }
            } catch (error) {
                console.error(
                    `Animation failed: ${animation.id} (${animation.type})`,
                    error
                );
            }
        }

        await waitForConcurrentTasks();

    } finally {
        currentId = null;
        currentAnimation = null;
        isPlaying = false;

        window.actionsPanel?.setActionsDisabled(false);
    }
}

async function run(type, data = {}) {
    const registered = handlers[type];

    if (!registered) {
        console.warn(`No handler registered for: ${type}`);
        return;
    }

    const animation = createAnimation(type, data);

    const execution = typeof registered.execution === "function"
        ? registered.execution(data, animation)
        : registered.execution;

    if (!["blocking", "concurrent", "barrier"].includes(execution)) {
        throw new Error(`Invalid execution behavior: ${execution}`);
    }

    if (execution === "concurrent") {
        startConcurrent(animation, registered.handler);
        return;
    }

    if (execution === "barrier") {
        await waitForConcurrentTasks();
    }

    await registered.handler(data, animation);
}

function clear() {
    queue.length = 0;
}

function getState() {
    return {
        queue: [...queue],
        currentId,
        currentAnimation,
        isPlaying,
        concurrentCount: concurrentTasks.size
    };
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
    getState,
    isQueuePlaying,
    pendingCount,
    waitForConcurrentTasks,
    run,
};
