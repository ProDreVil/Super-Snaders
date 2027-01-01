const statTooltip = document.getElementById("stat-tooltip");
const statTooltipTitle = document.getElementById("stat-tooltip-title");
const statTooltipValue = document.getElementById("stat-tooltip-value");
const statTooltipDescription = document.getElementById("stat-tooltip-description");
const statTooltipIcon = document.getElementById("stat-tooltip-icon");
const statTooltipExtra = document.getElementById("stat-tooltip-extra");
const statTooltipHint = document.getElementById("stat-tooltip-hint");
const statTooltipExpanded = document.getElementById("stat-tooltip-expanded");

let tooltipTimeout = null;
let hoveredStat = null;
let mouseX = 0;
let mouseY = 0;
let shiftHeld = false;

let tooltipRefreshTimeout = null;
let tooltipRefreshSequence = 0;
const pendingTooltipChanges = new Set();

function positionStatTooltip() {
    const offset = 16;
    const rect = statTooltip.getBoundingClientRect();

    const left = Math.min(
        mouseX + offset,
        window.innerWidth - rect.width - 8
    );

    const top = Math.min(
        mouseY + offset,
        window.innerHeight - rect.height - 8
    );

    statTooltip.style.left = `${Math.max(8, left)}px`;
    statTooltip.style.top = `${Math.max(8, top)}px`;
}

function renderDescriptionSegments(container, segments) {
    container.replaceChildren();

    for (const segment of segments) {
        const span = document.createElement("span");

        span.textContent = segment.text;

        const formatting = segment.formatting || [];

        if (formatting.includes("COLORED")) {
            span.classList.add("colored");

            const colorName = segment.canonical
                .toLowerCase()
                .replace(/\s+/g, "-");

            span.style.setProperty(
                "--keyword-color",
                `var(--${colorName}-color)`
            );
        }

        if (formatting.includes("BOLDED")) {
            span.classList.add("bolded");
        }

        if (formatting.includes("UNDERLINED")) {
            span.classList.add("underlined");
        }

        container.appendChild(span);
    }
}

function renderExpanded(calculations, keywords) {
    statTooltipExpanded.replaceChildren();

    function addSection(title, items, renderItem) {
        if (!items.length) return;

        const section = document.createElement("div");
        section.classList.add("stat-tooltip-section");
        section.classList.add("flex-col");

        const heading = document.createElement("div");
        heading.classList.add("stat-tooltip-section-title");
        heading.textContent = title;

        section.appendChild(heading);

        for (const item of items) {
            section.appendChild(renderItem(item));
        }

        statTooltipExpanded.appendChild(section);
    }

    addSection("Calculations", calculations, calculation => {
        const element = document.createElement("div");
        element.classList.add("stat-tooltip-calculation-entry");
        const expression = document.createElement("div");
        expression.classList.add("stat-tooltip-calculation");
        expression.textContent = calculation.expression;

        const substituted = document.createElement("div");
        substituted.classList.add("stat-tooltip-calculation-result");
        substituted.textContent = `${calculation.substituted} = ${calculation.result}`;

        element.append(expression, substituted);
        return element;
    });

    addSection("Keywords", keywords, keyword => {
        const element = document.createElement("div");
        element.classList.add("stat-tooltip-keyword");
        element.classList.add("flex-col");

        const name = document.createElement("strong");
        name.textContent = keyword.name;

        const definition = document.createElement("span");
        definition.textContent = keyword.definition;

        element.append(name, definition);
        return element;
    });

    statTooltipExpanded.hidden =
        calculations.length === 0 && keywords.length === 0;
}


function refreshStatTooltip(changedStat, newValue, player) {
    if (!hoveredStat || statTooltip.hidden) return;

    const target = hoveredStat;
    const statName = target.dataset.stat;

    const playerKey = String(player ?? statState.playerKey);

    if (playerKey !== statState.playerKey) return;

    if (changedStat === statName && newValue !== undefined) {
        statTooltipValue.textContent = statValueText(
            newValue,
            { point_value: target.dataset.pointValue || "" }
        );
    }

    pendingTooltipChanges.add(changedStat);
    clearTimeout(tooltipRefreshTimeout);

    const sequence = ++tooltipRefreshSequence;

    tooltipRefreshTimeout = setTimeout(async () => {
        if (hoveredStat !== target || statTooltip.hidden) return;

        const changedStats = [...pendingTooltipChanges];

        const descriptionData = JSON.parse(
            target.dataset.statDescription
        );

        const affected = (descriptionData.calculations || []).some(
            calculation => calculation.dependencies?.some(
                dependency => changedStats.includes(dependency)
            )
        );

        if (!affected) {
            pendingTooltipChanges.clear();
            return;
        }

        try {
            const response = await fetch(`/api/stats/definitions?player=${encodeURIComponent(playerKey)}`);
            if (!response.ok) return;

            const definitions = await response.json();

            if (
                sequence !== tooltipRefreshSequence ||
                hoveredStat !== target ||
                statTooltip.hidden
            ) return;

            const updatedDescription =
                definitions[statName]?.description_data;

            if (!updatedDescription) return;

            target.dataset.statDescription =
                JSON.stringify(updatedDescription);

            renderDescriptionSegments(
                statTooltipDescription,
                updatedDescription.default_segments || []
            );

            renderDescriptionSegments(
                statTooltipExtra,
                updatedDescription.extra_segments || []
            );

            renderExpanded(
                updatedDescription.calculations || [],
                updatedDescription.keywords || []
            );

            const hasDetails =
                (updatedDescription.calculations?.length || 0) > 0 ||
                (updatedDescription.keywords?.length || 0) > 0;

            statTooltipHint.hidden = !hasDetails;
            statTooltipExtra.hidden =
                !updatedDescription.extra_segments?.length;
            statTooltipExpanded.hidden = !shiftHeld || !hasDetails;

            pendingTooltipChanges.clear();

        } catch (error) {
            console.error("Tooltip refresh error:", error);
        }
    }, 100);
}

function showStatTooltip(stat) {
    statTooltipTitle.textContent = stat.dataset.stat;
    statTooltipValue.textContent = stat.dataset.statValue;

    const descriptionData = JSON.parse(stat.dataset.statDescription);
    const calculations = descriptionData.calculations || [];
    const keywords = descriptionData.keywords || [];
    const hasDetails = calculations.length > 0 || keywords.length > 0;
    statTooltipHint.hidden = !hasDetails;

    renderDescriptionSegments(
        statTooltipDescription,
        descriptionData.default_segments || []
    );

    statTooltipExtra.hidden = !descriptionData.extra_segments?.length;

    renderDescriptionSegments(
        statTooltipExtra,
        descriptionData.extra_segments || []
    );

    renderExpanded(calculations, keywords);
    statTooltipExpanded.hidden = !shiftHeld || !hasDetails;

    const iconName = stat.dataset.stat.toLowerCase().replace(/\s+/g, "-");

    statTooltipIcon.src = `../../../assets/images/emblems/stats/${iconName}-icon.png`;
    statTooltip.style.setProperty("--stat-color", `var(--${iconName}-color)`);

    statTooltip.hidden = false;
    statTooltip.style.opacity = "0";

    requestAnimationFrame(() => {
        statTooltip.style.opacity = "1";
    });

    positionStatTooltip();
}

function hideStatTooltip() {
    clearTimeout(tooltipTimeout);
    tooltipTimeout = null;
    hoveredStat = null;
    statTooltip.hidden = true;
}

document.addEventListener("pointerover", event => {
    if (!(event.target instanceof Element)) return;

    const stat = event.target.closest("[data-stat]");

    if (!stat || stat === hoveredStat) return;

    hoveredStat = stat;

    clearTimeout(tooltipTimeout);

    tooltipTimeout = setTimeout(() => {
        if (hoveredStat === stat) {
            showStatTooltip(stat);
        }
    }, 200);
});

document.addEventListener("pointerout", event => {
    if (!(event.target instanceof Element)) return;

    const stat = event.target.closest("[data-stat]");

    if (!stat || stat !== hoveredStat) return;

    if (event.relatedTarget instanceof Node && stat.contains(event.relatedTarget)) {
        return;
    }

    hideStatTooltip();
});

document.addEventListener("pointermove", event => {
    mouseX = event.clientX;
    mouseY = event.clientY;

    if (!statTooltip.hidden) {
        positionStatTooltip();
    }
});

document.addEventListener("keydown", event => {
    if (event.key !== "Shift" || shiftHeld) return;

    shiftHeld = true;

    if (!statTooltip.hidden) {
        const hasCalculations =
            statTooltipExpanded.childElementCount > 0;

        statTooltipExpanded.hidden = !hasCalculations;
    }
});

document.addEventListener("keyup", event => {
    if (event.key !== "Shift") return;

    shiftHeld = false;
    statTooltipExpanded.hidden = true;
});