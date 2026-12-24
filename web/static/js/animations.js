// CHECKERED BOARD ANIMATION

const directions = [
    [1, 0],    // Right
    [-1, 0],   // Left
    [0, 1],    // Down
    [0, -1],   // Up
    [1, 1],    // Down-right
    [-1, 1],   // Down-left
    [1, -1],   // Up-right
    [-1, -1]   // Up-left
];

const direction = directions[
    Math.floor(Math.random() * directions.length)
];

document.documentElement.style.setProperty(
    "--drift-x",
    `${direction[0] * 4}rem`
);

document.documentElement.style.setProperty(
    "--drift-y",
    `${direction[1] * 4}rem`
);

document.body.classList.add("background-drift");


// SCROLL FADE INDICATOR

const boardScroll = document.querySelector(".board-scroll");
const boardGrid = document.querySelector(".board-grid");

function updateBoardShadows() {
    const canScroll = boardGrid.scrollHeight > boardGrid.clientHeight + 1;
    const atBottom = boardGrid.scrollTop >= -1;
    const atTop = boardGrid.scrollTop <=
        -(boardGrid.scrollHeight - boardGrid.clientHeight) + 1;

    boardScroll.classList.toggle(
        "show-top-shadow",
        canScroll && !atTop
    );

    boardScroll.classList.toggle(
        "show-bottom-shadow",
        canScroll && !atBottom
    );
}

boardGrid.addEventListener("scroll", updateBoardShadows);
window.addEventListener("resize", updateBoardShadows);

new ResizeObserver(updateBoardShadows).observe(boardGrid);

updateBoardShadows();


// INVENTORY MARQUEE

function updateInventoryLabels() {
    document.querySelectorAll(".inventory-label").forEach(label => {
        const track = label.querySelector(".inventory-label-track");
        const original = track?.querySelector("span");

        if (!track || !original) return;

        const textHeight = original.getBoundingClientRect().height;
        const containerHeight = label.clientHeight;

        const key = `${textHeight}:${containerHeight}`;
        if (track.dataset.measured === key) return;
        track.dataset.measured = key;

        track.classList.remove("is-overflowing");
        track.replaceChildren(original);

        if (textHeight <= containerHeight + 1) return;

        const duplicate = original.cloneNode(true);
        duplicate.setAttribute("aria-hidden", "true");
        track.appendChild(duplicate);
        track.classList.add("is-overflowing");

        const distance =
            duplicate.getBoundingClientRect().top -
            original.getBoundingClientRect().top;

        track.style.setProperty("--marquee-distance", `${distance}px`);
        track.style.setProperty("--marquee-duration", `${distance / 12}s`);
    });
}

updateInventoryLabels();
window.addEventListener("resize", updateInventoryLabels);
document.fonts.ready.then(updateInventoryLabels);


// MOVE COUNTER

/* ===== floating actions panel: drag, counter growth, bubbles, minimize ===== */
(function () {
    function init() {
        const panel = document.getElementById('board-actions');
        if (!panel) return;

        const counter = document.getElementById('move-counter');
        const triggers = panel.querySelectorAll('[data-pop]');
        const STORE = 'actionsPanel';

        /* counter growth: tweak these */
        const COUNTER_MIN = 2.15;       // rem, size at 0
        const COUNTER_MAX = 6;       // rem, biggest size (the bar gets as tall as this)
        const COUNTER_FULL_AT = 100;    // the value at which it reaches the max

        const EDGE = 10;               // px kept clear of the window edge
        const FLIP_BELOW = 190;        // px from the top of the window: bubbles open downward

        const view = {
            get w() { return document.documentElement.clientWidth; },
            get h() { return document.documentElement.clientHeight; }
        };

        let px = 0, py = 0;            // panel position in px
        let fx = 0.5, fy = 1;          // the same, as a 0..1 fraction of the free space
        let anchor = null;             // the counter's center, so growing keeps it put
        let drag = null;
        let lastCount = Number(counter.textContent) || 0;

        function counterCenter() {
            const c = counter.getBoundingClientRect();
            return { x: c.left + c.width / 2, y: c.top + c.height / 2 };
        }

        function limits() {
            const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
            const lift = Math.max(0, counter.offsetHeight - COUNTER_MIN * rem); // how far the counter sticks out above the panel
            return {
                minY: EDGE + lift,
                maxX: Math.max(EDGE, view.w - panel.offsetWidth - EDGE),
                maxY: Math.max(EDGE + lift, view.h - panel.offsetHeight - EDGE)
            };
        }

        function place(x, y) {
            const { minY, maxX, maxY } = limits();
            px = Math.min(Math.max(EDGE, x), maxX);
            py = Math.min(Math.max(minY, y), maxY);
            panel.style.left = px + 'px';
            panel.style.top = py + 'px';
            fx = maxX > EDGE ? (px - EDGE) / (maxX - EDGE) : 0;
            fy = maxY > minY ? (py - minY) / (maxY - minY) : 0;
            panel.classList.toggle('popover-down', py < FLIP_BELOW);
            anchor = counterCenter();
        }

        function placeFromFraction() {
            const { minY, maxX, maxY } = limits();
            place(EDGE + fx * (maxX - EDGE), minY + fy * (maxY - minY));
        }
        
        function placeDefault() {
            fx = 0.5;
            fy = 1;
            placeFromFraction();
        }

        function save() {
            try {
                localStorage.setItem(STORE, JSON.stringify(fx, fy));
            } catch (e) {}
        }

        /* ----- counter: call this from game.js ----- */
        function setMoveCount(n, animate = true) {
            const t = Math.min(Math.max(n / COUNTER_FULL_AT, 0), 1);
            const size = COUNTER_MIN + (COUNTER_MAX - COUNTER_MIN) * Math.sqrt(t);

            if (!animate) counter.classList.add('no-anim');
            counter.textContent = n;
            counter.style.setProperty('--counter-size', size.toFixed(2) + 'rem');
            counter.style.setProperty('--counter-base', COUNTER_MIN + 'rem');
            counter.setAttribute('aria-label', `Moves: ${n}. Drag to move this panel.`);

            if (animate && n > lastCount) {
                counter.classList.remove('bump');
                void counter.offsetWidth;
                counter.classList.add('bump');
            }
            if (!animate) {
                void counter.offsetWidth;
                counter.classList.remove('no-anim');
            }
            lastCount = n;
        }

        // keep the counter's center fixed while it grows, so it doesn't jump under the cursor
        new ResizeObserver(() => {
            if (drag || !anchor) return;
            const now = counterCenter();
            place(px + anchor.x - now.x, py + anchor.y - now.y);
        }).observe(counter);

        /* ----- popover bubbles ----- */
        const popFor = btn => document.getElementById('popover-' + btn.dataset.pop);

        function closeAll(except) {
            triggers.forEach(btn => {
                if (btn === except) return;
                btn.classList.remove('is-open');
                btn.setAttribute('aria-expanded', 'false');
                popFor(btn).classList.remove('is-open');
            });
        }

        // point the tail at the button, and slide the bubble back in if it would leave the window
        function positionPopover(btn) {
            const pop = popFor(btn);
            pop.style.setProperty('--tail-x', (btn.offsetLeft + btn.offsetWidth / 2) + 'px');
            pop.style.setProperty('--shift', '0px');
            const p = pop.getBoundingClientRect();
            const pad = 6;
            let shift = 0;
            if (p.left < pad) shift = pad - p.left;
            else if (p.right > view.w - pad) shift = view.w - pad - p.right;
            pop.style.setProperty('--shift', shift + 'px');
        }

        document.addEventListener('click', e => {
            if (e.target.closest('.action-popover')) return; // slot clicks handle themselves
            const btn = e.target.closest('[data-pop]');
            closeAll(btn);
            if (btn && panel.contains(btn)) {
                const open = !btn.classList.contains('is-open');
                btn.classList.toggle('is-open', open);
                btn.setAttribute('aria-expanded', String(open));
                popFor(btn).classList.toggle('is-open', open);
                if (open) positionPopover(btn);
            }
        });

        document.addEventListener('keydown', e => {
            if (e.key === 'Escape') closeAll(null);
        });

        /* ----- fill a bubble with slots -----
           items: [{ label: '...', usable: true }, ...]   capacity: how many slots to show */
        function renderSlots(containerId, items, capacity, onUse) {
            const box = document.getElementById(containerId);
            box.replaceChildren();
            box.style.setProperty('--cols', Math.min(capacity, 4));
            for (let i = 0; i < capacity; i++) {
                const item = items[i];
                const slot = document.createElement('button');
                slot.type = 'button';
                slot.className = 'inventory-slot popover-slot' + (item ? '' : ' is-empty');
                if (item) {
                    slot.textContent = item.label;   // swap for card art or a die face later
                    slot.disabled = item.usable === false;
                    slot.addEventListener('click', () => { onUse(item); closeAll(null); });
                } else {
                    slot.disabled = true;
                }
                box.appendChild(slot);
            }
        }

        /* ----- fill the Dice bubble: one card per equipped die -----
        dice: [{ id, label, shakeCost, rollCost, canShake, canRoll }, ...]
        handlers: { onShake(die), onRoll(die) } */
        function renderDice(containerId, dice, handlers) {
            const box = document.getElementById(containerId);
            box.replaceChildren();
            box.style.setProperty('--cols', Math.max(1, Math.min(dice.length, 3)));

            if (!dice.length) {
                const empty = document.createElement('div');
                empty.className = 'die-empty';
                empty.textContent = 'No dice equipped';
                box.appendChild(empty);
            }

            const cost = (letter, title, value) => {
                const el = document.createElement('span');
                el.className = 'die-cost';
                el.title = title;
                const b = document.createElement('b');
                b.textContent = letter;
                el.append(b, String(value));
                return el;
            };

            const button = (text, className, disabled, onClick) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = className;
                btn.textContent = text;
                btn.disabled = disabled;
                btn.addEventListener('click', onClick);
                return btn;
            };

            dice.forEach(die => {
                const card = document.createElement('div');
                card.className = 'die-card';
                card.setAttribute('role', 'group');
                card.setAttribute('aria-label', die.label);

                const slot = document.createElement('div');
                slot.className = 'die-slot';
                slot.textContent = die.label;          // swap for the die's art or face later

                const costs = document.createElement('div');
                costs.className = 'die-costs';
                costs.append(cost('S', 'Shake cost', die.shakeCost), cost('R', 'Roll cost', die.rollCost));

                const actions = document.createElement('div');
                actions.className = 'die-actions';
                actions.append(
                    // Shake keeps the bubble open so you can shake again or roll
                    button('Shake', 'die-btn', die.canShake === false, () => handlers.onShake(die)),
                    // Roll uses the die and closes the bubble
                    button('Roll', 'die-btn die-roll', die.canRoll === false, () => {
                        handlers.onRoll(die);
                        closeAll(null);
                    })
                );

                card.append(slot, costs, actions);
                box.appendChild(card);
            });

            // if the bubble is open, its size may have changed: re-center the tail and keep it in the window
            const diceBtn = panel.querySelector('[data-pop="dice"]');
            if (diceBtn.classList.contains('is-open')) positionPopover(diceBtn);
        }

        /* ----- dragging (the counter is the handle) ----- */
        counter.addEventListener('pointerdown', e => {
            if (e.button !== 0) return;
            const r = panel.getBoundingClientRect();
            drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
            counter.setPointerCapture(e.pointerId);
            panel.classList.add('is-dragging');
            closeAll(null);
        });

        counter.addEventListener('pointermove', e => {
            if (!drag) return;
            place(e.clientX - drag.dx, e.clientY - drag.dy);
        });

        function endDrag() {
            if (!drag) return;
            drag = null;
            panel.classList.remove('is-dragging');
            save();
        }
        counter.addEventListener('pointerup', endDrag);
        counter.addEventListener('pointercancel', endDrag);

        // keyboard: arrow keys nudge the panel while the counter has focus
        counter.addEventListener('keydown', e => {
            const step = 16;
            const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
            if (!moves[e.key]) return;
            e.preventDefault();
            closeAll(null);
            place(px + moves[e.key][0], py + moves[e.key][1]);
            save();
        });

        counter.addEventListener('dblclick', () => { placeDefault(); save(); });

        /* ----- start up ----- */
        setMoveCount(lastCount, false);
        try {
            const saved = JSON.parse(localStorage.getItem(STORE));
            if (saved && Number.isFinite(saved.fx) && Number.isFinite(saved.fy)) {
                fx = saved.fx;
                fy = saved.fy;
                setMin(!!saved.min);
                placeFromFraction();
            } else {
                placeDefault();
            }
        } catch (e) {
            placeDefault();
        }

        window.actionsPanel = { setMoveCount, renderSlots };
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();

window.actionsPanel = { setMoveCount, renderSlots, renderDice };