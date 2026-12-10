/*
 * Fig: tiny helper library for the interactive figures on Rank Zero.
 *
 *   Fig.register("name", function (root, api) { ... return { redraw: fn } });
 *
 * Markup: <figure class="fig" data-fig="name"> ... </figure>. A figure is
 * initialised the first time it scrolls near the viewport. Use only ES2017
 * syntax (no optional chaining) so older browsers keep working.
 */
(function () {
  "use strict";
  var registry = {};
  var instances = [];
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }

  function colors() {
    return {
      bg: cssVar("--bg-2"), bg3: cssVar("--bg-3"), page: cssVar("--bg"), text: cssVar("--text"), text2: cssVar("--text-2"),
      muted: cssVar("--muted"), line: cssVar("--line"), line2: cssVar("--line-2"), accent: cssVar("--accent"),
      accent2: cssVar("--accent-2"), accent3: cssVar("--accent-3"), accent4: cssVar("--accent-4"), danger: cssVar("--danger"),
      mono: cssVar("--font-mono") || "monospace", head: cssVar("--font-head") || "sans-serif", body: cssVar("--font-body") || "sans-serif"
    };
  }

  // HiDPI canvas. Returns {ctx, w, h}; w and h are CSS pixels. onResize is called after each resize,
  // and once right after creation, asynchronously: a figure usually writes `var cv = Fig.canvas(...)`
  // and its draw function reads `cv` and other state set up after this call, so calling it
  // synchronously here would run draw before the figure exists.
  function canvas(el, height, onResize) {
    var ctx = el.getContext("2d");
    var state = { ctx: ctx, w: 0, h: height, el: el };
    var ready = false;
    function size() {
      var w = el.parentElement.clientWidth || 600;
      var h = typeof height === "function" ? height(w) : height;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      el.style.height = h + "px";
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      state.w = w; state.h = h;
      if (onResize && ready) {
        try { onResize(state); } catch (e) { console.error("Fig: redraw failed", e); }
      }
    }
    size();
    setTimeout(function () { ready = true; size(); }, 0);
    var t = null;
    window.addEventListener("resize", function () { clearTimeout(t); t = setTimeout(size, 120); });
    state.resize = size;
    return state;
  }

  // Animation loop that only runs while the figure is on screen.
  function loop(root, frame) {
    var running = false, visible = false, raf = 0, last = 0;
    function tick(ts) {
      if (!running || !visible) { raf = 0; return; }
      var dt = last ? Math.min((ts - last) / 1000, 0.05) : 0.016;
      last = ts;
      if (frame(dt) === false) { running = false; raf = 0; return; }
      raf = requestAnimationFrame(tick);
    }
    function kick() { if (running && visible && !raf) { last = 0; raf = requestAnimationFrame(tick); } }
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; kick(); }).observe(root);
    } else { visible = true; }
    return {
      start: function () { running = true; kick(); },
      stop: function () { running = false; },
      get running() { return running; }
    };
  }

  function fmt(v, f) {
    if (!f) return String(v);
    if (f === "int") return String(Math.round(v));
    if (f.indexOf("fixed:") === 0) return Number(v).toFixed(+f.slice(6));
    if (f === "pow10") return "1e" + Number(v).toFixed(1);
    if (f === "x") return v + "×";
    if (f === "pct") return Math.round(v * 100) + "%";
    return String(v);
  }

  // Controls: <input type=range data-param=lr data-format="fixed:3">, <div class=seg data-param=opt><button data-value=..>,
  // <input type=checkbox data-param=..>, <button class=fbtn data-action=play>.
  function bind(root, onChange) {
    var api = { values: {}, on: {} };
    root.querySelectorAll("input[data-param]").forEach(function (inp) {
      var name = inp.getAttribute("data-param");
      var out = inp.parentElement.querySelector("output");
      function read() {
        var v = inp.type === "checkbox" ? inp.checked : parseFloat(inp.value);
        api.values[name] = v;
        if (out) out.textContent = fmt(v, inp.getAttribute("data-format"));
        return v;
      }
      read();
      inp.addEventListener("input", function () { read(); if (onChange) onChange(name, api.values[name]); });
    });
    root.querySelectorAll(".seg[data-param]").forEach(function (seg) {
      var name = seg.getAttribute("data-param");
      var btns = seg.querySelectorAll("button");
      btns.forEach(function (b) {
        if (b.classList.contains("on")) api.values[name] = b.getAttribute("data-value");
        b.addEventListener("click", function () {
          btns.forEach(function (x) { x.classList.remove("on"); });
          b.classList.add("on");
          api.values[name] = b.getAttribute("data-value");
          if (onChange) onChange(name, api.values[name]);
        });
      });
      if (api.values[name] === undefined && btns.length) { btns[0].classList.add("on"); api.values[name] = btns[0].getAttribute("data-value"); }
    });
    root.querySelectorAll("[data-action]").forEach(function (b) {
      b.addEventListener("click", function () { if (onChange) onChange("action:" + b.getAttribute("data-action"), b); });
    });
    api.get = function (n) { return api.values[n]; };
    api.set = function (n, v) {
      var inp = root.querySelector('input[data-param="' + n + '"]');
      if (inp) { inp.value = v; inp.dispatchEvent(new Event("input")); }
    };
    return api;
  }

  // Seeded PRNG so "random" figures look the same on every load.
  function rng(seed) {
    var s = seed >>> 0 || 1;
    var r = function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e9) / 1e9; };
    r.normal = function () { var u = r() || 1e-9, v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    return r;
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));   // a negative radius throws; narrow phones can ask for a negative width
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function withAlpha(color, a) {
    if (!color) return "rgba(0,0,0," + a + ")";
    if (color[0] === "#") {
      var c = color.slice(1);
      if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
      var n = parseInt(c, 16);
      return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")";
    }
    return color;
  }

  var dataCache = {};
  // Fetch a JSON file once per page; every figure that asks for it shares the promise.
  function data(url) {
    if (!dataCache[url]) dataCache[url] = fetch(url).then(function (r) { if (!r.ok) throw new Error(url + " " + r.status); return r.json(); });
    return dataCache[url];
  }
  function softmax(xs) {
    var m = -Infinity, i, s = 0, out = new Array(xs.length);
    for (i = 0; i < xs.length; i++) if (xs[i] > m) m = xs[i];
    for (i = 0; i < xs.length; i++) { out[i] = isFinite(xs[i]) ? Math.exp(xs[i] - m) : 0; s += out[i]; }
    for (i = 0; i < xs.length; i++) out[i] /= s;
    return out;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  // Show a token with its leading space and newlines visible.
  function showTok(t) { return esc(t).replace(/ /g, "␣").replace(/\n/g, "↵"); }

  // Easing and interpolation for animated transitions between the steps of a narrated figure.
  function ease(t) { t = Math.max(0, Math.min(1, t)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  // A narrated figure: Back / Next / Play buttons and a caption per step, in the style of an explainer video.
  // Markup: <div class="fig-steps"></div> anywhere inside the figure. steps: array of caption HTML strings.
  // onChange(i, from) is called whenever the step changes; the figure animates from state `from` to state `i`.
  function stepper(root, steps, onChange, opts) {
    opts = opts || {};
    var host = root.querySelector(".fig-steps");
    if (!host) { host = document.createElement("div"); host.className = "fig-steps"; var st = root.querySelector(".fig-stage"); st.parentNode.insertBefore(host, st.nextSibling); }
    host.innerHTML = '<div class="step-cap" aria-live="polite"></div><div class="step-nav"><button type="button" class="fbtn step-back" aria-label="previous step">◀ Back</button>' +
      '<span class="step-dots"></span><button type="button" class="fbtn step-next" aria-label="next step">Next ▶</button><button type="button" class="fbtn step-play">▶ Play</button></div>';
    var cap = host.querySelector(".step-cap"), dots = host.querySelector(".step-dots"), back = host.querySelector(".step-back"), next = host.querySelector(".step-next"), play = host.querySelector(".step-play");
    var i = 0, timer = null, hold = opts.hold || 4200;
    dots.innerHTML = steps.map(function (_, k) { return '<button type="button" class="step-dot" data-k="' + k + '" aria-label="step ' + (k + 1) + '"></button>'; }).join("");
    function render() {
      cap.innerHTML = '<span class="step-n">' + (i + 1) + ' / ' + steps.length + '</span>' + steps[i];
      back.disabled = i === 0; next.disabled = i === steps.length - 1;
      dots.querySelectorAll(".step-dot").forEach(function (d, k) { d.classList.toggle("on", k === i); d.classList.toggle("done", k < i); });
      play.textContent = timer ? "❚❚ Pause" : (i === steps.length - 1 ? "↺ Replay" : "▶ Play");
      if (window.renderMathInElement && cap.textContent.indexOf("\\(") >= 0) {
        try { window.renderMathInElement(cap, { delimiters: [{ left: "\\(", right: "\\)", display: false }], throwOnError: false }); } catch (e) {}
      }
    }
    function go(j, fromPlay) {
      j = Math.max(0, Math.min(steps.length - 1, j));
      if (!fromPlay) stop();
      var from = i; i = j; render(); onChange(i, from);
    }
    function stop() { if (timer) { clearInterval(timer); timer = null; render(); } }
    function start() {
      if (i === steps.length - 1) go(0, true);
      timer = setInterval(function () { if (i >= steps.length - 1) { stop(); return; } go(i + 1, true); }, hold);
      render();
    }
    back.addEventListener("click", function () { go(i - 1); });
    next.addEventListener("click", function () { go(i + 1); });
    play.addEventListener("click", function () { if (timer) stop(); else start(); });
    dots.addEventListener("click", function (e) { var k = e.target.getAttribute("data-k"); if (k !== null) go(+k); });
    host.tabIndex = 0;
    host.addEventListener("keydown", function (e) { if (e.key === "ArrowRight") { go(i + 1); e.preventDefault(); } if (e.key === "ArrowLeft") { go(i - 1); e.preventDefault(); } });
    render();
    return { go: go, get i() { return i; }, stop: stop, n: steps.length };
  }
  // A 0 -> 1 tween driven by requestAnimationFrame. tween(ms, frame(t), done)
  function tween(ms, frame, done) {
    var t0 = null, raf;
    if (reduced) { frame(1); if (done) done(); return { cancel: function () {} }; }
    function tick(ts) { if (t0 === null) t0 = ts; var t = Math.min(1, (ts - t0) / ms); frame(t); if (t < 1) raf = requestAnimationFrame(tick); else if (done) done(); }
    raf = requestAnimationFrame(tick);
    return { cancel: function () { cancelAnimationFrame(raf); } };
  }
  var Fig = {
    ease: ease, lerp: lerp, stepper: stepper, tween: tween,
    data: data, softmax: softmax, esc: esc, showTok: showTok,
    register: function (name, init) { registry[name] = init; },
    colors: colors, canvas: canvas, loop: loop, bind: bind, rng: rng, fmt: fmt,
    roundRect: roundRect, alpha: withAlpha, reduced: reduced
  };
  window.Fig = Fig;

  function initFigure(el) {
    if (el.__figInit) return;
    var name = el.getAttribute("data-fig");
    var init = registry[name];
    if (!init) { console.warn("Fig: no figure registered for", name); return; }
    el.__figInit = true;
    try {
      var inst = init(el, Fig) || {};
      instances.push(inst);
    } catch (e) { console.error("Fig: figure", name, "failed", e); }
  }

  document.addEventListener("DOMContentLoaded", function () {
    var figs = document.querySelectorAll("figure[data-fig]");
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (en) { if (en.isIntersecting) { initFigure(en.target); io.unobserve(en.target); } });
      }, { rootMargin: "300px 0px" });
      figs.forEach(function (f) { io.observe(f); });
    } else { figs.forEach(initFigure); }
  });
  window.addEventListener("themechange", function () {
    instances.forEach(function (i) { if (i.redraw) i.redraw(); });
  });
})();
