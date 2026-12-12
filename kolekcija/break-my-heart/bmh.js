(() => {
    'use strict';
    const art = document.getElementById('bmh-art');
    const canvas = document.getElementById('bmh-spray');
    const pop = document.getElementById('bmh-pop');
    const closeButton = document.getElementById('bmh-x');
    if (!art || !canvas || !pop || !closeButton) return;
    const isOriginal = document.body.classList.contains('bmh--original');
    const offerFlash = document.getElementById('bmh-offer-flash');
    const useNativeTouch = isOriginal && (/Instagram/i.test(navigator.userAgent) || typeof PointerEvent === 'undefined');

    const W = 1366, H = 768;
    const shieldSource = document.querySelector('.bmh-shield');
    const readRect = name => (shieldSource?.getAttribute(name) || '').trim().split(/\s+/).map(Number);
    const sourceRect = readRect('data-source-rect');
    const targetRect = readRect('data-target-rect');
    const validRect = rect => rect.length === 4 && rect.every(Number.isFinite) && rect[2] > 0 && rect[3] > 0;
    const [FX, FY, FW, FH] = isOriginal && validRect(targetRect) ? targetRect : [0, 0, W, H];
    const ctx = canvas.getContext('2d');
    const ink = document.createElement('canvas');
    ink.width = FW;
    ink.height = FH;
    const paint = ink.getContext('2d', { willReadFrequently: true });
    paint.translate(-FX, -FY);
    const shield = new Image();
    const alphaFloor = Math.min(254, Math.max(0, Number(shieldSource?.getAttribute('data-alpha-floor')) || 0));
    const sprayedShieldSrc = isOriginal && shieldSource?.getAttribute('data-shield-src');
    const cleanShieldSrc = isOriginal && shieldSource?.getAttribute('data-clean-shield-src');
    const cleanShield = cleanShieldSrc ? new Image() : null;
    if (cleanShield) cleanShield.src = cleanShieldSrc;
    const cleanShieldReady = cleanShield ? cleanShield.decode().then(() => cleanShield, () => null) : Promise.resolve(null);
    let cleanShieldApplied = false;
    let cleanShieldUpdate = null;
    let shieldCycle = 0;
    let finishShieldReset = null;
    let shieldFrame = null;
    const undoButton = document.querySelector('[data-action="undo"]');
    const clearButton = document.querySelector('[data-action="clear"]');
    const history = [];
    let mask;
    let drawing = false;
    let activePointerId = null;
    let activeStroke = null;
    const pendingStrokes = [];
    let resolveMaskReady;
    const maskReady = new Promise(resolve => { resolveMaskReady = resolve; });
    let painted = false;
    let last = null;
    let cursor = null;
    let lastMove = 0;
    let lastPulse = 0;
    let frame = 0;
    let pendingRender = false;
    let offerQueued = false;
    let drawingStarted = false;
    let drawingLocked = false;
    let hasIdleReset = false;
    let offerHasOpened = false;
    let lastDrawingActivity = 0;
    let shieldIdleTimer = null;
    let drawingOfferTimer = null;
    let offerRevealTimer = null;
    let offerFlashTimer = null;
    let offerCloseTimer = null;
    let offerClosing = false;
    let returnFocus = null;

    function updateTools() {
        if (undoButton) undoButton.disabled = drawingLocked || history.length === 0;
        if (clearButton) clearButton.disabled = drawingLocked || !painted;
        art.classList.toggle('is-painted', painted);
    }
    function remember() {
        history.push({ pixels: paint.getImageData(0, 0, FW, FH), painted });
        if (history.length > 6) history.shift();
    }
    function render() {
        pendingRender = false;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(ink, 0, 0, canvas.width, canvas.height);
        if (shieldFrame) {
            ctx.globalCompositeOperation = 'destination-in';
            ctx.drawImage(shieldFrame, 0, 0, canvas.width, canvas.height);
            ctx.globalCompositeOperation = 'source-over';
        }
    }
    function requestRender() {
        if (pendingRender) return;
        pendingRender = true;
        requestAnimationFrame(render);
    }
    function fit() {
        const box = canvas.getBoundingClientRect();
        if (!box.width || !box.height) return;
        const dpr = Math.min(devicePixelRatio || 1, isOriginal ? 1.5 : 2);
        const width = Math.max(1, Math.round(box.width * dpr));
        const height = Math.max(1, Math.round(box.height * dpr));
        if (canvas.width === width && canvas.height === height) return;
        canvas.width = width;
        canvas.height = height;
        render();
    }
    function point(event, box = canvas.getBoundingClientRect()) {
        return { x: FX + (event.clientX - box.left) / box.width * FW, y: FY + (event.clientY - box.top) / box.height * FH };
    }
    function onShield(x, y) {
        const ix = Math.floor(x - FX), iy = Math.floor(y - FY);
        return !!mask && ix >= 0 && iy >= 0 && ix < FW && iy < FH && mask[iy * FW + ix] > 80;
    }
    // Fine droplets over a very light mist: repeated passes build real pigment.
    function drawSpray(context, x, y) {
        const mist = context.createRadialGradient(x, y, 0, x, y, 27);
        mist.addColorStop(0, 'rgba(255,58,162,.045)');
        mist.addColorStop(.4, 'rgba(255,58,162,.018)');
        mist.addColorStop(1, 'rgba(255,58,162,0)');
        context.fillStyle = mist;
        context.fillRect(x - 27, y - 27, 54, 54);
        for (let i = 0; i < 100; i++) {
            const angle = Math.random() * Math.PI * 2;
            const reach = Math.min(34, Math.sqrt(-2 * Math.log(Math.max(.0001, Math.random()))) * 8.5);
            const px = x + Math.cos(angle) * reach;
            const py = y + Math.sin(angle) * reach;
            const radius = .22 + Math.random() * .65;
            context.fillStyle = `rgba(255,${48 + Math.floor(Math.random() * 38)},${158 + Math.floor(Math.random() * 22)},${.2 + Math.random() * .48})`;
            context.beginPath();
            context.arc(px, py, radius, 0, Math.PI * 2);
            context.fill();
        }
    }
    const sprayBrushes = isOriginal ? Array.from({ length: 8 }, () => {
        const brush = document.createElement('canvas');
        brush.width = brush.height = 36;
        const brushContext = brush.getContext('2d');
        brushContext.scale(.5, .5);
        drawSpray(brushContext, 36, 36);
        return brush;
    }) : null;
    function stamp(x, y, stroke = null) {
        if (!onShield(x, y)) return false;
        if (stroke && !stroke.remembered) {
            remember();
            stroke.remembered = true;
        }
        if (sprayBrushes) paint.drawImage(sprayBrushes[Math.floor(Math.random() * sprayBrushes.length)], x - 18, y - 18);
        else drawSpray(paint, x, y);
        painted = true;
        return true;
    }
    function sprayTo(p, stroke = activeStroke) {
        if (isOriginal && !mask && stroke) {
            if (stroke.points.length < 2048) stroke.points.push(p);
            else stroke.points[2047] = p;
            return;
        }
        let changed = false;
        if (last) {
            const dx = p.x - last.x, dy = p.y - last.y;
            const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (isOriginal ? 1.75 : 3.5)));
            for (let i = 1; i <= steps; i++) changed = stamp(last.x + dx * i / steps, last.y + dy * i / steps, stroke) || changed;
        } else changed = stamp(p.x, p.y, stroke);
        last = p;
        if (changed) {
            recordDrawingActivity();
            updateTools();
            requestRender();
        }
    }
    function pulse(time) {
        if (!drawing) return;
        // Holding the can still should continue to deposit paint.
        if (time - lastMove > 45 && time - lastPulse > 36 && cursor && stamp(cursor.x, cursor.y, activeStroke)) {
            lastPulse = time;
            recordDrawingActivity();
            requestRender();
        }
        frame = requestAnimationFrame(pulse);
    }
    function stopDraw(event, deferOffer = false) {
        if (event && event.pointerId !== activePointerId) return;
        if (!drawing) return;
        drawing = false;
        activePointerId = null;
        if (event?.type === 'pointercancel' && activeStroke) activeStroke.canceled = true;
        activeStroke = null;
        last = null;
        cancelAnimationFrame(frame);
        updateTools();
        if (offerQueued && !deferOffer) openOffer();
    }
    function releaseCapture(pointerId) {
        // Native Touch identifiers are separate from PointerEvent IDs.
        if (typeof pointerId !== 'number' || typeof canvas.hasPointerCapture !== 'function') return;
        try {
            if (canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
        } catch (_) { /* Painting also works when a WebView rejects capture. */ }
    }
    function installShieldMask(image, rect) {
        const maskCanvas = document.createElement('canvas');
        maskCanvas.width = FW;
        maskCanvas.height = FH;
        const maskContext = maskCanvas.getContext('2d', { willReadFrequently: true });
        if (validRect(rect) && validRect(targetRect)) {
            maskContext.drawImage(image, ...rect, targetRect[0] - FX, targetRect[1] - FY, targetRect[2], targetRect[3]);
        } else maskContext.drawImage(image, 0, 0, FW, FH);
        const pixels = maskContext.getImageData(0, 0, FW, FH);
        const rgba = pixels.data;
        mask = new Uint8Array(FW * FH);
        for (let i = 0; i < mask.length; i++) {
            const alpha = rgba[i * 4 + 3];
            mask[i] = Math.round(Math.max(0, alpha - alphaFloor) * 255 / (255 - alphaFloor));
            rgba[i * 4 + 3] = mask[i];
        }
        // Keep spray paint clipped to the same cleaned silhouette as the artwork.
        if (alphaFloor) maskContext.putImageData(pixels, 0, 0);
        shieldFrame = maskCanvas;
        fit();
        requestRender();
        // A quick first touch may finish before the image's load event arrives.
        // Replay each stroke separately, preserving its undo boundary.
        const waiting = pendingStrokes.splice(0);
        for (const stroke of waiting) {
            const points = stroke.points.splice(0);
            if (stroke.canceled || drawingLocked || !pop.hidden || offerClosing) continue;
            last = null;
            points.forEach(p => sprayTo(p, stroke));
            if (stroke !== activeStroke) last = null;
        }
        resolveMaskReady();
    }
    shield.onload = () => {
        if (!cleanShieldApplied) installShieldMask(shield, sourceRect);
    };
    // Register the load handler first, including when the image is cached.
    shield.src = shieldSource ? (shieldSource.getAttribute('data-shield-src') || shieldSource.currentSrc || shieldSource.src) : '/break-my-heart/shield.webp';
    new ResizeObserver(fit).observe(canvas);
    updateTools();

    function startDrawing(event, capturePointer = true) {
        if ((event.pointerType === 'mouse' && event.button !== 0) || drawing) return;
        // A fresh gesture can finish the idle flash without losing its first stroke.
        finishShieldReset?.();
        if (drawingLocked) return;
        if (isOriginal) {
            // Claim the gesture before Safari can begin selection or a callout.
            event.preventDefault();
            document.body.classList.add('has-shield-interacted');
            document.dispatchEvent(new Event('bmh:draw-start'));
        }
        const p = point(event);
        if (!isOriginal && !onShield(p.x, p.y)) return;
        event.preventDefault();
        if (isOriginal) {
            activeStroke = { points: [], remembered: false, canceled: false };
            if (!mask) pendingStrokes.push(activeStroke);
        } else remember();
        drawing = true;
        activePointerId = event.pointerId;
        last = null;
        cursor = p;
        lastMove = performance.now();
        if (isOriginal && capturePointer) {
            try { canvas.focus({ preventScroll: true }); } catch (_) { /* Focus is optional for touch drawing. */ }
        }
        if (capturePointer && typeof canvas.setPointerCapture === 'function') {
            try { canvas.setPointerCapture(event.pointerId); } catch (_) { /* Keep the first stamp even if capture fails. */ }
        }
        sprayTo(p);
        frame = requestAnimationFrame(pulse);
    }
    function moveDrawing(event) {
        if (drawingLocked) return;
        if (drawing && event.pointerId !== activePointerId) return;
        const box = canvas.getBoundingClientRect();
        const p = point(event, box);
        canvas.classList.toggle('is-hot', onShield(p.x, p.y));
        cursor = p;
        if (!drawing) return;
        event.preventDefault();
        lastMove = performance.now();
        let events = [];
        try {
            if (typeof event.getCoalescedEvents === 'function') events = event.getCoalescedEvents() || [];
        } catch (_) { /* Use the current position when a WebView blocks coalesced events. */ }
        if (events.length) events.forEach(sample => sprayTo(point(sample, box)));
        else sprayTo(p);
    }
    canvas.addEventListener('pointerdown', event => {
        if (!useNativeTouch || event.pointerType !== 'touch') startDrawing(event);
    });
    canvas.addEventListener('pointermove', event => {
        if (!useNativeTouch || event.pointerType !== 'touch') moveDrawing(event);
    });
    canvas.addEventListener('pointerup', stopDraw);
    canvas.addEventListener('pointercancel', stopDraw);
    canvas.addEventListener('lostpointercapture', stopDraw);
    if (useNativeTouch) {
        const touchInput = (event, touch, type) => ({
            type, pointerId: `touch:${touch.identifier}`, pointerType: 'touch', button: 0,
            clientX: touch.clientX, clientY: touch.clientY,
            preventDefault() { if (event.cancelable) event.preventDefault(); }
        });
        const activeTouch = event => Array.from(event.changedTouches).find(touch => `touch:${touch.identifier}` === activePointerId);
        // Some embedded browsers expose Pointer Events but handle native touch more reliably.
        // Keep this path separate so one gesture cannot create two strokes.
        canvas.addEventListener('touchstart', event => {
            if (event.cancelable) event.preventDefault();
            const touch = event.changedTouches[0];
            if (touch) startDrawing(touchInput(event, touch, 'pointerdown'), false);
        }, { passive: false });
        canvas.addEventListener('touchmove', event => {
            const touch = activeTouch(event);
            if (touch) moveDrawing(touchInput(event, touch, 'pointermove'));
        }, { passive: false });
        for (const type of ['touchend', 'touchcancel']) canvas.addEventListener(type, event => {
            const touch = activeTouch(event);
            if (!touch) return;
            const input = touchInput(event, touch, type === 'touchcancel' ? 'pointercancel' : 'pointerup');
            input.preventDefault();
            stopDraw(input);
        }, { passive: false });
    }
    canvas.addEventListener('pointerleave', () => canvas.classList.remove('is-hot'));
    canvas.addEventListener('contextmenu', event => event.preventDefault());
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) return;
        if (activeStroke) activeStroke.canceled = true;
        stopDraw();
    });
    canvas.addEventListener('keydown', event => {
        if (event.key === 'Enter') finishShieldReset?.();
        if (drawingLocked || event.key !== 'Enter' || !mask) return;
        event.preventDefault();
        remember();
        last = null;
        for (let i = 0; i <= 160; i++) {
            const t = i / 160 * Math.PI * 2;
            sprayTo({ x: 720 + 5.3 * 16 * Math.pow(Math.sin(t), 3), y: 267 - 5.3 * (13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t)) }, null);
        }
        last = null;
    });
    function undoDrawing() {
        if (drawingLocked) return;
        const previous = history.pop();
        if (!previous) return;
        const pointerId = activePointerId;
        stopDraw(null, true);
        releaseCapture(pointerId);
        paint.putImageData(previous.pixels, 0, 0);
        painted = previous.painted;
        recordShieldActivity();
        updateTools();
        requestRender();
        if (offerQueued) openOffer();
    }
    if (undoButton) undoButton.addEventListener('click', undoDrawing);
    if (isOriginal) {
        document.addEventListener('keydown', event => {
            if (drawingLocked || event.defaultPrevented || event.isComposing || event.shiftKey || event.altKey || !pop.hidden || offerRevealTimer !== null || offerClosing) return;
            if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z') return;
            const target = event.target;
            if (target instanceof Element && (target.isContentEditable || target.closest('input, textarea, select'))) return;
            if (!history.length) return;
            event.preventDefault();
            undoDrawing();
        });
    }
    if (clearButton) clearButton.addEventListener('click', () => {
        if (drawingLocked || !painted) return;
        remember();
        paint.clearRect(FX, FY, FW, FH);
        painted = false;
        recordShieldActivity();
        updateTools();
        requestRender();
    });
    const cd = document.querySelector('.bmh-cd');
    if (cd) {
        cd.addEventListener('click', () => cd.classList.toggle('is-active'));
        cd.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                cd.classList.toggle('is-active');
            }
        });
    }

    function recordDrawingActivity() {
        if (!isOriginal || drawingLocked) return;
        const firstStroke = !drawingStarted;
        if (firstStroke) {
            drawingStarted = true;
            if (!cleanShieldApplied) void wipeAndCleanShield();
        }
        recordShieldActivity();
        if (offerHasOpened) return;
        if (!firstStroke) return;
        clearTimeout(drawingOfferTimer);
        drawingOfferTimer = setTimeout(checkDrawingIdle, 1500);
    }
    function recordShieldActivity() {
        if (!isOriginal || !drawingStarted || drawingLocked || hasIdleReset) return;
        lastDrawingActivity = performance.now();
        if (shieldIdleTimer === null && pop.hidden && !offerClosing && offerRevealTimer === null) {
            shieldIdleTimer = setTimeout(checkShieldIdle, 15000);
        }
    }
    function checkShieldIdle() {
        shieldIdleTimer = null;
        if (!drawingStarted || drawingLocked || hasIdleReset || !pop.hidden || offerClosing || offerRevealTimer !== null) return;
        const remaining = 15000 - (performance.now() - lastDrawingActivity);
        if (remaining > 0) {
            shieldIdleTimer = setTimeout(checkShieldIdle, remaining);
            return;
        }
        void resetSprayedShield();
    }
    async function resetSprayedShield() {
        if (!isOriginal || drawingLocked || hasIdleReset) return;
        drawingLocked = true;
        hasIdleReset = true;
        shieldCycle++;
        pendingStrokes.length = 0;
        clearTimeout(shieldIdleTimer);
        clearTimeout(drawingOfferTimer);
        shieldIdleTimer = drawingOfferTimer = null;
        offerQueued = false;
        const pointerId = activePointerId;
        stopDraw(null, true);
        releaseCapture(pointerId);
        document.body.classList.add('is-shield-resetting', 'has-idle-reset');
        canvas.classList.remove('is-hot');
        canvas.setAttribute('aria-busy', 'true');
        updateTools();
        let restored = false;
        const restore = () => {
            if (restored) return;
            restored = true;
            const visibleImage = shieldSource.querySelector('image');
            shieldSource.setAttribute('viewBox', sourceRect.join(' '));
            shieldSource.setAttribute('data-source-rect', sourceRect.join(' '));
            shieldSource.setAttribute('data-shield-src', sprayedShieldSrc);
            visibleImage.setAttribute('width', shield.naturalWidth);
            visibleImage.setAttribute('height', shield.naturalHeight);
            visibleImage.setAttribute('href', sprayedShieldSrc);
            cleanShieldApplied = false;
            cleanShieldUpdate = null;
            drawingStarted = false;
            last = cursor = null;
            document.body.classList.remove('is-shield-clean');
            paint.clearRect(FX, FY, FW, FH);
            history.length = 0;
            painted = false;
            installShieldMask(shield, sourceRect);
            updateTools();
        };
        let finished = false;
        let flash = null;
        let animation = null;
        let swap = null;
        let cleanup = null;
        const finish = () => {
            if (finished) return;
            finished = true;
            clearTimeout(swap);
            clearTimeout(cleanup);
            restore();
            animation?.cancel();
            flash?.remove();
            drawingLocked = false;
            document.body.classList.remove('is-shield-resetting');
            canvas.removeAttribute('aria-busy');
            if (finishShieldReset === finish) finishShieldReset = null;
            updateTools();
        };
        finishShieldReset = finish;
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
            finish();
            return;
        }
        flash = shieldSource.cloneNode(true);
        flash.setAttribute('class', 'bmh-shield-reset-flash');
        shieldSource.parentElement.append(flash);
        swap = setTimeout(restore, 140);
        cleanup = setTimeout(finish, 1000);
        try {
            animation = flash.animate([
                { opacity: 0, offset: 0 },
                { opacity: 1, offset: .2 },
                { opacity: 1, offset: .3 },
                { opacity: 0, offset: 1 }
            ], { duration: 700, easing: 'ease-out', fill: 'forwards' });
            await animation.finished.catch(() => {});
        } finally {
            finish();
        }
    }
    function checkDrawingIdle() {
        drawingOfferTimer = null;
        if (offerHasOpened) return;
        const remaining = 1500 - (performance.now() - lastDrawingActivity);
        if (remaining > 0) {
            // A single deadline check avoids creating a timer for every droplet.
            drawingOfferTimer = setTimeout(checkDrawingIdle, remaining);
            return;
        }
        const pointerId = activePointerId;
        stopDraw(null, true);
        releaseCapture(pointerId);
        openOffer();
    }
    function openOffer() {
        offerQueued = false;
        if (drawingLocked || !pop.hidden || offerClosing || document.body.classList.contains('is-offer-flashing')) return;
        if (drawing) { offerQueued = true; return; }
        clearTimeout(drawingOfferTimer);
        drawingOfferTimer = null;
        clearTimeout(shieldIdleTimer);
        shieldIdleTimer = null;
        offerHasOpened = true;
        pendingStrokes.length = 0;
        returnFocus = document.activeElement;
        art.closest('.pd-main-wrap').inert = true;
        pop.inert = false;
        if (isOriginal) document.dispatchEvent(new Event('bmh:offer-opening'));
        const revealOffer = () => {
            offerRevealTimer = null;
            document.body.classList.add('is-offer-open');
            pop.hidden = false;
            requestAnimationFrame(() => { if (!pop.hidden && !offerClosing) pop.classList.add('is-in'); });
            closeButton.focus({ preventScroll: true });
        };
        if (isOriginal && offerFlash && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
            document.body.classList.add('is-offer-flashing');
            offerRevealTimer = setTimeout(revealOffer, 120);
            offerFlashTimer = setTimeout(() => {
                document.body.classList.remove('is-offer-flashing');
                offerFlashTimer = null;
            }, 460);
        } else revealOffer();
    }
    function applyCleanShield() {
        if (drawingLocked || cleanShieldApplied || !cleanShieldSrc) return Promise.resolve();
        if (cleanShieldUpdate) return cleanShieldUpdate;
        const cycle = shieldCycle;
        cleanShieldUpdate = cleanShieldReady.then(image => {
            if (!image || drawingLocked || cycle !== shieldCycle) return;
            const rect = readRect('data-clean-source-rect');
            if (!validRect(rect)) return;
            const visibleImage = shieldSource.querySelector('image');
            cleanShieldApplied = true;
            shieldSource.setAttribute('viewBox', rect.join(' '));
            shieldSource.setAttribute('data-source-rect', rect.join(' '));
            shieldSource.setAttribute('data-shield-src', cleanShieldSrc);
            visibleImage.setAttribute('width', image.naturalWidth);
            visibleImage.setAttribute('height', image.naturalHeight);
            visibleImage.setAttribute('href', cleanShieldSrc);
            // Replace the base artwork and mask; keep visitor ink and undo history.
            installShieldMask(image, rect);
            document.body.classList.add('is-shield-clean');
        });
        return cleanShieldUpdate;
    }
    function makeShieldBurnMask() {
        const burn = document.createElement('canvas');
        burn.width = FW;
        burn.height = FH;
        const burnContext = burn.getContext('2d');
        burnContext.drawImage(shield, ...sourceRect, 0, 0, FW, FH);
        const pixels = burnContext.getImageData(0, 0, FW, FH);
        const rgba = pixels.data;
        for (let i = 0; i < rgba.length; i += 4) {
            // Only the entry artwork is magenta; the metal is neutral gray.
            // A soft chroma key keeps the fine spray mist in the burn edge.
            const magenta = Math.min(rgba[i] - rgba[i + 1], rgba[i + 2] - rgba[i + 1]);
            const amount = Math.max(0, Math.min(1, (magenta - 5) / 20));
            rgba[i + 3] *= amount * amount * (3 - 2 * amount);
            rgba[i] = rgba[i + 1] = rgba[i + 2] = 255;
        }
        burnContext.putImageData(pixels, 0, 0);
        burn.className = 'bmh-shield-clean-burn';
        return burn;
    }
    async function wipeAndCleanShield() {
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return applyCleanShield();
        const wipe = document.createElement('div');
        wipe.className = 'bmh-shield-clean-wipe';
        wipe.setAttribute('aria-hidden', 'true');
        const artwork = shieldSource.cloneNode(true);
        artwork.setAttribute('class', 'bmh-shield-clean-art');
        const burn = makeShieldBurnMask();
        wipe.append(artwork, burn);
        // Stay below the visitor's ink, so the wipe never erases their marks.
        shieldSource.parentElement.insertBefore(wipe, canvas);
        const cleanup = setTimeout(() => wipe.remove(), 2000);
        try {
            await applyCleanShield();
            const frames = [{ maskPosition: '80% 0' }, { maskPosition: '15% 0' }];
            const timing = { duration: 700, easing: 'linear', fill: 'forwards' };
            // Native mask animations avoid a drawing loop or per-frame pixel work.
            await Promise.all([artwork, burn].map(layer => layer.animate(frames, timing).finished));
        } finally {
            clearTimeout(cleanup);
            wipe.remove();
        }
    }
    function finishCloseOffer() {
        if (!offerClosing) return;
        clearTimeout(offerCloseTimer);
        offerCloseTimer = null;
        pop.hidden = true;
        pop.inert = false;
        document.body.classList.remove('is-offer-open', 'is-offer-flashing', 'is-offer-closing');
        art.closest('.pd-main-wrap').inert = false;
        offerClosing = false;
        recordShieldActivity();
        if (isOriginal) document.dispatchEvent(new Event('bmh:offer-closed'));
        try { sessionStorage.setItem('bmh-offer-closed', '1'); } catch (_) { /* Storage is optional. */ }
        const focusTarget = returnFocus && returnFocus !== document.body && returnFocus.isConnected ? returnFocus : canvas;
        focusTarget?.focus({ preventScroll: true });
    }
    async function closeOffer() {
        if (offerClosing) return;
        offerClosing = true;
        const wasVisible = !pop.hidden;
        clearTimeout(offerRevealTimer);
        clearTimeout(offerFlashTimer);
        offerRevealTimer = null;
        offerFlashTimer = null;
        document.body.classList.remove('is-offer-flashing');
        if (isOriginal) {
            pop.inert = true;
            if (drawingStarted) await applyCleanShield();
        }
        document.body.classList.remove('is-offer-open');
        if (isOriginal) document.body.classList.add('is-offer-closing');
        pop.classList.remove('is-in');
        if (isOriginal && wasVisible && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
            offerCloseTimer = setTimeout(finishCloseOffer, 360);
        } else finishCloseOffer();
    }
    pop.addEventListener('transitionend', event => {
        if (offerClosing && document.body.classList.contains('is-offer-closing') && event.target === pop && event.propertyName === 'opacity') finishCloseOffer();
    });
    closeButton.addEventListener('click', closeOffer);
    if (isOriginal) pop.addEventListener('click', event => {
        if (pop.hidden || (event.target instanceof Element && event.target.closest('.bmh-ticket-link, .bmh-ticket img'))) return;
        closeOffer();
    });
    document.querySelectorAll('[data-action="offer"]').forEach(button => button.addEventListener('click', openOffer));
    document.addEventListener('keydown', event => {
        if (offerClosing) { if (event.key === 'Escape' || event.key === 'Tab') event.preventDefault(); return; }
        if (pop.hidden && offerRevealTimer === null) return;
        if (event.key === 'Escape') { event.preventDefault(); closeOffer(); }
        if (pop.hidden) { if (event.key === 'Tab') event.preventDefault(); return; }
        if (event.key === 'Tab') {
            const targets = [...pop.querySelectorAll('a[href], button')];
            const first = targets[0], lastTarget = targets[targets.length - 1];
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); lastTarget.focus(); }
            else if (!event.shiftKey && document.activeElement === lastTarget) { event.preventDefault(); first.focus(); }
        }
    });
    if (new URLSearchParams(location.search).get('offer') === '1') openOffer();
    else if (isOriginal) maskReady.then(() => {
        if (drawingStarted || offerHasOpened) return;
        drawingOfferTimer = setTimeout(() => {
            drawingOfferTimer = null;
            if (!drawingStarted && !offerHasOpened) openOffer();
        }, 5000);
    });
})();
