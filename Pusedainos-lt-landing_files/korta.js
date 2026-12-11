(function () {
    'use strict';

    var addBtn = document.getElementById('korta-add-link');
    var list = document.getElementById('korta-link-list');
    if (addBtn && list) {
        addBtn.addEventListener('click', function () {
            var row = list.querySelector('.korta-link-row');
            if (!row) { return; }
            var clone = row.cloneNode(true);
            var inputs = clone.querySelectorAll('input, select');
            inputs.forEach(function (el) {
                if (el.tagName === 'SELECT') {
                    el.selectedIndex = 0;
                } else {
                    el.value = '';
                }
            });
            list.appendChild(clone);
            var urlField = clone.querySelector('input[type="url"]');
            if (urlField) { urlField.focus(); }
        });
        list.addEventListener('click', function (e) {
            var btn = e.target.closest('[data-remove-link]');
            if (!btn) { return; }
            var rows = list.querySelectorAll('.korta-link-row');
            if (rows.length <= 1) {
                rows[0].querySelectorAll('input').forEach(function (el) { el.value = ''; });
                var urlField = rows[0].querySelector('input[type="url"]');
                if (urlField) { urlField.focus(); }
                return;
            }
            // Focus moves to the next row's × (or the previous one, or the
            // add button) instead of dropping to <body>.
            var row = btn.closest('.korta-link-row');
            var next = row.nextElementSibling || row.previousElementSibling;
            row.remove();
            var target = next ? next.querySelector('[data-remove-link]') : addBtn;
            if (target) { target.focus(); }
        });
    }

    var addVariant = document.getElementById('korta-add-variant');
    var variantList = document.getElementById('korta-variant-list');
    if (addVariant && variantList) {
        addVariant.addEventListener('click', function () {
            var row = variantList.querySelector('.korta-variant-row');
            if (!row) { return; }
            var clone = row.cloneNode(true);
            clone.querySelectorAll('input').forEach(function (el) { el.value = ''; });
            variantList.appendChild(clone);
            var nameField = clone.querySelector('input[type="text"]');
            if (nameField) { nameField.focus(); }
        });
        variantList.addEventListener('click', function (e) {
            var btn = e.target.closest('[data-remove-variant]');
            if (!btn) { return; }
            var rows = variantList.querySelectorAll('.korta-variant-row');
            if (rows.length <= 1) {
                rows[0].querySelectorAll('input').forEach(function (el) { el.value = ''; });
                var nameField = rows[0].querySelector('input[type="text"]');
                if (nameField) { nameField.focus(); }
                return;
            }
            var row = btn.closest('.korta-variant-row');
            var next = row.nextElementSibling || row.previousElementSibling;
            row.remove();
            var target = next ? next.querySelector('[data-remove-variant]') : addVariant;
            if (target) { target.focus(); }
        });
    }

    // The file picker's own row shows the chosen file name in Lithuanian,
    // and takes a dragged-in file (the real input is visually hidden).
    document.querySelectorAll('.korta-file input[type="file"]').forEach(function (input) {
        var picker = input.closest('.korta-file');
        var nameEl = picker.querySelector('.korta-file-name');
        if (nameEl) {
            input.addEventListener('change', function () {
                nameEl.textContent = input.files && input.files[0] ? input.files[0].name : 'Failas nepasirinktas';
            });
        }
        var row = picker.querySelector('.korta-file-row');
        if (!row || typeof DataTransfer === 'undefined') { return; }
        row.addEventListener('dragover', function (e) { e.preventDefault(); });
        row.addEventListener('drop', function (e) {
            e.preventDefault();
            var files = e.dataTransfer && e.dataTransfer.files;
            if (!files || !files.length) { return; }
            var dt = new DataTransfer();
            dt.items.add(files[0]);
            input.files = dt.files;
            input.dispatchEvent(new Event('change', { bubbles: true }));
        });
    });

    // Opening a page-level form disclosure hides its summary, so focus
    // moves to the form's first field instead of dropping to <body>.
    document.querySelectorAll('.korta-disclosure > summary').forEach(function (summary) {
        summary.addEventListener('click', function () {
            requestAnimationFrame(function () {
                var details = summary.parentElement;
                if (!details.open) { return; }
                var field = details.querySelector('input:not([type="hidden"]), select, textarea');
                if (field) { field.focus(); }
            });
        });
    });

    var previewInputs = document.querySelectorAll('[data-image-preview]');
    previewInputs.forEach(function (input) {
        input.addEventListener('change', function () {
            var form = input.form;
            if (!form) { return; }
            var wrap = form.querySelector('[data-image-preview-wrap]');
            var img = form.querySelector('[data-image-preview-target]');
            if (!wrap || !img) { return; }
            var file = input.files && input.files[0];
            if (img.dataset.objectUrl) {
                URL.revokeObjectURL(img.dataset.objectUrl);
                delete img.dataset.objectUrl;
            }
            if (!file || file.type.indexOf('image/') !== 0) {
                return;
            }
            var url = URL.createObjectURL(file);
            img.dataset.objectUrl = url;
            img.src = url;
            img.alt = file.name;
            wrap.hidden = false;
        });
    });

    // Pressing "Atsiskaityti" right after typing a quantity blurs the field
    // first, and its save would replace the link's navigation, so the save
    // carries next=checkout and cart.php goes on to checkout.
    var toCheckout = false;
    var checkoutLink = document.querySelector('.pd-summary a[href$="/checkout"]');
    if (checkoutLink) {
        checkoutLink.addEventListener('pointerdown', function () {
            toCheckout = true;
            setTimeout(function () { toCheckout = false; }, 1000);
        });
    }

    // Cart quantities save as soon as a field changes, so a new amount is
    // never lost on the way to checkout. The update button stays for no-JS;
    // style, not [hidden], because .korta-btn's display wins over hidden.
    document.querySelectorAll('.pd-cart-qty input').forEach(function (input) {
        var pending = false;
        function saveQty() {
            pending = false;
            if (!input.form) { return; }
            if (toCheckout && !input.form.querySelector('input[name="next"]')) {
                var next = document.createElement('input');
                next.type = 'hidden';
                next.name = 'next';
                next.value = 'checkout';
                input.form.appendChild(next);
            }
            if (input.form.requestSubmit) {
                input.form.requestSubmit();
            } else {
                input.form.submit();
            }
        }
        input.addEventListener('change', function () {
            // Arrow keys and the wheel fire change on every step while the
            // field still has focus, so those wait until it is left.
            if (document.activeElement === input) {
                pending = true;
                return;
            }
            saveQty();
        });
        input.addEventListener('blur', function () {
            if (pending) { saveQty(); }
        });
    });
    document.querySelectorAll('.pd-cart-update').forEach(function (btn) {
        btn.style.display = 'none';
    });

    // While a dialog overlay is open, the page behind it is inert, so Tab
    // and screen readers stay inside the dialog.
    function setPageInert(on) {
        document.querySelectorAll('.pd-skip-link, .korta-impersonate, .pd-marquee, .pd-top, .pd-artist-top, .pd-main-wrap, .pd-footer').forEach(function (el) {
            el.inert = on;
        });
    }

    var reducedMotion = false;
    try {
        reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (err) {}

    var shuffleBtn = document.getElementById('korta-shuffle-btn');
    var shuffleOverlay = document.getElementById('korta-shuffle');
    if (shuffleBtn && shuffleOverlay) {
        var lcd = shuffleOverlay.querySelector('[data-shuffle-lcd]');
        var reel = shuffleOverlay.querySelector('[data-shuffle-reel]');
        var caption = shuffleOverlay.querySelector('[data-shuffle-caption]');
        var openLink = shuffleOverlay.querySelector('[data-shuffle-open]');
        var closeBtns = shuffleOverlay.querySelectorAll('[data-shuffle-close]');
        var actionClose = shuffleOverlay.querySelector('.korta-shuffle-actions [data-shuffle-close]');
        var phrases = ['Maišoma...', 'Ieškom...', 'Dar ne...', 'Gal šita?'];
        var shuffleTimer = null;
        var shuffling = false;

        function merchCards() {
            return Array.prototype.slice.call(document.querySelectorAll('[data-merch-card]'));
        }

        function pickCard(list) {
            return list[Math.floor(Math.random() * list.length)];
        }

        function showShuffleCover(card) {
            reel.innerHTML = '';
            var src = card.getAttribute('data-image') || '';
            if (src) {
                var img = document.createElement('img');
                img.src = src;
                img.alt = '';
                img.className = 'korta-shuffle-cover';
                reel.appendChild(img);
            } else {
                // Image-less products show their name chip, as on the cards.
                var ph = document.createElement('div');
                ph.className = 'korta-shuffle-cover korta-merch-ph';
                var label = document.createElement('span');
                label.className = 'pd-merch-ph';
                label.setAttribute('aria-hidden', 'true');
                label.textContent = (card.getAttribute('data-title') || '').toUpperCase();
                ph.appendChild(label);
                reel.appendChild(ph);
            }
        }

        function landShuffle(card) {
            shuffleOverlay.classList.add('is-landed');
            if (lcd) { lcd.textContent = 'Pataikei!'; }
            var bits = [card.getAttribute('data-title') || ''];
            if (card.getAttribute('data-artist')) {
                bits.push(card.getAttribute('data-artist'));
            }
            if (card.getAttribute('data-price')) {
                bits.push(card.getAttribute('data-price'));
            }
            if (caption) { caption.textContent = bits.join(' · '); }
            if (openLink) { openLink.href = card.getAttribute('data-href') || '/merch'; }
            showShuffleCover(card);
            document.querySelectorAll('[data-merch-card].is-shuffle-win').forEach(function (el) {
                el.classList.remove('is-shuffle-win');
            });
            card.classList.add('is-shuffle-win');
            try {
                card.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
            } catch (err) {
                card.scrollIntoView(true);
            }
            shuffling = false;
            shuffleBtn.disabled = false;
        }

        function closeShuffle() {
            var hadFocus = shuffleOverlay.contains(document.activeElement);
            shuffleOverlay.hidden = true;
            setPageInert(false);
            if (shuffleTimer) {
                clearTimeout(shuffleTimer);
                shuffleTimer = null;
            }
            shuffling = false;
            shuffleBtn.disabled = merchCards().length === 0;
            if (hadFocus) { shuffleBtn.focus(); }
        }

        function runShuffle() {
            var list = merchCards();
            if (list.length === 0 || shuffling) { return; }
            shuffling = true;
            // Show the dialog and move focus into it before disabling the
            // button, or focus would drop to <body>.
            shuffleOverlay.hidden = false;
            setPageInert(true);
            if (actionClose) { actionClose.focus(); }
            shuffleBtn.disabled = true;
            shuffleOverlay.classList.remove('is-landed');
            if (lcd) { lcd.textContent = phrases[0]; }
            if (caption) { caption.textContent = ''; }
            if (openLink) { openLink.href = '#'; }

            if (reducedMotion) {
                landShuffle(pickCard(list));
                return;
            }

            var start = Date.now();
            var duration = 1500 + Math.floor(Math.random() * 800);
            function tick() {
                var elapsed = Date.now() - start;
                var card = pickCard(list);
                showShuffleCover(card);
                if (lcd) {
                    lcd.textContent = phrases[Math.min(phrases.length - 1, Math.floor(elapsed / 380))];
                }
                if (elapsed >= duration) {
                    landShuffle(card);
                    return;
                }
                // At most about six cover swaps a second, so the reel never
                // flashes more than three times a second.
                shuffleTimer = setTimeout(tick, Math.max(170, 45 + elapsed / 14));
            }
            tick();
        }

        shuffleBtn.addEventListener('click', runShuffle);
        closeBtns.forEach(function (btn) {
            btn.addEventListener('click', closeShuffle);
        });
        shuffleOverlay.addEventListener('click', function (e) {
            if (e.target === shuffleOverlay) {
                closeShuffle();
            }
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && !shuffleOverlay.hidden) {
                closeShuffle();
            }
        });

        if (document.documentElement.dataset.kortaLucky === '1') {
            setTimeout(runShuffle, 400);
        }
    }

    var inviteOverlay = document.getElementById('korta-merch-invite');
    if (inviteOverlay) {
        var inviteOpener = null;

        function openInvite(opener) {
            inviteOpener = opener || null;
            inviteOverlay.hidden = false;
            setPageInert(true);
            var field = inviteOverlay.querySelector('[data-merch-invite-focus]');
            if (field) { field.focus(); }
        }

        function closeInvite() {
            inviteOverlay.hidden = true;
            setPageInert(false);
            if (inviteOpener) { inviteOpener.focus(); }
        }

        document.querySelectorAll('[data-merch-invite]').forEach(function (btn) {
            btn.addEventListener('click', function () { openInvite(btn); });
        });
        inviteOverlay.querySelectorAll('[data-merch-invite-close]').forEach(function (btn) {
            btn.addEventListener('click', closeInvite);
        });
        inviteOverlay.addEventListener('click', function (e) {
            if (e.target === inviteOverlay) { closeInvite(); }
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && !inviteOverlay.hidden) { closeInvite(); }
        });
        if (!inviteOverlay.hidden) { openInvite(null); }
    }
})();
