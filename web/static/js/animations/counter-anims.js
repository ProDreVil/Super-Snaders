/* =========================================================
   counter-anims.js
   The Move Counter as a balloon.

   Load it BEFORE actions.js. It exposes window.MoveCounter.

   Flow:
     await actionsPanel.fillMoves(18);       // counts up fast, trembles, pops, then holds
     await actionsPanel.decayMoves(0, left => moveTokenOneTile(left));
                                             // counts down, calling onStep every move

   Everything is configurable:
       MoveCounter.configure({ hold: 800, fill: { rate: 60 } });
   ========================================================= */

(function () {
    "use strict";

    const config = {
        enabled: true,
        reducedMotion: "auto",

        // the jelly wobble, the tremble at the end of the fill and the hop on every move.
        // Off by default. Turn it on when the player unlocks something:
        //     MoveCounter.configure({ wobble: true })
        wobble: false,

        // balloon look. Each one is just a CSS class, turn off what you don't like
        look: {
            glint: false,
            knot: false
        },

        // how fast the balloon chases its new size (ms, lower = snappier)
        size: {
            smoothing: 90
        },

        // counting up: constant speed, never exponential
        fill: {
            rate: 40,               // moves per second
            minTime: 350,           // ms, shortest the fill can take
            maxTime: 1500,          // ms, longest the fill can take
            tremble: 2,             // degrees the balloon shakes at the end of the fill (0 = off)
            trembleHz: 26
        },

        // pause after the fill, before fillMoves() resolves
        hold: 1200,

        // counting down: the time between moves goes exponentially from `from` to `to`
        // from > to speeds up, from < to slows down, from = to is constant
        decay: {
            from: 140,              // ms between the first moves
            to: 30,                 // ms between the last moves
            maxTime: 3500,          // ms, the whole decay is squeezed to fit this
            hop: true               // a small squash on every move
        },

        // setMoveCount(n) with animation (card effects, etc.)
        set: {
            time: 250
        },

        // the wobble after the balloon fills
        jelly: {
            enabled: true,
            amount: 0.16,           // how stretched it gets
            duration: 900,
            wobbles: 3,
            damping: 4
        },

        // the ring that pulses out
        ring: {
            enabled: true,
            duration: 600,
            scale: 1.9,
            color: null,            // null = the counter's border color
            onFill: true,           // when the fill finishes
            onDecayEnd: false       // when the last move is spent
        }
    };

    const instances = [];

    /* ---------- helpers ---------- */

    function merge(target, source) {
        Object.keys(source).forEach(key => {
            const value = source[key];

            if (value && typeof value === "object" && !Array.isArray(value)) {
                if (!target[key] || typeof target[key] !== "object") target[key] = {};
                merge(target[key], value);
            } else {
                target[key] = value;
            }
        });

        return target;
    }

    function on() {
        if (!config.enabled) return false;

        return !(
            config.reducedMotion === "auto" &&
            window.matchMedia &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches
        );
    }

    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

    /* ---------- one counter ---------- */

    function create(el, o) {
        const { min, max, fullAt } = o;

        let level = o.start || 0;       // the value on screen (can be fractional while counting)
        let run = {};                   // changes whenever a newer call takes over
        let sizeNow = sizeFor(level);
        let sizeTarget = sizeNow;
        let chasing = false;
        let lastFrame = 0;

        function sizeFor(v) {
            return min + (max - min) * Math.sqrt(clamp(v / fullAt, 0, 1));
        }

        function setSize(rem) {
            el.style.setProperty("--counter-size", rem.toFixed(3) + "rem");
        }

        function look() {
            el.classList.toggle("has-glint", config.look.glint);
            el.classList.toggle("has-knot", config.look.knot);
        }

        // the balloon inflates and deflates by chasing its target size every frame
        function chase(now) {
            const dt = lastFrame ? Math.min(now - lastFrame, 50) : 16;
            lastFrame = now;

            const k = 1 - Math.exp(-dt / Math.max(1, config.size.smoothing));
            sizeNow += (sizeTarget - sizeNow) * k;

            if (Math.abs(sizeTarget - sizeNow) < 0.002) {
                sizeNow = sizeTarget;
                chasing = false;
                lastFrame = 0;
                setSize(sizeNow);
                return;
            }

            setSize(sizeNow);
            requestAnimationFrame(chase);
        }

        function aim(v, snap) {
            sizeTarget = sizeFor(v);

            if (snap || !on()) {
                sizeNow = sizeTarget;
                setSize(sizeNow);
                return;
            }

            if (!chasing) {
                chasing = true;
                requestAnimationFrame(chase);
            }
        }

        function render(v, snap) {
            const before = Math.round(level);
            const now = Math.round(v);

            level = v;
            if (now !== before) el.textContent = String(now);
            aim(v, snap);
        }

        function finish() {
            el.setAttribute(
                "aria-label",
                `Moves: ${Math.round(level)}. Drag to move this panel.`
            );
        }

        function cancel() {
            run = {};
            el.style.rotate = "";
            return run;
        }

        function snap(n) {
            cancel();
            el.textContent = String(Math.round(n));
            level = n;
            aim(n, true);
            finish();
        }

        /* ----- effects ----- */

        function jelly(strength = 1, sign = 1) {
            const j = config.jelly;
            if (!config.wobble || !j.enabled || !on()) return;

            const amount = j.amount * strength * sign;
            const frames = [];

            for (let i = 0; i <= 40; i++) {
                const t = i / 40;
                const d = amount * Math.exp(-j.damping * t) * Math.cos(t * j.wobbles * Math.PI * 2);

                frames.push({ scale: `${1 - d * 0.9} ${1 + d}` });
            }

            el.animate(frames, { duration: j.duration, easing: "linear" });
        }

        function ring() {
            const r = config.ring;
            if (!r.enabled || !on()) return;

            if (r.color) el.style.setProperty("--pulse", r.color);
            else el.style.removeProperty("--pulse");

            el.animate(
                [{ opacity: 0.9, scale: 1 }, { opacity: 0, scale: r.scale }],
                { duration: r.duration, easing: "ease-out", pseudoElement: "::after" }
            );
        }

        function hop(ms) {
            el.animate(
                [{ scale: "1 1" }, { scale: "1.07 0.93", offset: 0.35 }, { scale: "1 1" }],
                { duration: ms, easing: "ease-out" }
            );
        }

        /* ----- counting ----- */

        // constant speed count from one value to another
        function count(from, to, duration, opts = {}) {
            const token = run = {};

            return new Promise(resolve => {
                const start = performance.now();

                const frame = now => {
                    if (run !== token) {
                        el.style.rotate = "";
                        resolve(false);
                        return;
                    }

                    const t = Math.min((now - start) / duration, 1);
                    render(from + (to - from) * t);

                    if (config.wobble && opts.tremble && config.fill.tremble) {
                        const f = config.fill;
                        el.style.rotate =
                            Math.sin((now / 1000) * f.trembleHz * Math.PI * 2) * f.tremble * t + "deg";
                    }

                    if (t < 1) {
                        requestAnimationFrame(frame);
                        return;
                    }

                    el.style.rotate = "";
                    render(to);
                    finish();
                    resolve(true);
                };

                requestAnimationFrame(frame);
            });
        }

        // jump to a value (a card effect, a reset...)
        async function set(n, animate = true) {
            const from = level;

            if (!animate || !on() || from === n) {
                snap(n);
                return true;
            }

            const done = await count(from, n, config.set.time);
            if (done) jelly(0.6, n > from ? 1 : -1);

            return done;
        }

        // Moves into the counter: fast count, tremble, pop, then hold.
        // Resolves when the hold is over (start moving the token then).
        async function fill(n) {
            const from = level;

            if (n <= from || !on()) {
                snap(n);
                return true;
            }

            const f = config.fill;
            const duration = clamp(((n - from) / f.rate) * 1000, f.minTime, f.maxTime);

            const done = await count(from, n, duration, { tremble: true });
            if (!done) return false;

            const token = run;

            jelly(1, 1);
            if (config.ring.onFill) ring();

            await sleep(config.hold);

            return run === token;
        }

        // Moves out of the counter: one step per move.
        // onStep(remaining) is called on every step, move your token there.
        async function decay(to = 0, onStep) {
            const token = run = {};
            const from = Math.round(level);

            if (from <= to) return true;

            const d = config.decay;
            const steps = from - to;
            const gaps = [];

            for (let i = 0; i < steps; i++) {
                gaps.push(d.from * Math.pow(d.to / d.from, steps > 1 ? i / (steps - 1) : 0));
            }

            const total = gaps.reduce((a, b) => a + b, 0);
            const squeeze = total > d.maxTime ? d.maxTime / total : 1;

            for (let i = 0; i < steps; i++) {
                const gap = gaps[i] * squeeze;

                await sleep(gap);
                if (run !== token) return false;

                const remaining = from - i - 1;

                render(remaining);
                if (config.wobble && d.hop && on()) hop(Math.min(gap, 140));
                if (onStep) onStep(remaining);
            }

            finish();
            if (config.ring.onDecayEnd) ring();

            return true;
        }

        /* ----- start up ----- */

        el.style.setProperty("--counter-base", min + "rem");
        setSize(sizeNow);
        el.textContent = String(Math.round(level));
        look();

        const instance = { set, fill, decay, look, get value() { return Math.round(level); } };
        instances.push(instance);

        return instance;
    }

    function configure(options) {
        merge(config, options || {});
        instances.forEach(instance => instance.look());
        return config;
    }

    window.MoveCounter = { config, configure, create };
})();