(() => {
    'use strict';
    const art = document.getElementById('bmh-art');
    const canvas = document.getElementById('bmh-spray');
    const pop = document.getElementById('bmh-pop');
    const closeButton = document.getElementById('bmh-x');
    if (!art || !canvas || !pop || !closeButton) return;
    const isOriginal = document.body.classList.contains('bmh--original');
    const offerFlash = document.getElementById('bmh-offer-flash');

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
    const returnedShieldSrc = isOriginal && shieldSource?.getAttribute('data-after-shield-src');
    const returnedShield = returnedShieldSrc ? new Image() : null;
    if (returnedShield) returnedShield.src = returnedShieldSrc;
    const returnedShieldReady = returnedShield ? returnedShield.decode().then(() => returnedShield, () => null) : Promise.resolve(null);
    let returnedShieldApplied = false;
    let shieldFrame = null;
    const undoButton = document.querySelector('[data-action="undo"]');
    const clearButton = document.querySelector('[data-action="clear"]');
    const history = [];
    let mask;
    let drawing = false;
    let drawingLocked = false;
    let activePointerId = null;
    let painted = false;
    let last = null;
    let cursor = null;
    let lastMove = 0;
    let lastPulse = 0;
    let frame = 0;
    let pendingRender = false;
    let offerQueued = false;
    let drawingStarted = false;
    let offerHasOpened = false;
    let lastDrawingActivity = 0;
    let drawingOfferTimer = null;
    let offerRevealTimer = null;
    let offerFlashTimer = null;
    let offerCloseTimer = null;
    let offerClosing = false;
    let returnFocus = null;

    function updateTools() {
        if (undoButton) undoButton.disabled = history.length === 0;
        if (clearButton) clearButton.disabled = !painted;
        art.classList.toggle('is-painted', painted);
    }
    function remember() {
        history.push({ pixels: paint.getImageData(0, 0, FW, FH), painted });
        if (history.length > 6) history.shift();
    }
    function render() {
        pendingRender = false;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (drawingLocked) return;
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
        if (drawingLocked) return;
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
        brush.width = brush.height = 72;
        drawSpray(brush.getContext('2d'), 36, 36);
        return brush;
    }) : null;
    function stamp(x, y) {
        if (drawingLocked) return false;
        if (!onShield(x, y)) return false;
        if (sprayBrushes) paint.drawImage(sprayBrushes[Math.floor(Math.random() * sprayBrushes.length)], x - 36, y - 36);
        else drawSpray(paint, x, y);
        painted = true;
        return true;
    }
    function sprayTo(p) {
        let changed = false;
        if (last) {
            const dx = p.x - last.x, dy = p.y - last.y;
            const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 3.5));
            for (let i = 1; i <= steps; i++) changed = stamp(last.x + dx * i / steps, last.y + dy * i / steps) || changed;
        } else changed = stamp(p.x, p.y);
        last = p;
        if (changed) {
            recordDrawingActivity();
            updateTools();
            requestRender();
        }
    }
    function pulse(time) {
        if (!drawing || drawingLocked) return;
        // Holding the can still should continue to deposit paint.
        if (time - lastMove > 45 && time - lastPulse > 36 && cursor && stamp(cursor.x, cursor.y)) {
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
        last = null;
        cancelAnimationFrame(frame);
        updateTools();
        if (offerQueued && !deferOffer) openOffer();
    }
    function installShieldMask(image, rect) {
        if (drawingLocked) return;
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
    }
    shield.onload = () => {
        if (!returnedShieldApplied) installShieldMask(shield, sourceRect);
    };
    // Register the load handler first, including when the image is cached.
    shield.src = shieldSource ? (shieldSource.getAttribute('data-shield-src') || shieldSource.currentSrc || shieldSource.src) : '/break-my-heart/shield.webp';
    new ResizeObserver(fit).observe(canvas);
    updateTools();

    canvas.addEventListener('pointerdown', event => {
        if (drawingLocked || (event.pointerType === 'mouse' && event.button !== 0) || drawing) return;
        const p = point(event);
        if (!onShield(p.x, p.y)) return;
        event.preventDefault();
        remember();
        drawing = true;
        activePointerId = event.pointerId;
        last = null;
        cursor = p;
        lastMove = performance.now();
        canvas.setPointerCapture(event.pointerId);
        sprayTo(p);
        frame = requestAnimationFrame(pulse);
    });
    canvas.addEventListener('pointermove', event => {
        if (drawingLocked) return;
        if (drawing && event.pointerId !== activePointerId) return;
        const box = canvas.getBoundingClientRect();
        const p = point(event, box);
        canvas.classList.toggle('is-hot', onShield(p.x, p.y));
        cursor = p;
        if (!drawing) return;
        lastMove = performance.now();
        const events = event.getCoalescedEvents ? event.getCoalescedEvents() : [];
        if (events.length) events.forEach(sample => sprayTo(point(sample, box)));
        else sprayTo(p);
    });
    canvas.addEventListener('pointerup', stopDraw);
    canvas.addEventListener('pointercancel', stopDraw);
    canvas.addEventListener('lostpointercapture', stopDraw);
    canvas.addEventListener('pointerleave', () => canvas.classList.remove('is-hot'));
    canvas.addEventListener('contextmenu', event => event.preventDefault());
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopDraw(); });
    canvas.addEventListener('keydown', event => {
        if (drawingLocked || event.key !== 'Enter' || !mask) return;
        event.preventDefault();
        remember();
        last = null;
        for (let i = 0; i <= 160; i++) {
            const t = i / 160 * Math.PI * 2;
            sprayTo({ x: 720 + 5.3 * 16 * Math.pow(Math.sin(t), 3), y: 267 - 5.3 * (13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t)) });
        }
        last = null;
    });
    function undoDrawing() {
        if (drawingLocked) return;
        const previous = history.pop();
        if (!previous) return;
        const pointerId = activePointerId;
        stopDraw(null, true);
        if (pointerId !== null && canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
        paint.putImageData(previous.pixels, 0, 0);
        painted = previous.painted;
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
        if (!isOriginal || drawingLocked || offerHasOpened) return;
        lastDrawingActivity = performance.now();
        if (drawingStarted) return;
        drawingStarted = true;
        clearTimeout(drawingOfferTimer);
        drawingOfferTimer = setTimeout(checkDrawingIdle, 1500);
    }
    function checkDrawingIdle() {
        drawingOfferTimer = null;
        if (drawingLocked || offerHasOpened) return;
        const remaining = 1500 - (performance.now() - lastDrawingActivity);
        if (remaining > 0) {
            // A single deadline check avoids creating a timer for every droplet.
            drawingOfferTimer = setTimeout(checkDrawingIdle, remaining);
            return;
        }
        const pointerId = activePointerId;
        stopDraw(null, true);
        if (pointerId !== null && canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
        openOffer();
    }
    function openOffer() {
        offerQueued = false;
        if (!pop.hidden || offerClosing || document.body.classList.contains('is-offer-flashing')) return;
        if (drawing) { offerQueued = true; return; }
        clearTimeout(drawingOfferTimer);
        drawingOfferTimer = null;
        offerHasOpened = true;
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
    async function applyReturnedShield() {
        if (returnedShieldApplied || !returnedShieldSrc) return;
        const image = await returnedShieldReady;
        if (!image) return;
        const rect = readRect('data-after-source-rect');
        if (!validRect(rect)) return;
        const visibleImage = shieldSource.querySelector('image');
        returnedShieldApplied = true;
        shieldSource.setAttribute('viewBox', rect.join(' '));
        shieldSource.setAttribute('data-source-rect', rect.join(' '));
        shieldSource.setAttribute('data-shield-src', returnedShieldSrc);
        visibleImage.setAttribute('width', image.naturalWidth);
        visibleImage.setAttribute('height', image.naturalHeight);
        visibleImage.setAttribute('href', returnedShieldSrc);
        installShieldMask(image, rect);
        document.body.classList.add('has-returned-shield');
    }
    function lockDrawing() {
        if (!isOriginal || drawingLocked) return;
        const pointerId = activePointerId;
        stopDraw(null, true);
        if (pointerId !== null && canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
        drawingLocked = true;
        painted = false;
        cursor = last = null;
        history.length = 0;
        mask = shieldFrame = null;
        // Clear the artwork and release the paint buffers once drawing is over.
        ink.width = ink.height = 1;
        canvas.width = canvas.height = 1;
        canvas.classList.remove('is-hot');
        canvas.inert = true;
        canvas.tabIndex = -1;
        canvas.setAttribute('aria-hidden', 'true');
        canvas.removeAttribute('aria-keyshortcuts');
        document.body.classList.add('is-drawing-locked');
        updateTools();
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
        if (isOriginal) document.dispatchEvent(new Event('bmh:offer-closed'));
        try { sessionStorage.setItem('bmh-offer-closed', '1'); } catch (_) { /* Storage is optional. */ }
        const focusTarget = returnFocus && returnFocus !== document.body && returnFocus !== canvas && returnFocus.isConnected
            ? returnFocus : drawingLocked ? art.closest('main') : canvas;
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
            lockDrawing();
            await applyReturnedShield();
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
    else if (isOriginal) drawingOfferTimer = setTimeout(() => {
        drawingOfferTimer = null;
        if (!drawingStarted && !offerHasOpened && !drawingLocked) openOffer();
    }, 5000);
})();
