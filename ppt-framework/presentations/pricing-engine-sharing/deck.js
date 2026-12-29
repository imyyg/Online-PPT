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
    /* web fonts + icons (same CDNs as the ai-coding-2 deck); text falls back to
       system fonts and icons are decorative only, so an offline venue still works */
    [
        'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;700&family=Noto+Sans+SC:wght@500;700;900&display=swap',
        'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css'
    ].forEach(function (href) {
        /* media=print keeps the CDN stylesheet from blocking first paint (it took ~2s
           here, and can hang on a restricted network); switch it on once loaded */
        var l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = href;
        l.media = 'print';
        l.onload = function () { l.media = 'all'; };
        document.head.appendChild(l);
    });
    /* Hide the page and freeze transitions until the stylesheets are applied.
       Without the freeze, .fx elements would start at opacity 1 (no CSS yet) and
       then visibly fade out to their hidden state once deck.css lands. */
    var hide = document.createElement('style');
    hide.textContent = 'body{visibility:hidden}*,*::before,*::after{transition:none!important}';
    document.head.appendChild(hide);
    /* Critical rule, applied synchronously: step content stays hidden even if the
       page is revealed before deck.css arrives (the framework loads ~20 thumbnail
       iframes at once, so the stylesheet fetch can take several seconds). */
    var critical = document.createElement('style');
    critical.textContent = '.slide .fx:not(.on){opacity:0;transform:translateY(14px)}';
    document.head.appendChild(critical);
    function reveal() {
        if (!hide.parentNode) return;
        if (document.body) void document.body.offsetWidth; /* commit styles without transitions */
        /* setTimeout rather than rAF: rAF is paused while the iframe is not painting */
        setTimeout(function () {
            if (hide.parentNode) hide.parentNode.removeChild(hide);
        }, 0);
    }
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
    /* last resort if a stylesheet request hangs (a failed request reveals immediately) */
    setTimeout(reveal, 10000);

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

    /* Step keys. Returns true when the key was consumed by a step. */
    function handleKey(e) {
        var k = e.key;
        var t = e.target || {};
        if (e.ctrlKey || e.metaKey || e.altKey) return false;
        if (t.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(t.tagName || '')) return false;
        var fwd = k === 'ArrowRight' || k === ' ' || k === 'PageDown' || k === 'ArrowDown';
        var back = k === 'ArrowLeft' || k === 'PageUp' || k === 'ArrowUp';
        if (!fwd && !back) return false;
        if ((fwd && Deck.step < Deck.max) || (back && Deck.step > 0)) {
            e.preventDefault();
            e.stopImmediatePropagation();
            Deck.go(Deck.step + (fwd ? 1 : -1));
            return true;
        }
        /* steps exhausted: the framework only knows arrows/space, so map clicker keys */
        if (k === 'PageDown' || k === 'ArrowDown') { e.preventDefault(); toTop('ArrowRight'); }
        if (k === 'PageUp' || k === 'ArrowUp') { e.preventDefault(); toTop('ArrowLeft'); }
        return false;
    }

    /* 1) focus inside the slide (after a click): capture on our own window runs
          before the framework's listener on this document */
    addEventListener('keydown', handleKey, true);

    /* 2) focus still on the framework page (the usual case right after turning a
          page, since browsers refuse programmatic focus into an iframe without a
          user gesture): listen on the parent window in capture phase, so steps run
          before the framework turns the page. Only the newest main-size frame
          answers, and the listener is removed when this slide unloads. */
    function attachParentKeys() {
        var host;
        try {
            if (window.parent === window) return;
            host = window.parent;
            void host.document; /* throws when cross-origin */
        } catch (err) { return; }
        var token = {};
        host.__deckActiveSlide = token;
        function onParentKey(e) {
            if (host.__deckActiveSlide !== token) return;
            if (!window.frameElement || !window.frameElement.isConnected) return;
            handleKey(e);
        }
        host.addEventListener('keydown', onParentKey, true);
        addEventListener('pagehide', function () {
            host.removeEventListener('keydown', onParentKey, true);
            if (host.__deckActiveSlide === token) host.__deckActiveSlide = null;
        });
    }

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
        if (slide.hasAttribute('data-particles')) {
            var box = document.createElement('div');
            box.className = 'particles';
            for (var p = 0; p < 36; p++) {
                var dot = document.createElement('i');
                dot.style.left = (Math.random() * 100) + '%';
                dot.style.animationDuration = (6 + Math.random() * 6) + 's';
                dot.style.animationDelay = (-Math.random() * 10) + 's';
                box.appendChild(dot);
            }
            slide.insertBefore(box, slide.firstChild);
        }
        Deck.max = Number(slide.dataset.steps || 0);
        if (Deck.max > 0) buildStepper(slide);
        render();
        if (isMainFrame()) {
            attachParentKeys();
            setTimeout(function () { try { window.focus(); } catch (e) { /* ignore */ } }, 60);
        }
    });
})();
