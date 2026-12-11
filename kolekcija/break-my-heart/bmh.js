(() => {
    'use strict';
    const art = document.getElementById('bmh-art');
    const canvas = document.getElementById('bmh-spray');
    const pop = document.getElementById('bmh-pop');
    const closeButton = document.getElementById('bmh-x');
    if (!art || !canvas || !pop || !closeButton) return;

    const W = 1366, H = 768;
    const ctx = canvas.getContext('2d');
    const ink = document.createElement('canvas');
    ink.width = W;
    ink.height = H;
    const paint = ink.getContext('2d', { willReadFrequently: true });
    const shield = new Image();
    const undoButton = document.querySelector('[data-action="undo"]');
    const clearButton = document.querySelector('[data-action="clear"]');
    const history = [];
    let mask;
    let drawing = false;
    let activePointerId = null;
    let painted = false;
    let last = null;
    let cursor = null;
    let lastMove = 0;
    let lastPulse = 0;
    let frame = 0;
    let pendingRender = false;
    let offerQueued = false;
    let returnFocus = null;

    function updateTools() {
        if (undoButton) undoButton.disabled = history.length === 0;
        if (clearButton) clearButton.disabled = !painted;
        art.classList.toggle('is-painted', painted);
    }
    function remember() {
        history.push({ pixels: paint.getImageData(0, 0, W, H), painted });
        if (history.length > 6) history.shift();
    }
    function render() {
        pendingRender = false;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(ink, 0, 0, canvas.width, canvas.height);
        if (mask) {
            ctx.globalCompositeOperation = 'destination-in';
            ctx.drawImage(shield, 0, 0, canvas.width, canvas.height);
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
        const dpr = Math.min(devicePixelRatio || 1, 2);
        canvas.width = Math.max(1, Math.round(box.width * dpr));
        canvas.height = Math.max(1, Math.round(box.height * dpr));
        render();
    }
    function point(event) {
        const box = canvas.getBoundingClientRect();
        return { x: (event.clientX - box.left) / box.width * W, y: (event.clientY - box.top) / box.height * H };
    }
    function onShield(x, y) {
        const ix = Math.floor(x), iy = Math.floor(y);
        return !!mask && ix >= 0 && iy >= 0 && ix < W && iy < H && mask[iy * W + ix] > 80;
    }
    // Fine droplets over a very light mist: repeated passes build real pigment.
    function stamp(x, y) {
        if (!onShield(x, y)) return false;
        const mist = paint.createRadialGradient(x, y, 0, x, y, 27);
        mist.addColorStop(0, 'rgba(255,58,162,.045)');
        mist.addColorStop(.4, 'rgba(255,58,162,.018)');
        mist.addColorStop(1, 'rgba(255,58,162,0)');
        paint.fillStyle = mist;
        paint.fillRect(x - 27, y - 27, 54, 54);
        for (let i = 0; i < 100; i++) {
            const angle = Math.random() * Math.PI * 2;
            const reach = Math.min(34, Math.sqrt(-2 * Math.log(Math.max(.0001, Math.random()))) * 8.5);
            const px = x + Math.cos(angle) * reach;
            const py = y + Math.sin(angle) * reach;
            const radius = .22 + Math.random() * .65;
            paint.fillStyle = `rgba(255,${48 + Math.floor(Math.random() * 38)},${158 + Math.floor(Math.random() * 22)},${.2 + Math.random() * .48})`;
            paint.beginPath();
            paint.arc(px, py, radius, 0, Math.PI * 2);
            paint.fill();
        }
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
            updateTools();
            requestRender();
        }
    }
    function pulse(time) {
        if (!drawing) return;
        // Holding the can still should continue to deposit paint.
        if (time - lastMove > 45 && time - lastPulse > 36 && cursor && stamp(cursor.x, cursor.y)) {
            lastPulse = time;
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
    shield.onload = () => {
        const maskCanvas = document.createElement('canvas');
        maskCanvas.width = W;
        maskCanvas.height = H;
        const maskContext = maskCanvas.getContext('2d', { willReadFrequently: true });
        maskContext.drawImage(shield, 0, 0, W, H);
        const rgba = maskContext.getImageData(0, 0, W, H).data;
        mask = new Uint8Array(W * H);
        for (let i = 0; i < mask.length; i++) mask[i] = rgba[i * 4 + 3];
        fit();
    };
    // Register the load handler first, including when the image is cached.
    shield.src = '/break-my-heart/shield.webp';
    new ResizeObserver(fit).observe(canvas);
    updateTools();

    canvas.addEventListener('pointerdown', event => {
        if ((event.pointerType === 'mouse' && event.button !== 0) || drawing) return;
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
        if (drawing && event.pointerId !== activePointerId) return;
        const p = point(event);
        canvas.classList.toggle('is-hot', onShield(p.x, p.y));
        cursor = p;
        if (!drawing) return;
        lastMove = performance.now();
        const events = event.getCoalescedEvents ? event.getCoalescedEvents() : [];
        if (events.length) events.forEach(sample => sprayTo(point(sample)));
        else sprayTo(p);
    });
    canvas.addEventListener('pointerup', stopDraw);
    canvas.addEventListener('pointercancel', stopDraw);
    canvas.addEventListener('lostpointercapture', stopDraw);
    canvas.addEventListener('pointerleave', () => canvas.classList.remove('is-hot'));
    canvas.addEventListener('contextmenu', event => event.preventDefault());
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopDraw(); });
    canvas.addEventListener('keydown', event => {
        if (event.key !== 'Enter' || !mask) return;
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
    if (document.body.classList.contains('bmh--original')) {
        document.addEventListener('keydown', event => {
            if (event.defaultPrevented || event.isComposing || event.shiftKey || event.altKey || !pop.hidden) return;
            if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z') return;
            const target = event.target;
            if (target instanceof Element && (target.isContentEditable || target.closest('input, textarea, select'))) return;
            if (!history.length) return;
            event.preventDefault();
            undoDrawing();
        });
    }
    if (clearButton) clearButton.addEventListener('click', () => {
        if (!painted) return;
        remember();
        paint.clearRect(0, 0, W, H);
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

    function openOffer() {
        offerQueued = false;
        if (!pop.hidden) return;
        if (drawing) { offerQueued = true; return; }
        returnFocus = document.activeElement;
        document.body.classList.add('is-offer-open');
        art.closest('.pd-main-wrap').inert = true;
        pop.hidden = false;
        requestAnimationFrame(() => pop.classList.add('is-in'));
        closeButton.focus({ preventScroll: true });
    }
    function closeOffer() {
        pop.classList.remove('is-in');
        pop.hidden = true;
        document.body.classList.remove('is-offer-open');
        art.closest('.pd-main-wrap').inert = false;
        try { sessionStorage.setItem('bmh-offer-closed', '1'); } catch (_) { /* Storage is optional. */ }
        if (returnFocus && returnFocus !== document.body && returnFocus.isConnected) returnFocus.focus({ preventScroll: true });
        else canvas.focus({ preventScroll: true });
    }
    closeButton.addEventListener('click', closeOffer);
    document.querySelectorAll('[data-action="offer"]').forEach(button => button.addEventListener('click', openOffer));
    document.addEventListener('keydown', event => {
        if (pop.hidden) return;
        if (event.key === 'Escape') { event.preventDefault(); closeOffer(); }
        if (event.key === 'Tab') {
            const targets = [...pop.querySelectorAll('a[href], button')];
            const first = targets[0], lastTarget = targets[targets.length - 1];
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); lastTarget.focus(); }
            else if (!event.shiftKey && document.activeElement === lastTarget) { event.preventDefault(); first.focus(); }
        }
    });
    if (new URLSearchParams(location.search).get('offer') === '1') openOffer();
    else if (!document.body.classList.contains('bmh--alt')) setTimeout(() => {
        let closed = false;
        try { closed = sessionStorage.getItem('bmh-offer-closed') === '1'; } catch (_) { /* Storage is optional. */ }
        if (!closed) openOffer();
    }, 12000);
})();
