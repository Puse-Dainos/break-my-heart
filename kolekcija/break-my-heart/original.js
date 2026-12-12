(() => {
    'use strict';
    const body = document.body;
    if (!body.classList.contains('bmh--original')) return;
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const amountInput = document.getElementById('bmh-petal-amount');
    const speedInput = document.getElementById('bmh-petal-speed');
    const glowInput = document.getElementById('bmh-glow');
    const amountOutput = document.getElementById('bmh-petal-amount-value');
    const speedOutput = document.getElementById('bmh-petal-speed-value');
    const glowOutput = document.getElementById('bmh-glow-value');
    const source = document.querySelector('img.bmh-petals');
    const backgroundVideo = document.getElementById('bmh-petal-video');
    const cd = document.querySelector('.bmh-cd');
    const shieldRig = document.getElementById('bmh-shield-rig');
    const shieldVisual = shieldRig.querySelector('.bmh-shield');
    const shieldArtwork = new Image();
    shieldArtwork.src = shieldVisual.getAttribute('data-shield-src') || shieldVisual.currentSrc || shieldVisual.src;
    const contactShadow = shieldVisual.cloneNode(true);
    contactShadow.setAttribute('class', 'bmh-shield-contact-shadow');
    shieldRig.prepend(contactShadow);
    const storageKey = 'bmh-original-petal-settings-v4';
    const settings = { amount: 40, speed: 70, glow: 15 };
    try {
        const saved = JSON.parse(localStorage.getItem(storageKey));
        for (const key of ['amount', 'speed', 'glow']) {
            if (saved && Number.isFinite(saved[key])) settings[key] = Math.round(Math.max(0, Math.min(100, saved[key])));
        }
    } catch (_) { /* The controls work without browser storage. */ }

    let pieces = [];
    let artworkScale = 1;
    let offerActive = body.classList.contains('is-offer-open') || body.classList.contains('is-offer-flashing');
    function updateBackgroundVideo() {
        if (!backgroundVideo) return;
        if (reducedMotion.matches || navigator.connection?.saveData || document.hidden || offerActive) {
            backgroundVideo.pause();
            return;
        }
        if (!backgroundVideo.getAttribute('src')) {
            const userAgent = navigator.userAgent;
            const iOS = /iP(hone|ad|od)/.test(userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
            const safari = /Safari/.test(userAgent) && !/Chrome|Chromium|Edg|OPR|Firefox/.test(userAgent);
            backgroundVideo.muted = true;
            backgroundVideo.src = iOS || safari ? backgroundVideo.dataset.hevcSrc : backgroundVideo.dataset.webmSrc;
        }
        if (backgroundVideo.paused) backgroundVideo.play()?.catch(() => { /* Keep the transparent poster if autoplay is unavailable. */ });
    }
    function petalKeyframes({ seed, weight }) {
        const distance = reducedMotion.matches ? 0 : settings.amount * .36 * artworkScale;
        const tilt = reducedMotion.matches ? 0 : settings.amount * .12;
        return Array.from({ length: 49 }, (_, frame) => {
            const angle = frame / 48 * Math.PI * 2;
            const x = (Math.sin(angle + seed) - Math.sin(seed)) * distance * .38 * weight;
            const y = (Math.sin(angle + seed * 1.4) - Math.sin(seed * 1.4)) * distance * .5 * weight;
            const turn = (Math.sin(angle + seed) - Math.sin(seed)) * tilt * .5;
            return { transform: `translate3d(${x.toFixed(3)}px, ${y.toFixed(3)}px, 0) rotate(${turn.toFixed(3)}deg)` };
        });
    }
    function updatePetalMotion(rebuild = false) {
        updateBackgroundVideo();
        const moving = !!settings.amount && !!settings.speed && !reducedMotion.matches && !document.hidden && !offerActive && !body.classList.contains('is-shield-entering');
        const rate = (.15 + settings.speed * .016) / .71;
        pieces.forEach((piece, index) => {
            if (!piece.animation) {
                piece.animation = piece.element.animate(petalKeyframes(piece), {
                    duration: 12000 + index * 850, iterations: Infinity, easing: 'linear', fill: 'both'
                });
                piece.animation.pause();
                piece.animation.currentTime = 0;
            } else if (rebuild) piece.animation.effect.setKeyframes(petalKeyframes(piece));
            if (piece.animation.updatePlaybackRate) piece.animation.updatePlaybackRate(rate);
            else piece.animation.playbackRate = rate;
            piece.element.style.willChange = moving ? 'transform' : 'auto';
            if (moving) piece.animation.play();
            else piece.animation.pause();
        });
    }
    function syncControls(restartMotion = true) {
        amountInput.value = settings.amount;
        speedInput.value = settings.speed;
        glowInput.value = settings.glow;
        amountOutput.value = settings.amount;
        speedOutput.value = settings.speed;
        glowOutput.value = settings.glow;
        body.style.setProperty('--bmh-glow-near', `${(settings.glow * .08).toFixed(2)}px`);
        body.style.setProperty('--bmh-glow-far', `${(settings.glow * .4).toFixed(2)}px`);
        body.style.setProperty('--bmh-glow-softness', `${(settings.glow * .01).toFixed(2)}px`);
        body.style.setProperty('--bmh-glow-brightness', (1 + settings.glow * .0045).toFixed(3));
        body.style.setProperty('--bmh-glow-contrast', (1 - settings.glow * .0007).toFixed(3));
        body.style.setProperty('--bmh-glow-white-alpha', (settings.glow * .007).toFixed(3));
        body.style.setProperty('--bmh-glow-outer-alpha', (settings.glow * .006).toFixed(3));
        if (restartMotion) updatePetalMotion(true);
    }
    for (const [input, key] of [[amountInput, 'amount'], [speedInput, 'speed'], [glowInput, 'glow']]) {
        input.addEventListener('input', () => {
            settings[key] = Number(input.value);
            syncControls(key !== 'glow');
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
    reducedMotion.addEventListener('change', () => updatePetalMotion(true));
    document.addEventListener('visibilitychange', () => updatePetalMotion());
    document.addEventListener('bmh:offer-opening', () => { offerActive = true; updatePetalMotion(); });
    document.addEventListener('bmh:offer-closed', () => { offerActive = false; updatePetalMotion(); });
    document.addEventListener('pointerdown', updateBackgroundVideo, { once: true, passive: true });

    async function preparePetals() {
        try { await source.decode(); } catch (_) { return; }
        const field = document.createElement('div');
        field.className = 'bmh-layer bmh-petals bmh-petal-field';
        field.setAttribute('aria-hidden', 'true');
        // Each tiny transparent asset contains only one petal, rather than a
        // full poster repeatedly clipped inside a moving filtered layer.
        const crops = [[923,65,72,81], [830,94,71,75], [547,322,72,68], [504,336,55,64], [490,391,76,51], [445,423,62,42], [543,427,108,81]];
        pieces = crops.map(([x, y, width, height], index) => {
            const flight = document.createElement('span');
            flight.className = 'bmh-petal-flight';
            flight.style.cssText = `left:${x / 1366 * 100}%;top:${y / 768 * 100}%;width:${width / 1366 * 100}%;height:${height / 768 * 100}%;`;
            const dx = (720 - x - width / 2) / width * 100;
            const dy = (285 - y - height / 2) / height * 100;
            flight.style.setProperty('--bmh-petal-start-x', `${dx.toFixed(3)}%`);
            flight.style.setProperty('--bmh-petal-start-y', `${dy.toFixed(3)}%`);
            flight.style.setProperty('--bmh-petal-overshoot-x', `${(-dx * .08).toFixed(3)}%`);
            flight.style.setProperty('--bmh-petal-overshoot-y', `${(-dy * .08).toFixed(3)}%`);
            flight.style.setProperty('--bmh-petal-start-turn', `${index % 2 ? 85 : -95}deg`);
            flight.style.setProperty('--bmh-petal-stagger', `${index % 3 * 24}ms`);
            const element = document.createElement('span');
            element.className = 'bmh-petal-piece';
            const image = new Image();
            image.src = `/break-my-heart/petals-optimized/petal-${index + 1}.webp`;
            image.alt = '';
            image.draggable = false;
            image.width = width;
            image.height = height;
            image.style.cssText = 'inset:0;width:100%;height:100%;';
            element.append(image);
            flight.append(element);
            field.append(flight);
            return { element, image, animation: null, seed: index * 1.37, weight: .7 + index % 3 * .15 };
        });
        await Promise.allSettled(pieces.map(piece => piece.image.decode()));
        source.after(field);
        source.removeAttribute('src');
        source.remove();
        new ResizeObserver(() => {
            const scale = field.getBoundingClientRect().width / 1366;
            if (Math.abs(scale - artworkScale) < .0001) return;
            artworkScale = scale;
            updatePetalMotion(true);
        }).observe(field);
        updatePetalMotion(true);
    }
    const petalsReady = preparePetals();

    // Let mouse hover return the disc behind the cover, just like Boys.
    cd.addEventListener('pointerleave', event => {
        if (event.pointerType !== 'mouse') return;
        cd.classList.remove('is-active');
        if (document.activeElement === cd) cd.blur();
    });

    function finishShieldArrival() {
        body.classList.remove('is-shield-entering');
        contactShadow.remove();
        updatePetalMotion();
    }
    // Let the first gesture settle the shield before mapping its paint coordinates.
    document.addEventListener('bmh:draw-start', () => {
        if (body.classList.contains('is-shield-entering')) finishShieldArrival();
    });
    function skipEntrances() {
        body.classList.remove('has-entrance');
        body.style.removeProperty('--bmh-entrance-play-state');
        document.querySelectorAll('.bmh-portrait, .bmh-cd, .bmh-shield-rig').forEach(element => element.style.removeProperty('animation-play-state'));
        finishShieldArrival();
    }
    for (const eventName of ['animationend', 'animationcancel']) {
        shieldRig.addEventListener(eventName, event => {
            if (event.target === shieldRig && event.animationName === 'bmh-original-shield-slam') finishShieldArrival();
        });
    }
    reducedMotion.addEventListener('change', () => {
        if (reducedMotion.matches) skipEntrances();
    });

    // Decode the artwork before starting one shared entrance
    // clock. Drawing waits until the 3D flight has settled flat on the screen.
    if (!reducedMotion.matches && !body.classList.contains('has-shield-interacted')) {
        body.classList.add('has-entrance', 'is-shield-entering');
        body.style.setProperty('--bmh-entrance-play-state', 'paused');
        const entrances = [...document.querySelectorAll('.bmh-portrait, .bmh-cd, .bmh-shield-rig')];
        entrances.forEach(element => { element.style.animationPlayState = 'paused'; });
        const images = [...document.querySelectorAll('.bmh-portrait, .bmh-cd img')];
        Promise.allSettled([...images.map(image => image.decode()), shieldArtwork.decode(), petalsReady]).then(() => {
            requestAnimationFrame(() => {
                if (reducedMotion.matches || !body.classList.contains('has-entrance')) { skipEntrances(); return; }
                body.style.setProperty('--bmh-entrance-play-state', 'running');
                entrances.forEach(element => { element.style.animationPlayState = 'running'; });
            });
        });
    } else finishShieldArrival();
})();
