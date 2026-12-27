/* =========================================================
   pricing-engine-sharing · shared slide runtime
   1. Scales the fixed 1280x720 canvas to its container.
   2. Step engine: <main class="slide" data-steps="N">; every element with
      data-step="k" gets class "on" once the current step >= k.
      Forward keys (→ / Space / PageDown / ↓) advance steps first and only
      reach the framework (next slide) when the slide's steps are exhausted.
   3. Click-to-reveal: any [data-reveal] element toggles class "revealed".
   ========================================================= */
(function () {
    var W = 1280, H = 720;

    /* 0. Styles: the framework's dev server serves .css as text/plain, which browsers
       refuse as a stylesheet, so (like the other decks) fetch the CSS and inline it.
       Styles go right after this script so each slide's own <style> still overrides. */
    var self = document.currentScript;
    var hide = document.createElement('style');
    hide.textContent = 'body{visibility:hidden}';
    document.head.appendChild(hide);
    function reveal() { if (hide.parentNode) hide.parentNode.removeChild(hide); }
    var styled = Promise.all(['../theme.css', '../deck.css'].map(function (u) {
        return fetch(u).then(function (r) { return r.ok ? r.text() : ''; }).catch(function () { return ''; });
    })).then(function (sheets) {
        var anchor = self ? self.nextSibling : null;
        sheets.forEach(function (css) {
            var s = document.createElement('style');
            s.textContent = css;
            document.head.insertBefore(s, anchor);
        });
        reveal();
    });
    setTimeout(reveal, 3000);

    function fit() {
        var slide = document.querySelector('.slide');
        if (!slide) return;
        slide.style.transform = 'scale(' + Math.min(innerWidth / W, innerHeight / H) + ')';
    }
    addEventListener('resize', fit);

    var listeners = [];
    var Deck = {
        step: 0,
        max: 0,
        onStep: function (fn) { listeners.push(fn); },
        go: function (n) {
            n = Math.max(0, Math.min(Deck.max, n));
            if (n === Deck.step) return false;
            Deck.step = n;
            render();
            return true;
        },
        /* resolves once theme.css + deck.css are applied (use for layout measurements) */
        styled: styled,
        sleep: function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); },
        /* animate a number inside el from its current value to `to` */
        countUp: function (el, to, opts) {
            opts = opts || {};
            var decimals = opts.decimals == null ? 0 : opts.decimals;
            var dur = opts.duration || 900;
            var from = parseFloat(String(el.dataset.v || '0')) || 0;
            var t0 = performance.now();
            el.dataset.v = to;
            function tick(t) {
                var p = Math.min(1, (t - t0) / dur);
                var e = 1 - Math.pow(1 - p, 3);
                var v = from + (to - from) * e;
                el.textContent = (opts.prefix || '') + v.toLocaleString('en-US', {
                    minimumFractionDigits: decimals, maximumFractionDigits: decimals
                }) + (opts.suffix || '');
                if (p < 1) requestAnimationFrame(tick);
            }
            requestAnimationFrame(tick);
        }
    };
    window.Deck = Deck;

    function render() {
        document.querySelectorAll('[data-step]').forEach(function (el) {
            el.classList.toggle('on', Deck.step >= Number(el.dataset.step));
        });
        var dots = document.querySelectorAll('.stepper .dots i');
        dots.forEach(function (d, i) { d.classList.toggle('on', i < Deck.step); });
        listeners.forEach(function (fn) { fn(Deck.step); });
    }

    function toTop(key) {
        try {
            if (window.top !== window) {
                window.top.document.dispatchEvent(new CustomEvent('slide-keydown', { detail: { key: key } }));
            }
        } catch (e) { /* cross-origin: ignore */ }
    }

    /* capture phase on window runs before the framework's document listener */
    addEventListener('keydown', function (e) {
        var k = e.key;
        var t = e.target || {};
        if (t.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(t.tagName || '')) return;
        var fwd = k === 'ArrowRight' || k === ' ' || k === 'PageDown' || k === 'ArrowDown';
        var back = k === 'ArrowLeft' || k === 'PageUp' || k === 'ArrowUp';
        if (!fwd && !back) return;
        if ((fwd && Deck.step < Deck.max) || (back && Deck.step > 0)) {
            e.preventDefault();
            e.stopImmediatePropagation();
            Deck.go(Deck.step + (fwd ? 1 : -1));
            return;
        }
        /* steps exhausted: the framework bridges only arrows/space, so map clicker keys */
        if (k === 'PageDown' || k === 'ArrowDown') { e.preventDefault(); toTop('ArrowRight'); }
        if (k === 'PageUp' || k === 'ArrowUp') { e.preventDefault(); toTop('ArrowLeft'); }
    }, true);

    document.addEventListener('click', function (e) {
        var r = e.target.closest && e.target.closest('[data-reveal]');
        if (r) r.classList.toggle('revealed');
    });

    function buildStepper(slide) {
        var box = document.createElement('div');
        box.className = 'stepper';
        var prev = document.createElement('button');
        prev.type = 'button'; prev.textContent = '‹'; prev.title = '上一步';
        var next = document.createElement('button');
        next.type = 'button'; next.textContent = '›'; next.title = '下一步（→ / 空格）';
        var dots = document.createElement('span');
        dots.className = 'dots';
        for (var i = 0; i < Deck.max; i++) dots.appendChild(document.createElement('i'));
        prev.addEventListener('click', function () { Deck.go(Deck.step - 1); });
        next.addEventListener('click', function () { Deck.go(Deck.step + 1); });
        box.appendChild(prev); box.appendChild(dots); box.appendChild(next);
        slide.appendChild(box);
    }

    /* Only the main slide frame takes keyboard focus; thumbnail frames are small. */
    function isMainFrame() {
        var fe = null;
        try { fe = window.frameElement; } catch (e) { return false; }
        return !fe || fe.getBoundingClientRect().width >= 640;
    }

    document.addEventListener('DOMContentLoaded', function () {
        fit();
        var slide = document.querySelector('.slide');
        if (!slide) return;
        Deck.max = Number(slide.dataset.steps || 0);
        if (Deck.max > 0) buildStepper(slide);
        render();
        if (isMainFrame()) {
            setTimeout(function () { try { window.focus(); } catch (e) { /* ignore */ } }, 60);
        }
    });
})();
