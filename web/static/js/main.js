// =========================================================
// SEQUENCE TEST HARNESS
// =========================================================

const testSequence = window.AnimationSequence;
const sequenceTests = {};

function registerTest(name, callback) {
    sequenceTests[name] = callback;
}

async function runTest(name) {
    const test = sequenceTests[name];

    if (!test) {
        console.warn(`Unknown test: ${name}`);
        return;
    }

    console.log(`========== TEST: ${name} ==========`);

    try {
        await test();
        console.log(`TEST PASSED: ${name}`);
    } catch (error) {
        console.error(`TEST FAILED: ${name}`, error);
    }
}

window.runSequenceTest = runTest;

registerTest("normal_playback", async () => {
    testSequence.register("test", async data => {
        console.log(`Starting: ${data.name}`);
        await new Promise(resolve => setTimeout(resolve, 1000));
        console.log(`Finished: ${data.name}`);
    });

    testSequence.add("test", { name: "First" });
    testSequence.add("test", { name: "Second" });

    await testSequence.play();

    if (testSequence.pendingCount() !== 0) {
        throw new Error("Queue did not finish correctly.");
    }
});

registerTest("event_chaining", async () => {
    const order = [];

    testSequence.clear();

    testSequence.register("chain_test", async data => {
        order.push(data.name);

        console.log(`Playing: ${data.name}`);

        if (data.addNext) {
            testSequence.add("chain_test", {
                name: "Chained Animation"
            });
        }

        await new Promise(resolve => setTimeout(resolve, 500));
    });

    testSequence.add("chain_test", {
        name: "First Animation",
        addNext: true
    });

    testSequence.add("chain_test", {
        name: "Second Animation"
    });

    await testSequence.play();

    const expected = [
        "First Animation",
        "Second Animation",
        "Chained Animation"
    ];

    if (JSON.stringify(order) !== JSON.stringify(expected)) {
        throw new Error(`Unexpected execution order: ${order}`);
    }

    console.log("Correct execution order:", order);
});


registerTest("clear_pending", async () => {
    const played = [];

    testSequence.clear();

    testSequence.register("clear_test", async data => {
        console.log(`Playing: ${data.name}`);
        played.push(data.name);

        await new Promise(resolve => setTimeout(resolve, 500));

        if (data.clearAfter) {
            testSequence.clear();
            console.log("Pending queue cleared!");
        }
    });

    testSequence.add("clear_test", {
        name: "First Animation",
        clearAfter: true
    });

    testSequence.add("clear_test", {
        name: "Second Animation"
    });

    testSequence.add("clear_test", {
        name: "Third Animation"
    });

    await testSequence.play();

    if (played.length !== 1) {
        throw new Error(`Expected 1 animation, got ${played.length}`);
    }

    if (testSequence.pendingCount() !== 0) {
        throw new Error("Queue was not cleared.");
    }

    console.log("Only the current animation finished:", played);
});


registerTest("state_inspection", async () => {
    testSequence.clear();

    let inspection = null;

    testSequence.register("state_test", async data => {
        if (inspection === null) {
            inspection = testSequence.getState();
        }

        console.log("During playback:", testSequence.getState());
        await new Promise(resolve => setTimeout(resolve, 500));
    });

    testSequence.add("state_test", { name: "First" });
    testSequence.add("state_test", { name: "Second" });

    const beforePlayback = testSequence.getState();

    if (beforePlayback.isPlaying !== false) {
        throw new Error("Queue should not be playing yet.");
    }

    if (beforePlayback.pending.length !== 2) {
        throw new Error("Expected two pending animations.");
    }

    await testSequence.play();

    if (!inspection || inspection.current?.data.name !== "First") {
        throw new Error("Current animation was not reported correctly.");
    }

    const afterPlayback = testSequence.getState();

    if (afterPlayback.current !== null || afterPlayback.pending.length !== 0) {
        throw new Error("Queue state did not reset correctly.");
    }

    console.log("Before playback:", beforePlayback);
    console.log("After playback:", afterPlayback);
});