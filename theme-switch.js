(function () {
    const root = document.documentElement;
    const TRACK = "M501 473 L645 424 C672 414 695 408 722 408 C800 408 858 468 878 540 L925 700";
    const COLORS = {
        light: { groove: "#c9c7d0", edge: "#eeeef6", dot: "#8f909c", knob: "#e8e7ec", tick: "#a9a9b5", ink: "#4b4e5e" },
        dark:  { groove: "#2b2a2f", edge: "#55545c", dot: "#77777f", knob: "#4a4952", tick: "#6b6a74", ink: "#d0cfd8" }
    };

    /* ----- build the SVG ----- */
    const holes = [[665, 432], [751, 431], [827, 472], [873, 544], [898, 625]]
        .map(([x, y]) => `<circle class="hole" cx="${x}" cy="${y}" r="9"/>`).join("");

    let ticks = "";
    for (let i = 0; i < 64; i++) {
        ticks += `<line y1="${i % 16 ? -110 : -104}" y2="-125" stroke-width="3" transform="rotate(${i * 5.625})"/>`;
    }

    let sun = '<circle r="31" stroke-width="11"/>';
    for (let i = 0; i < 8; i++) {
        sun += `<line y1="-50" y2="-66" stroke-width="11" transform="rotate(${i * 45 - 17})"/>`;
    }
    const ICONS = {
        light: sun,
        dark: '<path d="M-22 -54 C-78 -30 -68 55 8 58 C38 58 58 36 62 10 C20 32 -34 4 -22 -54 Z" stroke-width="9"/>'
    };

    document.body.insertAdjacentHTML("beforeend", `
        <svg class="theme-switch" viewBox="352 324 722 536">
            <path class="edge" d="${TRACK}" fill="none" stroke-width="76" stroke-linecap="round"/>
            <path class="groove" d="${TRACK}" fill="none" stroke-width="66" stroke-linecap="round"/>
            ${holes}
            <g class="knob">
                <circle class="face" r="134"/>
                <g class="ticks">${ticks}</g>
                <g class="icon" fill="none" stroke-linecap="round" stroke-linejoin="round"></g>
                <g class="cloud"></g>
                <circle class="hit" r="134" fill="transparent" tabindex="0" role="switch" aria-label="Light theme"/>
            </g>
        </svg>`);

    const svg = document.querySelector(".theme-switch");
    const $ = (selector) => svg.querySelector(selector);
    const track = $(".groove");
    const length = track.getTotalLength();

    const cloud = Array.from({ length: 36 }, (_, i) => {
        const r = 11.5 * Math.sqrt(i + 0.5);
        const a = i * 2.39996; // sunflower spread
        const el = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        $(".cloud").appendChild(el);
        return { el, x: r * Math.cos(a), y: r * Math.sin(a) };
    });

    /* ----- drawing ----- */
    const currentTheme = () => (root.dataset.theme === "light" ? "light" : "dark");

    // position: 0 = light end of the track, 1 = dark end
    function placeKnob(position) {
        const p = track.getPointAtLength(position * length);
        $(".knob").setAttribute("transform", `translate(${p.x} ${p.y})`);
    }

    function setIcon(theme, color, amount) {
        const icon = $(".icon");
        if (icon.dataset.name !== theme) {
            icon.innerHTML = ICONS[theme];
            icon.dataset.name = theme;
        }
        icon.setAttribute("stroke", color);
        icon.setAttribute("opacity", amount);
        icon.setAttribute("transform", `scale(${0.2 + 0.8 * amount})`);
    }

    function setDots(amount, color) {
        cloud.forEach(({ el, x, y }) => {
            el.setAttribute("cx", x * (0.25 + 0.75 * amount));
            el.setAttribute("cy", y * (0.25 + 0.75 * amount));
            el.setAttribute("r", 4.5 * amount);
            el.setAttribute("fill", color);
        });
    }

    function paint(theme) {
        const c = COLORS[theme];
        $(".edge").setAttribute("stroke", c.edge);
        $(".groove").setAttribute("stroke", c.groove);
        $(".face").setAttribute("fill", c.knob);
        $(".ticks").setAttribute("stroke", c.tick);
        svg.querySelectorAll(".hole").forEach((h) => h.setAttribute("fill", c.dot));
    }

    function render() {
        const theme = currentTheme();
        paint(theme);
        placeKnob(theme === "light" ? 0 : 1);
        setIcon(theme, COLORS[theme].ink, 1);
        setDots(0, "#000");
        $(".hit").setAttribute("aria-checked", theme === "light");
        document.querySelector('meta[name="theme-color"]')
            ?.setAttribute("content", theme === "light" ? "#f7f7f7" : "#080808");
    }

    function applyTheme(theme) {
        root.dataset.theme = theme;
        try { localStorage.setItem("theme", theme); } catch (e) {}
        render();
    }

    /* ----- liquid reveal of the whole page ----- */
    function blobShape(cx, cy, radius, time) {
        const points = [];
        for (let i = 0; i < 60; i++) {
            const a = (i / 60) * Math.PI * 2;
            const wobble = 1 + 0.09 * Math.sin(3 * a + time * 4) + 0.06 * Math.sin(4 * a - time * 3);
            points.push(`${cx + Math.cos(a) * radius * wobble}px ${cy + Math.sin(a) * radius * wobble}px`);
        }
        return `polygon(${points.join(",")})`;
    }

    async function reveal(theme) {
        if (!document.startViewTransition) return applyTheme(theme); // older browsers

        const box = $(".face").getBoundingClientRect();
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        const full = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) / 0.82;

        const frames = Array.from({ length: 30 }, (_, i) => {
            const p = i / 29;
            return { clipPath: blobShape(x, y, 10 + full * p * p, p) };
        });

        const transition = document.startViewTransition(() => applyTheme(theme));
        try {
            await transition.ready;
            root.animate(frames, { duration: 950, fill: "both", pseudoElement: "::view-transition-new(root)" });
            await transition.finished;
        } catch (e) { /* transition skipped: the theme is already applied */ }
    }

    /* ----- click: dots + slide, then reveal ----- */
    const clamp = (v) => Math.min(1, Math.max(0, v));
    const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
    let busy = false;

    function toggle() {
        if (busy) return;
        const from = currentTheme();
        const to = from === "light" ? "dark" : "light";
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) return applyTheme(to);

        busy = true;
        let start;

        requestAnimationFrame(function frame(now) {
            start ??= now;
            const t = (now - start) / 1000;

            const move = ease(clamp((t - 0.08) / 0.54));
            placeKnob(from === "dark" ? 1 - move : move);

            const burst = clamp(t / 0.22);
            const gather = clamp((t - 0.45) / 0.23);
            setDots(Math.min(burst, 1 - gather), COLORS[from].ink);
            if (t < 0.45) setIcon(from, COLORS[from].ink, 1 - burst);
            else setIcon(to, "#ffc933", gather);

            if (t < 0.68) return requestAnimationFrame(frame);
            reveal(to).finally(() => { busy = false; });
        });
    }

    $(".hit").addEventListener("click", toggle);
    $(".hit").addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggle();
        }
    });

    render();
})();