/* =========================================================
   stat-anims.js
   Animations for the Stats & Resources panel.

   Load it BEFORE stats.js. It exposes window.StatAnim.

   - Scrolling stripes on the empty part of the bars (CSS driven)
   - Smooth bar fill with a trailing "ghost" bar
   - Value change: counting number, pop, colour flash, floating +/- delta
   - Level-up wrap for Experience (fills, flashes, restarts from 0)
   - Player to player transition

   Everything is configurable:
       StatAnim.configure({ speed: 1.3, exaggeration: 0.6 });
       StatAnim.configure({ stripes: { direction: "left" } });
   ========================================================= */

(function () {
    "use strict";

    const config = {
        enabled: true,
        speed: 1,
        exaggeration: 1,
        reducedMotion: "auto",

        stripes: {
            enabled: true,
            duration: 2600,
            direction: "right"
        },

        bar: {
            gainDuration: 700,
            gainEasing: "cubic-bezier(0.3, 1.25, 0.5, 1)",
            lossDuration: 320,
            lossEasing: "cubic-bezier(0.2, 0.9, 0.3, 1)",
            trail: true,
            trailDelay: 450,
            trailDuration: 700,
            trailEasing: "cubic-bezier(0.4, 0, 0.2, 1)",
            bump: true,
            bumpScale: 1.4,
            shake: true,
            shakeDistance: 3,
            shakeSwings: 4,
            flash: true,
            flashBrightness: 1.6
        },

        value: {
            count: true,
            duration: 500,
            pop: true,
            popScale: 1.3,
            colorFlash: true,
            gainColor: "#9bf0b0",
            lossColor: "#ff7683",
            icon: true
        },

        delta: {
            enabled: true,
            duration: 900,
            rise: 10,
            types: {
                "resource": true,
                "quick-access": true,
                "unlocked": true
            }
        },

        wrap: {
            stats: ["Experience"],
            pause: 120
        },

        scaling: {
            enabled: true,
            min: 0.5,
            max: 2,
            curve: 0.8
        },

        player: {
            style: "slide",
            direction: "random", /* left, right, auto, random */
            outDuration: 150,
            inDuration: 380,
            stagger: 70,
            distance: 18,
            fromZero: true,
            countFromZero: true
        }
    };

    const GROUPS = [".resource-stats", ".quick-access-stats", ".unlocked-stats"];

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

        if (
            config.reducedMotion === "auto" &&
            window.matchMedia &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ) {
            return false;
        }

        return true;
    }

    const T = ms => ms / (config.speed || 1);
    const L = length => length * config.exaggeration;
    const E = (scale, mult = 1) => 1 + (scale - 1) * config.exaggeration * mult;
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

    function decimals(n) {
        const text = String(n);
        const dot = text.indexOf(".");
        return dot < 0 ? 0 : text.length - dot - 1;
    }

    function formatNumber(n, dec) {
        return dec > 0 ? n.toFixed(dec) : String(Math.round(n));
    }

    function normalize(value, pointValue = "") {
        const suffix = pointValue.endsWith("%")
            ? "%"
            : pointValue.endsWith("x")
                ? "x"
                : "";

        const scale = suffix === "%" ? 100 : 1;

        if (value !== null && typeof value === "object") {
            const current = Number(value.current);

            return {
                current,
                displayCurrent: current * scale,
                maximum: Number(value.maximum),
                suffix,
                precision: 2,
                step: Math.abs(Number.parseFloat(pointValue)) || 0,
                text: null
            };
        }

        if (typeof value === "number") {
            return {
                current: value,
                displayCurrent: value * scale,
                maximum: null,
                suffix,
                precision: 2,
                step: Math.abs(Number.parseFloat(pointValue)) || 0,
                text: null
            };
        }

        return {
            current: NaN,
            displayCurrent: NaN,
            maximum: null,
            suffix: "",
            precision: 2,
            step: Math.abs(Number.parseFloat(pointValue)) || 0,
            text: String(value)
        };
    }

    function same(a, b) {
        return Object.is(a.current, b.current) &&
            a.maximum === b.maximum &&
            a.text === b.text;
    }

    function withMax(st, currentText) {
        return st.maximum !== null
            ? `${currentText}/${st.maximum}`
            : `${currentText}${st.suffix}`;
    }

    function finalText(st) {
        if (st.text !== null) return st.text;

        const formatted = Number(
            st.displayCurrent.toFixed(st.precision)
        ).toString();

        return withMax(st, formatted);
    }

    function formatAnimatedHTML(value) {
        const match = String(value).match(/^(-?\d+)(\.\d+)?(.*)$/);

        if (!match) return value;

        return `${match[1]}<span class="stat-decimal">${match[2] || ""}</span>${match[3]}`;
    }

    function percentOf(st) {
        return st.maximum > 0
            ? clamp((st.current / st.maximum) * 100, 0, 100)
            : 0;
    }

    function parts(el) {
        return {
            value: el.querySelector(".stat-value"),
            fill: el.querySelector("[data-stat-progress]"),
            trail: el.querySelector("[data-stat-trail]"),
            bar: el.querySelector(".stat-bar"),
            icon: el.querySelector(".stat-icon")
        };
    }

    function ensureTrail(el) {
        const p = parts(el);

        if (p.fill && !p.trail) {
            const trail = document.createElement("div");
            trail.className = "stat-trail";
            trail.dataset.statTrail = "";
            p.fill.parentElement.insertBefore(trail, p.fill);
        }
    }

    /* ---------- bar ---------- */

    function stop(node) {
        if (node && node._a) {
            node._a.cancel();
            node._a = null;
        }
    }

    function visualPct(node) {
        const parent = node.parentElement;
        const width = parent ? parent.clientWidth : 0;

        return width
            ? (parseFloat(getComputedStyle(node).width) / width) * 100
            : 0;
    }

    function slide(node, from, to, opts) {
        stop(node);
        node.style.width = `${to}%`;

        if (!opts.duration) return null;

        const animation = node.animate(
            [{ width: `${from}%` }, { width: `${to}%` }],
            {
                duration: opts.duration,
                easing: opts.easing,
                delay: opts.delay || 0,
                fill: "backwards"
            }
        );

        node._a = animation;
        animation.onfinish = () => {
            if (node._a === animation) node._a = null;
        };

        return animation;
    }

    function setBar(el, to, o = {}) {
        const p = parts(el);
        if (!p.fill) return null;

        if (!on()) {
            stop(p.fill);
            stop(p.trail);
            p.fill.style.width = `${to}%`;
            if (p.trail) p.trail.style.width = `${to}%`;
            return null;
        }

        const b = config.bar;
        const from = o.fromZero ? 0 : visualPct(p.fill);
        const gain = to >= from;
        const delay = T(o.delay || 0);
        const duration = T(gain ? b.gainDuration : b.lossDuration);
        const easing = gain ? b.gainEasing : b.lossEasing;

        if (p.trail) {
            if (o.ghost === false || !b.trail) {
                p.trail.dataset.kind = "gain";
                slide(p.trail, from, to, { duration, easing, delay });
            } else if (gain) {
                p.trail.dataset.kind = "gain";
                stop(p.trail);
                p.trail.style.width = `${to}%`;
            } else {
                p.trail.dataset.kind = "loss";
                const trailFrom = Math.max(visualPct(p.trail), from);

                slide(p.trail, trailFrom, to, {
                    duration: T(b.trailDuration),
                    easing: b.trailEasing,
                    delay: delay + T(b.trailDelay)
                });
            }
        }

        return slide(p.fill, from, to, { duration, easing, delay });
    }

    /* ---------- numbers ---------- */

    function tweenText(el, fromNum, next, o = {}) {
        const node = parts(el).value;
        if (!node) return Promise.resolve();

        node._tw = null;

        const canCount =
            config.value.count &&
            on() &&
            next.text === null &&
            Number.isFinite(fromNum) &&
            Number.isFinite(next.displayCurrent);

        if (!canCount || fromNum === next.displayCurrent) {
            node.innerHTML = formatAnimatedHTML(finalText(next));
            el._shown = next.displayCurrent;
            return Promise.resolve();
        }

        const token = {};
        node._tw = token;

        const dec = 2;
        const start = performance.now() + (o.delay || 0);
        const duration = T(config.value.duration);

        const show = n => {
            const formatted = Number(n.toFixed(dec)).toString();
            const displayText = next.maximum !== null
                ? withMax(next, formatted)
                : `${formatted}${next.suffix}`;

            node.innerHTML = formatAnimatedHTML(displayText);

            el._shown = n;
        };

        show(fromNum);

        return new Promise(resolve => {
            const frame = now => {
                if (node._tw !== token) return resolve();

                if (now < start) {
                    requestAnimationFrame(frame);
                    return;
                }

                const t = clamp((now - start) / duration, 0, 1);
                const k = 1 - Math.pow(1 - t, 3);

                if (t < 1) {
                    const distance = next.displayCurrent - fromNum;
                    const precision = next.suffix === "%" || !next.suffix &&
                        Number.isInteger(next.current) ? 0 : 2;

                    const raw = fromNum + distance * k;
                    const current = precision === 0
                        ? Math.round(raw)
                        : raw;

                    show(current);
                    requestAnimationFrame(frame);
                } else {
                    node.innerHTML = formatAnimatedHTML(finalText(next));
                    el._shown = next.displayCurrent;
                    node._tw = null;
                    resolve();
                }
            };

            requestAnimationFrame(frame);
        });
    }

    /* ---------- reactions (pop, flash, delta) ---------- */

    function floatDelta(el, type, diff, suffix = "") {
        const d = config.delta;
        if (!d.enabled || !d.types[type]) return Promise.resolve();

        const displayDiff = diff * (suffix === "%" ? 100 : 1);
        const up = displayDiff > 0;
        const amount = Number(Math.abs(displayDiff).toFixed(2));
        const rise = type === "resource" ? L(d.rise) : Math.min(L(d.rise), 6);

        const span = document.createElement("span");
        span.className = `stat-delta ${up ? "gain" : "loss"}`;
        span.textContent = `${up ? "+" : "\u2212"}${amount}${suffix}`;
        el.appendChild(span);

        const animation = span.animate(
            [
                { opacity: 0, transform: "translateY(0) scale(0.6)" },
                { opacity: 1, transform: `translateY(${-rise * 0.4}px) scale(${E(1.15)})`, offset: 0.2 },
                { opacity: 1, transform: `translateY(${-rise}px) scale(1)`, offset: 0.65 },
                { opacity: 0, transform: `translateY(${-rise * 1.3}px) scale(0.95)` }
            ],
            { duration: T(d.duration), easing: "ease-out" }
        );

        return animation.finished
            .catch(() => {})
            .finally(() => span.remove());
    }

    function changeRatio(prev, next) {
        const diff = Math.abs(next.current - prev.current);
        const base = next.maximum > 0
            ? next.maximum
            : Math.max(Math.abs(prev.current), Math.abs(next.current), 1);

        return clamp(diff / base, 0, 1);
    }

    function intensityOf(ratio) {
        const s = config.scaling;

        if (!s.enabled || !Number.isFinite(ratio)) return 1;

        return s.min + (s.max - s.min) * Math.pow(clamp(ratio, 0, 1), s.curve);
    }

    function react(el, type, diff, o = {}) {
        if (!on() || !diff || !Number.isFinite(diff)) return;

        const p = parts(el);
        const v = config.value;
        const b = config.bar;
        const up = diff > 0;
        const big = (o.big ? 1.35 : 1) * intensityOf(o.ratio);
        const animations = [];

        if (v.pop && p.value) {
            const color = up ? v.gainColor : v.lossColor;
            const frames = [
                { transform: "scale(1)" },
                { transform: `scale(${E(v.popScale, big)})`, offset: 0.3 },
                { transform: "scale(1)" }
            ];

            if (v.colorFlash) {
                frames[0].color = color;
                frames[1].color = color;
            }

            animations.push(p.value.animate(frames, {
                duration: T(450),
                easing: "cubic-bezier(0.34, 1.56, 0.64, 1)"
            }));
        }

        if (v.icon && p.icon) {
            animations.push(p.icon.animate(
                [
                    { transform: "scale(1) rotate(0deg)" },
                    { transform: `scale(${E(1.3, big)}) rotate(${-12 * config.exaggeration}deg)`, offset: 0.3 },
                    { transform: `scale(1) rotate(${8 * config.exaggeration}deg)`, offset: 0.6 },
                    { transform: "scale(1) rotate(0deg)" }
                ],
                { duration: T(450), easing: "ease-out" }
            ));
        }

        if (p.bar) {
            if (b.bump) {
                animations.push(p.bar.animate(
                    [
                        { scale: "1 1" },
                        { scale: `1 ${E(b.bumpScale, big)}`, offset: 0.35 },
                        { scale: "1 1" }
                    ],
                    { duration: T(420), easing: "ease-out" }
                ));
            }

            if (b.shake && !up) {
                const samples = 24;
                const distance = L(b.shakeDistance) * big;
                const frames = [];

                for (let i = 0; i <= samples; i++) {
                    const t = i / samples;
                    const x = Math.sin(t * Math.PI * 2 * b.shakeSwings) * distance * (1 - t);
                    frames.push({ translate: `${x}px 0` });
                }

                animations.push(
                    p.bar.animate(frames, { duration: T(380), easing: "linear" })
                );
            }

            if (b.flash && p.fill) {
                const level = 1 + (b.flashBrightness - 1) * config.exaggeration * big;

                animations.push(p.fill.animate(
                    [{ filter: `brightness(${level})` }, { filter: "brightness(1)" }],
                    { duration: T(500), easing: "ease-out" }
                ));
            }
        }

        animations.push(floatDelta(el, type, diff, o.suffix));

        return Promise.all(
            animations.map(animation =>
                animation instanceof Animation
                    ? animation.finished.catch(() => {})
                    : animation
            )
        );
    }

    /* ---------- render without animation ---------- */

    function finalRender(el, st) {
        const p = parts(el);

        if (p.value) {
            p.value.innerHTML = formatAnimatedHTML(finalText(st));
            p.value._tw = null;
        }

        el._shown = st.displayCurrent;

        if (p.fill) {
            const width = `${percentOf(st)}%`;

            stop(p.fill);
            p.fill.style.width = width;

            if (p.trail) {
                stop(p.trail);
                p.trail.style.width = width;
            }
        }
    }

    function prepare(el, value, pointValue = "") {
        const next = normalize(value, pointValue);

        el._stat = next;
        ensureTrail(el);
        finalRender(el, next);
    }

    /* ---------- experience wrap (level up) ---------- */

    async function playWrap(el, type, prev, next) {
        const token = {};
        el._wrapToken = token;

        const p = parts(el);
        const gained = prev.maximum - prev.current + next.current;
        const full = normalize(
            prev.maximum,
            el.dataset.pointValue || ""
        );
        full.maximum = prev.maximum;

        const bar = setBar(el, 100);
        const count = tweenText(el, prev.current, full);

        try {
            await Promise.all([
                bar ? bar.finished : Promise.resolve(),
                count
            ]);
        } catch (error) {
            return;
        }

        if (el._wrapToken !== token) return;

        await react(el, type, gained, { big: true });
        await wait(T(config.wrap.pause));

        if (el._wrapToken !== token) return;

        stop(p.fill);
        stop(p.trail);
        p.fill.style.width = "0%";
        if (p.trail) p.trail.style.width = "0%";

        const finalBar = setBar(el, percentOf(next), {
            fromZero: true,
            ghost: false
        });

        const finalText = tweenText(el, 0, next);

        await Promise.all([
            finalBar ? finalBar.finished.catch(() => {}) : Promise.resolve(),
            finalText
        ]);
    }

    /* ---------- public: element level ---------- */

    function enter(el, type, value, o = {}, pointValue = "") {
        const next = normalize(value, pointValue);
        el._stat = next;
        ensureTrail(el);
        finalRender(el, next);

        if (!on()) return;

        const p = parts(el);
        const p2 = config.player;
        const delay = o.fresh
            ? (o.group || 0) * p2.stagger + (o.index || 0) * p2.stagger * 0.6
            : 0;

        if (p.fill) {
            if (!o.fresh || p2.fromZero) {
                setBar(el, percentOf(next), { fromZero: true, delay, ghost: false });
            }
        } else {
            el.animate(
                [
                    { opacity: 0, transform: `scale(${Math.max(0.1, 1 - 0.4 * config.exaggeration)})` },
                    { opacity: 1, transform: "scale(1)" }
                ],
                {
                    duration: T(380),
                    delay: T(delay),
                    easing: "cubic-bezier(0.34, 1.56, 0.64, 1)",
                    fill: "backwards"
                }
            );
        }

        if (o.fresh && p2.countFromZero) {
            tweenText(el, 0, next, { delay: T(delay) });
        }
    }

    async function update(el, type, value, pointValue = "") {
        const next = normalize(value, pointValue);
        const prev = el._stat || null;

        el._stat = next;
        ensureTrail(el);

        if (!prev) {
            finalRender(el, next);
            return;
        }

        if (same(prev, next)) return;

        const p = parts(el);
        const diff = next.current - prev.current;

        el._wrapToken = null;

        if (!on()) {
            finalRender(el, next);
            return;
        }

        const isResource = Boolean(p.fill);
        const wraps =
            isResource &&
            prev.maximum !== null &&
            config.wrap.stats.includes(el.dataset.stat) &&
            (next.maximum !== prev.maximum || next.current < prev.current);

        if (wraps) {
            await playWrap(el, type, prev, next);
            return;
        }

        const barAnimation = isResource
            ? setBar(el, percentOf(next))
            : null;

        const from = Number.isFinite(el._shown)
            ? el._shown
            : prev.displayCurrent;

        const textAnimation = tweenText(el, from, next);

        const reactionAnimation = react(el, type, diff, {
            ratio: changeRatio(prev, next),
            suffix: next.suffix
        });

        await Promise.all([
            barAnimation ? barAnimation.finished.catch(() => {}) : Promise.resolve(),
            textAnimation,
            reactionAnimation
        ]);
    }

    /* ---------- public: area level (player switch) ---------- */

    function groupNodes(area) {
        return GROUPS
            .map(selector => area.querySelector(selector))
            .filter(Boolean);
    }

    function resolveDirection(direction) {
        const setting = config.player.direction;
        
        if (setting === "random") return Math.random() < 0.5 ? -1 : 1;
        if (setting === "left") return -1;
        if (setting === "right") return 1;

        return direction === -1 ? -1 : 1;
    }

    function frames(phase, dir) {
        const p = config.player;
        const distance = L(p.distance);
        const incoming = phase === "in";

        if (p.style === "fade") {
            return incoming
                ? [{ opacity: 0 }, { opacity: 1 }]
                : [{ opacity: 1 }, { opacity: 0 }];
        }

        if (p.style === "flip") {
            const angle = 60 * config.exaggeration;
            const away = `perspective(500px) rotateX(${incoming ? -angle : angle}deg)`;

            return incoming
                ? [{ opacity: 0, transform: away }, { opacity: 1, transform: "none" }]
                : [{ opacity: 1, transform: "none" }, { opacity: 0, transform: away }];
        }

        if (p.style === "pop") {
            const scale = incoming
                ? Math.max(0.1, 1 - 0.12 * config.exaggeration)
                : 1 + 0.08 * config.exaggeration;

            return incoming
                ? [{ opacity: 0, transform: `scale(${scale})` }, { opacity: 1, transform: "none" }]
                : [{ opacity: 1, transform: "none" }, { opacity: 0, transform: `scale(${scale})` }];
        }

        const offset = incoming ? dir * distance : -dir * distance;

        return incoming
            ? [{ opacity: 0, transform: `translateX(${offset}px)` }, { opacity: 1, transform: "none" }]
            : [{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateX(${offset}px)` }];
    }

    function leave(area, o = {}) {
        const nodes = groupNodes(area);

        (area._leave || []).forEach(a => a.cancel());
        area._leave = null;

        if (!on() || config.player.style === "none" || !nodes.length) {
            return Promise.resolve();
        }

        const dir = resolveDirection(o.direction);
        area._dir = dir;
        const p = config.player;

        const animations = nodes.map((node, i) =>
            node.animate(frames("out", dir), {
                duration: T(p.outDuration),
                delay: T(i * p.stagger * 0.4),
                easing: "ease-in",
                fill: "forwards"
            })
        );

        area._leave = animations;

        return Promise.all(animations.map(a => a.finished.catch(() => {})));
    }

    function enterArea(area, o = {}) {
        const nodes = groupNodes(area);

        (area._leave || []).forEach(a => a.cancel());
        area._leave = null;

        if (!on() || config.player.style === "none") {
            return Promise.resolve();
        }

        const dir = area._dir || resolveDirection(o.direction);
        area._dir = null;
        const p = config.player;

        const animations = nodes.map((node, i) =>
            node.animate(frames("in", dir), {
                duration: T(p.inDuration),
                delay: T(i * p.stagger),
                easing: "cubic-bezier(0.22, 1, 0.36, 1)",
                fill: "backwards"
            })
        );

        return Promise.all(
            animations.map(animation => animation.finished.catch(() => {}))
        );
    }

    /* ---------- config ---------- */

    function applyCss() {
        const style = document.documentElement.style;
        const s = config.stripes;

        style.setProperty("--stripe-duration", `${T(s.duration)}ms`);
        style.setProperty("--stripe-direction", s.direction === "left" ? "reverse" : "normal");
        style.setProperty("--stripe-anim", config.enabled && s.enabled ? "stat-stripes" : "none");
    }

    function configure(options) {
        merge(config, options || {});
        applyCss();
        return config;
    }

    applyCss();

    window.StatAnim = { config, configure, enter, update, leave, enterArea, prepare };
})();