(() => {
    'use strict';
    const body = document.body;
    if (!body.classList.contains('bmh--original')) return;
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const amountInput = document.getElementById('bmh-petal-amount');
    const speedInput = document.getElementById('bmh-petal-speed');
    const amountOutput = document.getElementById('bmh-petal-amount-value');
    const speedOutput = document.getElementById('bmh-petal-speed-value');
    const source = document.querySelector('img.bmh-petals');
    const cd = document.querySelector('.bmh-cd');
    const storageKey = 'bmh-original-petal-settings';
    const settings = { amount: 24, speed: 35 };
    try {
        const saved = JSON.parse(localStorage.getItem(storageKey));
        for (const key of ['amount', 'speed']) {
            if (saved && Number.isFinite(saved[key])) settings[key] = Math.round(Math.max(0, Math.min(100, saved[key])));
        }
    } catch (_) { /* The controls work without browser storage. */ }

    let pieces = [];
    let phase = 0;
    let lastTime = 0;
    let motionFrame = 0;
    let artworkScale = 1;
    function renderPetals() {
        const distance = reducedMotion.matches ? 0 : settings.amount * .36 * artworkScale;
        const tilt = reducedMotion.matches ? 0 : settings.amount * .12;
        pieces.forEach(({ element, seed, weight }, index) => {
            const x = (Math.sin(phase * (.72 + index * .035) + seed) - Math.sin(seed)) * distance * .38 * weight;
            const y = (Math.sin(phase * (.9 + index * .025) + seed * 1.4) - Math.sin(seed * 1.4)) * distance * .5 * weight;
            const turn = (Math.sin(phase * .63 + seed) - Math.sin(seed)) * tilt * .5;
            element.style.transform = `translate3d(${x.toFixed(3)}px, ${y.toFixed(3)}px, 0) rotate(${turn.toFixed(3)}deg)`;
        });
    }
    function tick(now) {
        motionFrame = 0;
        if (lastTime) phase += Math.min((now - lastTime) / 1000, .05) * (.15 + settings.speed * .016);
        lastTime = now;
        renderPetals();
        if (settings.amount && settings.speed && !reducedMotion.matches && !document.hidden) motionFrame = requestAnimationFrame(tick);
    }
    function resume() {
        cancelAnimationFrame(motionFrame);
        motionFrame = 0;
        lastTime = 0;
        renderPetals();
        if (pieces.length && settings.amount && settings.speed && !reducedMotion.matches && !document.hidden) motionFrame = requestAnimationFrame(tick);
    }
    function syncControls() {
        amountInput.value = settings.amount;
        speedInput.value = settings.speed;
        amountOutput.value = settings.amount;
        speedOutput.value = settings.speed;
        resume();
    }
    for (const [input, key] of [[amountInput, 'amount'], [speedInput, 'speed']]) {
        input.addEventListener('input', () => {
            settings[key] = Number(input.value);
            syncControls();
            try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch (_) { /* Storage is optional. */ }
        });
    }
    const controls = document.querySelector('.bmh-motion-controls');
    let pointerFocusedControl = false;
    controls.addEventListener('pointerdown', () => { pointerFocusedControl = true; });
    controls.addEventListener('keydown', () => { pointerFocusedControl = false; });
    controls.addEventListener('pointerleave', event => {
        if (event.pointerType === 'mouse' && pointerFocusedControl && controls.contains(document.activeElement)) {
            document.activeElement.blur();
            pointerFocusedControl = false;
        }
    });
    syncControls();
    reducedMotion.addEventListener('change', resume);
    document.addEventListener('visibilitychange', resume);

    async function preparePetals() {
        try { await source.decode(); } catch (_) { return; }
        const field = document.createElement('div');
        field.className = 'bmh-layer bmh-petals bmh-petal-field';
        field.setAttribute('aria-hidden', 'true');
        // Full feathered edges, clipped along each petal's silhouette so nearby
        // pieces do not leave duplicate fragments as they drift apart.
        const crops = [
            { box: [923,65,72,81], clip: 'polygon(0% 43.21%,2.78% 16.05%,6.94% 4.94%,12.50% 1.23%,18.06% 0%,61.11% 2.47%,70.83% 6.17%,87.50% 17.28%,97.22% 35.80%,100% 49.38%,97.22% 59.26%,91.67% 70.37%,77.78% 87.65%,70.83% 92.59%,52.78% 100%,44.44% 100%,26.39% 95.06%,6.94% 83.95%,1.39% 72.84%,0% 64.20%)' },
            { box: [830,94,71,75], clip: 'polygon(0% 20%,4.23% 12%,11.27% 5.33%,19.72% 0%,29.58% 0%,90.14% 45.33%,94.37% 50.67%,98.59% 60%,100% 80%,85.92% 92%,57.75% 100%,49.30% 98.67%,40.85% 94.67%,30.99% 86.67%,21.13% 72%,0% 33.33%)' },
            { box: [547,322,72,68], clip: 'polygon(2.78% 20.59%,9.72% 14.71%,27.78% 4.41%,40.28% 0%,54.17% 0%,72.22% 4.41%,79.17% 8.82%,93.06% 23.53%,97.22% 32.35%,100% 58.82%,94.44% 77.94%,83.33% 91.18%,75% 97.06%,63.89% 100%,41.67% 100%,36.11% 98.53%,22.22% 85.29%,11.11% 63.24%,0% 30.88%)' },
            { box: [504,336,55,64], clip: 'polygon(1.82% 21.88%,9.09% 12.50%,16.36% 7.81%,41.82% 0%,63.64% 4.69%,83.64% 17.19%,90.91% 28.12%,100% 71.88%,98.18% 85.94%,85.45% 95.31%,69.09% 100%,49.09% 98.44%,34.55% 92.19%,10.91% 60.94%,0% 42.19%)' },
            { box: [490,391,76,51], clip: 'polygon(3.95% 11.76%,10.53% 0%,78.95% 15.69%,89.47% 25.49%,100% 49.02%,96.05% 70.59%,77.63% 96.08%,69.74% 100%,57.89% 100%,35.53% 86.27%,7.89% 58.82%,2.63% 50.98%,0% 41.18%)' },
            { box: [445,423,62,42], clip: 'polygon(0% 59.52%,4.84% 38.10%,12.90% 23.81%,27.42% 11.90%,56.45% 0%,64.52% 0%,75.81% 4.76%,95.16% 23.81%,100% 33.33%,70.97% 76.19%,59.68% 88.10%,25.81% 100%,9.68% 95.24%,0% 73.81%)' },
            { box: [543,427,108,81], clip: 'polygon(0.93% 28.40%,2.78% 22.22%,8.33% 16.05%,43.52% 0%,58.33% 1.23%,65.74% 7.41%,100% 54.32%,100% 58.02%,90.74% 75.31%,76.85% 91.36%,63.89% 98.77%,58.33% 100%,50.93% 97.53%,17.59% 65.43%,2.78% 48.15%,0% 38.27%)' }
        ];
        pieces = crops.map(({ box: [x, y, width, height], clip }, index) => {
            const element = document.createElement('span');
            element.className = 'bmh-petal-piece';
            element.style.cssText = `left:${x / 1366 * 100}%;top:${y / 768 * 100}%;width:${width / 1366 * 100}%;height:${height / 768 * 100}%;`;
            element.style.clipPath = clip;
            const image = new Image();
            image.src = source.currentSrc || source.src;
            image.alt = '';
            image.draggable = false;
            image.style.cssText = `width:${1366 / width * 100}%;height:${768 / height * 100}%;left:${-x / width * 100}%;top:${-y / height * 100}%;`;
            element.append(image);
            field.append(element);
            return { element, seed: index * 1.37, weight: .7 + index % 3 * .15 };
        });
        source.after(field);
        source.classList.add('bmh-petals-source');
        new ResizeObserver(() => { artworkScale = field.getBoundingClientRect().width / 1366; renderPetals(); }).observe(field);
        resume();
    }
    preparePetals();

    // Let mouse hover return the disc behind the cover, just like Boys.
    cd.addEventListener('pointerleave', event => {
        if (event.pointerType !== 'mouse') return;
        cd.classList.remove('is-active');
        if (document.activeElement === cd) cd.blur();
    });

    // Set the animation class before the next paint; wait for every visible
    // entrance asset to decode so slow image loads cannot miss their entrance.
    if (!reducedMotion.matches) {
        body.classList.add('has-entrance');
        const entrances = [...document.querySelectorAll('.bmh-portrait, .bmh-cd')];
        entrances.forEach(element => { element.style.animationPlayState = 'paused'; });
        const images = [...document.querySelectorAll('.bmh-portrait, .bmh-cd img')];
        Promise.allSettled(images.map(image => image.decode())).then(() => {
            requestAnimationFrame(() => {
                entrances.forEach(element => { element.style.animationPlayState = 'running'; });
            });
        });
    }
})();
