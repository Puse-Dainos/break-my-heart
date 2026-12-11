/**
 * Pusė Dainos - window chrome
 *
 *  - Closable windows ([data-window]). A closed window stays hidden only
 *    until the page is reloaded.
 *  - Esc closes a window only from its own title-bar control, and focus
 *    moves to <main> when the closed window held it.
 *  - Desktop only (>= 1024px, fine pointer): drag windows by the title bar
 *    and raise the active one. Positions reset on resize.
 *  - Share buttons ([data-share-url]) with a copy-to-clipboard fallback,
 *    and copy buttons ([data-copy-url]) that only copy, never share.
 *  - Artist hero height in --pd-hero-h, so the tall-screen pin keeps its
 *    buttons in view (pd.css).
 *  - Page address check on the save form ([data-slug-input]): 300 ms after
 *    typing stops, asks the server and flips the LCD status.
 *  - Home carousel ([data-carousel]): the track scroll-snaps on its own;
 *    this adds the arrows, the numbered dots, arrow keys and the "2 / 4"
 *    count in the title bar. No autoplay.
 */
(function () {
    'use strict';

    var ANIM_MS = 120;

    var reducedMotion = window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : { matches: false };
    var desktop = window.matchMedia
        ? window.matchMedia('(min-width: 1024px) and (pointer: fine)')
        : { matches: false };

    var windows = Array.prototype.slice.call(document.querySelectorAll('[data-window]'));

    var hero = document.querySelector('.pd-artist-left');
    if (hero && 'ResizeObserver' in window) {
        new ResizeObserver(function () {
            hero.style.setProperty('--pd-hero-h', hero.offsetHeight + 'px');
        }).observe(hero);
    }

    function resetPosition(win) {
        win.style.translate = '';
        win.removeAttribute('data-dx');
        win.removeAttribute('data-dy');
        win.classList.remove('is-raised');
    }

    function closeWindow(win) {
        if (win.hidden || win.classList.contains('is-closing')) { return; }

        var hadFocus = win.contains(document.activeElement);
        var finish = function () {
            win.hidden = true;
            win.classList.remove('is-closing');
            resetPosition(win);
            if (hadFocus) {
                var main = document.getElementById('pd-main');
                if (main) { main.focus({ preventScroll: true }); }
            }
        };

        if (reducedMotion.matches) {
            finish();
        } else {
            win.classList.add('is-closing');
            setTimeout(finish, ANIM_MS);
        }
    }

    document.addEventListener('click', function (e) {
        var closeBtn = e.target.closest('[data-window-close]');
        if (!closeBtn) { return; }
        var win = closeBtn.closest('[data-window]');
        if (win) {
            e.preventDefault();
            closeWindow(win);
        }
    });

    document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape' || e.defaultPrevented) { return; }
        var active = document.activeElement;
        if (!active || active === document.body) { return; }
        if (/^(INPUT|SELECT|TEXTAREA)$/.test(active.tagName)) { return; }
        // Esc inside a window's content (e.g. on an artist link) must not hide it.
        var win = active.closest('.pd-win-bar') ? active.closest('[data-window]') : null;
        if (win && !win.hidden) {
            e.preventDefault();
            closeWindow(win);
        }
    });

    // -----------------------------------------------------------------
    // Desktop dragging. The offset lives in the CSS translate property, so
    // the windows' own rotate/scale values are left alone.
    // -----------------------------------------------------------------

    var drag = null;

    function raise(win) {
        windows.forEach(function (w) {
            if (w !== win) { w.classList.remove('is-raised'); }
        });
        win.classList.add('is-raised');
    }

    function syncDraggable() {
        windows.forEach(function (win) {
            win.classList.toggle('is-draggable', desktop.matches);
        });
    }
    syncDraggable();

    windows.forEach(function (win) {
        var bar = win.querySelector('.pd-win-bar');
        if (!bar) { return; }

        win.addEventListener('pointerdown', function () {
            if (desktop.matches) { raise(win); }
        });
        win.addEventListener('focusin', function () {
            if (desktop.matches) { raise(win); }
        });

        bar.addEventListener('pointerdown', function (e) {
            if (!desktop.matches || e.button !== 0 || e.target.closest('button, a')) { return; }
            drag = {
                win: win,
                startX: e.clientX,
                startY: e.clientY,
                baseX: parseFloat(win.getAttribute('data-dx') || '0'),
                baseY: parseFloat(win.getAttribute('data-dy') || '0'),
                pointerId: e.pointerId
            };
            win.classList.add('is-dragging');
            bar.setPointerCapture(e.pointerId);
            e.preventDefault();
        });

        bar.addEventListener('pointermove', function (e) {
            if (!drag || drag.win !== win || e.pointerId !== drag.pointerId) { return; }
            var dx = drag.baseX + e.clientX - drag.startX;
            var dy = drag.baseY + e.clientY - drag.startY;
            win.setAttribute('data-dx', String(dx));
            win.setAttribute('data-dy', String(dy));
            win.style.translate = dx + 'px ' + dy + 'px';
        });

        var endDrag = function (e) {
            if (!drag || drag.win !== win) { return; }
            win.classList.remove('is-dragging');
            try { bar.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
            drag = null;
        };
        bar.addEventListener('pointerup', endDrag);
        bar.addEventListener('pointercancel', endDrag);
    });

    var resizeTimer = null;
    window.addEventListener('resize', function () {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(function () {
            windows.forEach(resetPosition);
            syncDraggable();
        }, 150);
    });

    // -----------------------------------------------------------------
    // Share buttons
    // -----------------------------------------------------------------

    // The live region exists (empty) from the start: screen readers only
    // announce changes to a region that was already in the page.
    var toastEl = document.createElement('div');
    toastEl.className = 'pd-toast';
    toastEl.setAttribute('role', 'status');
    toastEl.setAttribute('aria-live', 'polite');
    document.body.appendChild(toastEl);
    var toastTimer = null;
    var toastShowTimer = null;

    function showToast(message) {
        toastEl.textContent = '';
        clearTimeout(toastShowTimer);
        clearTimeout(toastTimer);
        toastShowTimer = setTimeout(function () {
            toastEl.textContent = message;
            toastEl.classList.add('is-visible');
            toastTimer = setTimeout(function () {
                toastEl.classList.remove('is-visible');
            }, 3000);
        }, 50);
    }

    function fallbackCopy(text) {
        try {
            var ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.top = '-1000px';
            document.body.appendChild(ta);
            ta.select();
            var ok = document.execCommand('copy');
            document.body.removeChild(ta);
            return ok;
        } catch (err) {
            return false;
        }
    }

    function copyUrl(url) {
        var done = function () { showToast('NUORODA NUKOPIJUOTA'); };
        var fail = function () { showToast(fallbackCopy(url) ? 'NUORODA NUKOPIJUOTA' : url); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(url).then(done, fail);
        } else {
            fail();
        }
    }

    document.addEventListener('click', function (e) {
        // "Kopijuoti nuorodą" says copy, so it copies even where the
        // phone's share sheet is available.
        var copyBtn = e.target.closest('[data-copy-url]');
        if (copyBtn) {
            e.preventDefault();
            copyUrl(copyBtn.getAttribute('data-copy-url') || window.location.href);
            return;
        }

        var btn = e.target.closest('[data-share-url]');
        if (!btn) { return; }
        e.preventDefault();
        var url = btn.getAttribute('data-share-url') || window.location.href;
        var title = btn.getAttribute('data-share-title') || document.title;

        if (navigator.share) {
            navigator.share({ title: title, url: url }).catch(function () {});
            return;
        }
        copyUrl(url);
    });

    // -----------------------------------------------------------------
    // Page address check. Only the newest answer counts, so a slow reply
    // for an earlier spelling never overwrites the current one.
    // -----------------------------------------------------------------

    var slugInput = document.querySelector('[data-slug-input]');
    var slugStatus = document.querySelector('[data-slug-status]');
    if (slugInput && slugStatus && window.fetch) {
        var slugLabels = { free: 'LAISVAS ✓', taken: 'UŽIMTAS', reserved: 'UŽIMTAS', invalid: 'NETINKAMAS' };
        var slugStates = { free: 'free', taken: 'taken', reserved: 'taken', invalid: 'invalid' };
        var slugCheckUrl = slugInput.getAttribute('data-slug-check') || '';
        var slugTimer = null;
        var slugSeq = 0;

        slugInput.addEventListener('input', function () {
            clearTimeout(slugTimer);
            slugStatus.classList.add('is-busy');
            slugTimer = setTimeout(function () {
                var seq = ++slugSeq;
                fetch(slugCheckUrl + encodeURIComponent(slugInput.value), {
                    credentials: 'same-origin',
                    headers: { Accept: 'application/json' }
                })
                    .then(function (res) { return res.ok ? res.json() : null; })
                    .then(function (data) {
                        if (seq !== slugSeq) { return; }
                        slugStatus.classList.remove('is-busy');
                        if (!data || !slugLabels[data.status]) { return; }
                        var state = slugStates[data.status];
                        if (slugStatus.textContent !== slugLabels[data.status]) {
                            slugStatus.textContent = slugLabels[data.status];
                        }
                        if (slugStatus.getAttribute('data-state') !== state) {
                            slugStatus.classList.add('is-live');
                            slugStatus.setAttribute('data-state', state);
                        }
                    })
                    .catch(function () {
                        if (seq === slugSeq) { slugStatus.classList.remove('is-busy'); }
                    });
            }, 300);
        });
    }

    // -----------------------------------------------------------------
    // Home carousel. The slide nearest the track's left edge is current.
    // -----------------------------------------------------------------

    Array.prototype.forEach.call(document.querySelectorAll('[data-carousel]'), function (carousel) {
        var track = carousel.querySelector('[data-carousel-track]');
        var nav = carousel.querySelector('[data-carousel-nav]');
        var slides = carousel.querySelectorAll('[data-carousel-slide]');
        if (!track || !nav || slides.length < 2) { return; }
        var dots = nav.querySelectorAll('[data-carousel-dot]');
        var meta = carousel.querySelector('.pd-win-meta');
        var current = 0;
        nav.hidden = false;

        function go(index) {
            var n = (index + slides.length) % slides.length;
            track.scrollTo({ left: slides[n].offsetLeft - track.offsetLeft, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
        }

        function mark(index) {
            if (index === current) { return; }
            current = index;
            Array.prototype.forEach.call(dots, function (dot, i) {
                dot.classList.toggle('is-active', i === index);
                if (i === index) { dot.setAttribute('aria-current', 'true'); } else { dot.removeAttribute('aria-current'); }
            });
            if (meta) {
                var pad = function (n) { return (n < 10 ? '0' : '') + n; };
                meta.textContent = pad(index + 1) + ' / ' + pad(slides.length);
            }
        }

        var ticking = false;
        track.addEventListener('scroll', function () {
            if (ticking) { return; }
            ticking = true;
            window.requestAnimationFrame(function () {
                ticking = false;
                var width = track.clientWidth || 1;
                mark(Math.max(0, Math.min(slides.length - 1, Math.round(track.scrollLeft / width))));
            });
        }, { passive: true });

        var timer = null;
        function arm() {
            if (timer) { window.clearInterval(timer); }
            timer = window.setInterval(function () { go(current + 1); }, 5000);
        }

        nav.addEventListener('click', function (e) {
            var dot = e.target.closest('[data-carousel-dot]');
            if (dot) { go(parseInt(dot.getAttribute('data-carousel-dot'), 10) || 0); arm(); return; }
            if (e.target.closest('[data-carousel-prev]')) { go(current - 1); arm(); return; }
            if (e.target.closest('[data-carousel-next]')) { go(current + 1); arm(); }
        });

        track.addEventListener('keydown', function (e) {
            if (e.target !== track) { return; }
            if (e.key === 'ArrowRight') { e.preventDefault(); go(current + 1); arm(); }
            if (e.key === 'ArrowLeft') { e.preventDefault(); go(current - 1); arm(); }
        });

        carousel.addEventListener('mouseenter', function () {
            if (timer) { window.clearInterval(timer); timer = null; }
        });
        carousel.addEventListener('mouseleave', arm);
        document.addEventListener('visibilitychange', function () {
            if (document.hidden) {
                if (timer) { window.clearInterval(timer); timer = null; }
            } else {
                arm();
            }
        });
        arm();
    });
})();
