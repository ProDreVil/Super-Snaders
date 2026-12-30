/* =====================================================================
   DICE ANIMATIONS  (Shake & Roll)
   File: web/static/js/animations/dice-anim.js
   Load this BEFORE dice.js.

   Everything you might want to tweak lives in DiceAnim.config below.
   Change it in code, or live from the console:

       DiceAnim.configure({ roll: { speed: 1.5, direction: "random" } });
       DiceAnim.configure({ playful: 1.4 });          // exaggerates everything

   Per-play overrides (e.g. a rarer die that rolls differently):

       DiceAnim.play("roll", item, { overrides: { roll: { spins: 3 } } });
===================================================================== */
(function () {
    "use strict";

    const config = {
        enabled: true,
        playful: 1,                 // global multiplier on every exaggeration (0 = flat, 2 = cartoonish)

        shake: {
            duration: 500,          // ms, total (rattle + settle)
            speed: 1,               // time scale: 2 = twice as fast
            exaggeration: 1,        // size of the rattle / hop
            direction: "random",    // horizontal | vertical | diagonal | circular | random | an angle in degrees
            swings: 4,              // back-and-forths (fewer = smoother, slower sway)
            tilt: 1,                // how much the die rocks while rattling
            decay: 0.85,            // 0 = constant rattle, 1 = fades to nothing
            settle: 0.35,           // share of the duration spent on the landing pop
            randomness: 0.15,       // 0..1 jitter applied on every play
            flicker: true,          // cycle random pip faces while shaking
            flickerEvery: 75,       // ms between face changes at the start
            flickerSlow: 1.8,       // how much slower the flicker gets by the end
            flickerCount: null,     // null = decided by flickerEvery; a number = exactly that many faces
            pool: ["horizontal", "vertical", "diagonal", "circular"],   // used when direction is "random"
            shadow: true
        },

        roll: {
            duration: 800,
            speed: 1,
            exaggeration: 1,        // hop height + squash size
            direction: "random",    // up | up-left | up-right | left | right | down | random
            spin: "random",         // cw | ccw | random
            spins: 2,               // whole revolutions (the die always lands upright)
            squash: 1,              // landing squash amount
            bounce: 1,              // small bounce after landing
            settle: 0.5,            // share of the duration spent falling + landing
            randomness: 0.2,
            flicker: true,
            flickerEvery: 45,
            flickerSlow: 2.6,
            flickerCount: null,     // null = decided by flickerEvery; a number = exactly that many faces
            pool: ["up", "up-left", "up-right"],                        // used when direction is "random"
            pop: 1,                 // size of the value pill pop
            ring: false,            // ring flash on landing
            shadow: true
        }
    };

    const DIRS = {
        "up": [0, -1], "up-left": [-0.7, -0.7], "up-right": [0.7, -0.7],
        "left": [-1, 0], "right": [1, 0], "down": [0, 1]
    };

    /* ---------- helpers ---------- */
    const rand = (a, b) => a + Math.random() * (b - a);
    const jitter = (v, r) => v * (1 + (Math.random() * 2 - 1) * r);
    const pick = list => list[Math.floor(Math.random() * list.length)];
    const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

    function merge(base, extra) {
        const out = Array.isArray(base) ? base.slice() : { ...base };
        for (const key in extra || {}) {
            const v = extra[key];
            out[key] = v && typeof v === "object" && !Array.isArray(v) ? merge(base[key] || {}, v) : v;
        }
        return out;
    }

    // always the same function order, so the browser can interpolate between any two poses
    const pose = (x = 0, y = 0, rot = 0, sx = 1, sy = 1) =>
        `translate(${x.toFixed(3)}rem, ${y.toFixed(3)}rem) rotate(${rot.toFixed(2)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;

    function parts(item) {
        let icon = item.querySelector(".action-icon");
        const flat = item.querySelector(".die-flat");
        const pip = item.querySelector(".die-pip");
        const pill = item.querySelector(".die-value");
        let shadow = icon && icon.querySelector(".die-shadow");
        if (icon && !shadow) {
            shadow = document.createElement("span");
            shadow.className = "die-shadow";
            shadow.setAttribute("aria-hidden", "true");
            icon.prepend(shadow);
        }
        return { icon, flat, pip, pill, shadow, targets: [flat, pip].filter(Boolean) };
    }

    // a "track" is one list of keyframes; each can use its own easing (translate, rotate, scale run separately)
const animateAll = (els, tracks, opts) => els.flatMap(el => tracks.map(frames => el.animate(frames, opts)));
    const settled = anims => Promise.all(anims.map(a => a.finished.catch(() => {})));

    function ringFlash(icon) {
        if (!icon) return;
        const c = pct => `color-mix(in srgb, var(--tone, #ffffff) ${pct}%, transparent)`;
        icon.animate(
            [{ boxShadow: `0 0 0 0 ${c(75)}` }, { boxShadow: `0 0 0 0.7rem ${c(0)}` }],
            { duration: 420, easing: "ease-out" }
        );
    }

    function pillPop(pill, amount) {
        if (!pill) return;
        const s = 1 + 0.35 * amount * config.playful;
        pill.animate(
            [{ transform: "scale(1)" }, { transform: `scale(${s})`, offset: 0.35 }, { transform: "scale(0.94)", offset: 0.7 }, { transform: "scale(1)" }],
            { duration: 380, easing: "ease-out" }
        );
    }

    /* ---------- instant stand-in (reduced motion / animations off) ---------- */
    function instant(item, opts) {
        const p = parts(item);
        return {
            active: true,
            cancel() { this.active = false; },
            async land(face, onImpact) {
                if (p.pip && face) p.pip.style.setProperty("--pip-image", face);
                if (onImpact) onImpact();
            }
        };
    }

    /* =================================================================
       play(mode, item, { faces, overrides })
         mode      "shake" | "roll"
         item      the .action-item of one die
         faces     array of CSS values like  url("/assets/.../3-pip.png")
       returns a run:
         run.land(faceCssValue, onImpact)  -> promise, resolves when it has settled
         run.cancel()                      -> snap back to rest
         run.active                        -> false after cancel
    ================================================================= */
    function play(mode, item, opts = {}) {
        const cfg = merge(config[mode], (opts.overrides || {})[mode] || {});
        const p = parts(item);
        if (!config.enabled || reduced() || !p.targets.length) return instant(item, opts);

        const pf = config.playful;
        const ex = cfg.exaggeration * pf;
        const total = jitter(cfg.duration / cfg.speed, cfg.randomness * 0.4);
        const settleMs = total * cfg.settle;
        const mainMs = total - settleMs;
        const rem = remPx();
        const halfH = ((p.flat || p.pip).offsetHeight / rem) / 2 || 1.6;   // half the die's height in rem
        const faces = opts.faces || [];

        const originalPip = p.pip ? p.pip.style.getPropertyValue("--pip-image") : "";
        let alive = true;
        const t0 = performance.now();
        const flickerEnd = total * 0.95;
        let lastFace = -1;

        /* ----- face flicker: fast at first, slowing down like a real roll -----
           flickerCount = null  -> a face every flickerEvery ms (slowing by flickerSlow)
           flickerCount = N     -> exactly N faces, evenly eased across the motion      */
        const flickerTimers = [];
        const showFace = () => {
            if (!alive || !p.pip || faces.length < 2) return;
            let i;
            do { i = Math.floor(Math.random() * faces.length); } while (i === lastFace);
            lastFace = i;
            p.pip.style.setProperty("--pip-image", faces[i]);
        };
        function flickerStep() {
            showFace();
            const prog = Math.min((performance.now() - t0) / flickerEnd, 1);
            flickerTimers.push(setTimeout(() => alive && flickerStep(), cfg.flickerEvery * (1 + (cfg.flickerSlow - 1) * prog * prog)));
        }
        function flickerCounted(n) {
            for (let k = 0; k < n; k++) {
                const at = flickerEnd * (1 - Math.pow(1 - k / n, 1.8));
                flickerTimers.push(setTimeout(showFace, at));
            }
        }
        const stopFlicker = () => { flickerTimers.forEach(clearTimeout); flickerTimers.length = 0; };
        if (cfg.flicker && Number.isFinite(cfg.flickerCount)) flickerCounted(Math.max(0, Math.round(cfg.flickerCount)));
        else if (cfg.flicker) flickerStep();

        /* ----- build keyframes ----- */
        let mainFrames, settleFrames, mainTracks, settleTracks, impactAt, shadowMain, shadowSettle;
        let ringOnImpact = false, popOnImpact = false;

        if (mode === "shake") {
            // one continuous wave sampled densely, so speed never jumps: eases in, fades out
            const dirName = cfg.direction === "random" ? pick(cfg.pool) : cfg.direction;
            const circular = dirName === "circular";
            const ANGLES = { horizontal: 0, vertical: 90, diagonal: 28 };
            const ang = (typeof dirName === "number" ? dirName : ANGLES[dirName] ?? 0) * Math.PI / 180;
            const ux = Math.cos(ang), uy = Math.sin(ang);
            const base = 0.32 * ex * jitter(1, cfg.randomness), tilt = 7 * cfg.tilt * ex;
            const cycles = Math.max(1, cfg.swings) / 2;
            const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
            const SAMPLES = 48;
            mainFrames = [];
            for (let i = 0; i <= SAMPLES; i++) {
                const t = i / SAMPLES;
                const env = smooth(0, 0.14, t) * (1 - cfg.decay * t) * (1 - smooth(0.82, 1, t));
                const w = 2 * Math.PI * cycles * t;
                const x = circular ? Math.cos(w) : Math.sin(w) * ux;
                const y = circular ? Math.sin(w) : Math.sin(w) * uy;
                const rot = Math.sin(w - 0.7) * (circular ? 0.6 : (Math.abs(uy) > 0.9 ? 0.6 : 1));
                mainFrames.push({ transform: pose(x * base * env, y * base * env, rot * tilt * env, 1, 1), offset: t });
            }

            const hop = 0.28 * ex;
            settleFrames = [
                { transform: pose(), offset: 0, easing: "ease-out" },
                { transform: pose(0, -hop, -3 * cfg.tilt, 1.05, 1.05), offset: 0.38, easing: "ease-in" },
                { transform: pose(0, hop * 0.55 + (1 - (1 - 0.1 * ex)) * halfH * 0.5, 0, 1 + 0.1 * ex, 1 - 0.1 * ex), offset: 0.7, easing: "ease-out" },
                { transform: pose(), offset: 1 }
            ];
            mainTracks = [mainFrames];
            settleTracks = [settleFrames];
            impactAt = 0.7;
            shadowMain = [{ opacity: 0.0 }, { opacity: 0.35, offset: 0.2 }, { opacity: 0.35 }];
            shadowSettle = [{ opacity: 0.35, transform: "scaleX(1)" }, { opacity: 0.2, transform: "scaleX(0.8)", offset: 0.38 }, { opacity: 0.4, transform: "scaleX(1.1)", offset: 0.7 }, { opacity: 0 }];
        } else {
            const dir = DIRS[cfg.direction === "random" ? pick(cfg.pool) : cfg.direction] || DIRS.up;
            const sign = cfg.spin === "random" ? pick([1, -1]) : cfg.spin === "ccw" ? -1 : 1;
            const revs = Math.max(0, Math.round(jitter(cfg.spins, cfg.randomness * 0.5)));
            const S = sign * 360 * revs;                 // total rotation, a whole number of turns
            const S1 = S * 0.62;                         // rotation reached at the top of the hop
            const h = 1.1 * ex;                          // hop height in rem
            const sq = cfg.squash * ex;
            const apex = [dir[0] * h, dir[1] * h];

            const bounce = cfg.bounce * ex;
            const sqy = 1 - 0.24 * sq, sqx = 1 + 0.22 * sq;
            impactAt = 0.46;

            /* The die's position, spin and squash are separate tracks. Gravity eases the
               height, but the spin keeps a steady speed, so it never stalls at the top. */
            const tA = mainMs * 0.8, tB = settleMs * impactAt;            // time spent rising / falling
            const r0 = -sign * 6 * ex, rEnd = S + sign * 9 * bounce;      // anticipation tilt, landing overshoot
            const R1 = (rEnd * tA + r0 * tB) / (tA + tB);                  // spin at the top: same speed up and down
            const rem2 = v => `${v.toFixed(3)}rem`;
            const tr = (x, y) => `${rem2(x)} ${rem2(y)}`;
            const rt = d => `${d.toFixed(2)}deg`;
            const sc = (x, y) => `${x.toFixed(3)} ${y.toFixed(3)}`;
            const crouch = 0.16 * sq * halfH * 0.5 + 0.1;

            mainTracks = [
                [   // height
                    { translate: tr(0, 0), offset: 0, easing: "ease-out" },
                    { translate: tr(0, crouch), offset: 0.2, easing: "cubic-bezier(.15,.75,.3,1)" },
                    { translate: tr(apex[0], apex[1]), offset: 1 }
                ],
                [   // spin
                    { rotate: rt(0), offset: 0, easing: "ease-out" },
                    { rotate: rt(r0), offset: 0.2, easing: "linear" },
                    { rotate: rt(R1), offset: 1 }
                ],
                [   // squash
                    { scale: sc(1, 1), offset: 0, easing: "ease-out" },
                    { scale: sc(1 + 0.1 * sq, 1 - 0.14 * sq), offset: 0.2, easing: "cubic-bezier(.15,.75,.3,1)" },
                    { scale: sc(1.1, 1.1), offset: 1 }
                ]
            ];
            settleTracks = [
                [
                    { translate: tr(apex[0], apex[1]), offset: 0, easing: "cubic-bezier(.5,0,.9,.6)" },
                    { translate: tr(0, (1 - sqy) * halfH), offset: 0.46, easing: "cubic-bezier(.2,.7,.3,1)" },
                    { translate: tr(0, -0.3 * h * bounce), offset: 0.7, easing: "ease-in" },
                    { translate: tr(0, (1 - 0.94) * halfH * bounce), offset: 0.86, easing: "ease-out" },
                    { translate: tr(0, 0), offset: 1 }
                ],
                [
                    { rotate: rt(R1), offset: 0, easing: "linear" },
                    { rotate: rt(rEnd), offset: 0.46, easing: "ease-in-out" },
                    { rotate: rt(S - sign * 5 * bounce), offset: 0.7, easing: "ease-in-out" },
                    { rotate: rt(S), offset: 1 }
                ],
                [
                    { scale: sc(1.1, 1.1), offset: 0, easing: "cubic-bezier(.5,0,.9,.6)" },
                    { scale: sc(sqx, sqy), offset: 0.46, easing: "cubic-bezier(.2,.7,.3,1)" },
                    { scale: sc(0.97, 1.04), offset: 0.7, easing: "ease-in" },
                    { scale: sc(1.04, 0.94), offset: 0.86, easing: "ease-out" },
                    { scale: sc(1, 1), offset: 1 }
                ]
            ];
            ringOnImpact = cfg.ring;
            popOnImpact = true;
            shadowMain = [{ opacity: 0.0, transform: "scale(1)" }, { opacity: 0.45, transform: "scale(1)", offset: 0.2 }, { opacity: 0.18, transform: "scale(0.6)" }];
            shadowSettle = [{ opacity: 0.18, transform: "scale(0.6)", easing: "cubic-bezier(.5,0,.9,.6)" }, { opacity: 0.6, transform: "scale(1.15)", offset: 0.46 }, { opacity: 0.3, transform: "scale(0.85)", offset: 0.7 }, { opacity: 0.4, transform: "scale(1)", offset: 0.86 }, { opacity: 0, transform: "scale(1)" }];
        }

        const mainAnims = animateAll(p.targets, mainTracks, { duration: mainMs, fill: "forwards" });
        let shadowAnim = null;
        if (cfg.shadow && p.shadow) shadowAnim = p.shadow.animate(shadowMain, { duration: mainMs, fill: "forwards" });
        const mainDone = settled(mainAnims);
        let cancelled = false;
        let landing = null;

        function cleanup() {
            alive = false;
            stopFlicker();
            mainAnims.forEach(a => a.cancel());
            if (shadowAnim) shadowAnim.cancel();
        }

        const run = {
            active: true,
            cancel() {
                if (cancelled) return;
                cancelled = true; run.active = false;
                cleanup();
                if (p.pip && originalPip) p.pip.style.setProperty("--pip-image", originalPip);
            },
            async land(face, onImpact) {
                await mainDone;
                if (cancelled) return;
                const anims = animateAll(p.targets, settleTracks, { duration: settleMs });
                const sh = cfg.shadow && p.shadow ? p.shadow.animate(shadowSettle, { duration: settleMs }) : null;
                landing = setTimeout(() => {
                    alive = false; stopFlicker();
                    if (p.pip && face) p.pip.style.setProperty("--pip-image", face);
                    if (onImpact) onImpact();
                    if (ringOnImpact) ringFlash(p.icon);
                    if (popOnImpact) pillPop(p.pill, cfg.pop);
                }, settleMs * impactAt);
                await settled(anims);
                if (sh) await settled([sh]);
                cleanup();
                run.active = false;
            }
        };
        return run;
    }

    function configure(partial) {
        const merged = merge(config, partial || {});
        Object.keys(merged).forEach(k => { config[k] = merged[k]; });
        return config;
    }

    window.DiceAnim = { config, configure, play };
})();