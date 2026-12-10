/* Figures for "Basics: Derivatives, Gradients and the Chain Rule".
 * Figures 1 to 3 are exact calculus on small functions (labelled as such). Figure 4 uses the real letter-pair counts of
 * 32,033 English names (Karpathy's makemore, MIT licence, from assets/data/svd-bigram.json). Figure 5 is a simulation with
 * random matrices, and one panel replays numbers computed in NumPy (labelled). */
(function () {
  "use strict";
  var Fig = window.Fig, cache = {};

  /* ---------------------------------------------------------------- helpers */
  function rng(seed) {                                  // xorshift32 with a scrambled seed and a warm-up, converted exactly to (0, 1); Box-Muller normals
    var s = (seed >>> 0) || 1, i; s = Math.imul(s ^ 0x9E3779B9, 2654435761) >>> 0; s ^= s >>> 15; s = Math.imul(s, 2246822519) >>> 0; s ^= s >>> 13; s = (s || 1) >>> 0;
    var r = function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) + 0.5) / 4294967296; };
    for (i = 0; i < 24; i++) r();
    r.normal = function () { var u = r(), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    return r;
  }
  function setRange(root, ctl, name, v) { var el = root.querySelector('input[data-param="' + name + '"]'); if (!el) return; el.value = v; ctl.values[name] = parseFloat(el.value); var o = el.parentElement.querySelector("output"), fm = el.getAttribute("data-format") || ""; if (o) o.textContent = fm.indexOf("fixed:") === 0 ? Number(el.value).toFixed(parseInt(fm.slice(6), 10)) : String(Math.round(Number(el.value) * 1000) / 1000); }
  function setSeg(root, param, v, ctl) { root.querySelectorAll('.seg[data-param="' + param + '"] button').forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-value") === v); }); if (ctl) ctl.values[param] = v; }
  function failed(root, e) { var s = root.querySelector(".fig-stage"); if (s) s.innerHTML = '<p style="padding:16px;color:var(--danger)">Could not load data: ' + Fig.esc(e.message) + "</p>"; }
  function title(ctx, C, txt, x, y, alt) {
    var mw = (ctx.canvas.clientWidth || 9999) - x - 8, fs = 13.5;
    function fit(t, lo) { fs = 13.5; ctx.font = "600 " + fs + "px " + C.head; while (fs > lo && ctx.measureText(t).width > mw) { fs -= 0.5; ctx.font = "600 " + fs + "px " + C.head; } return ctx.measureText(t).width <= mw; }
    ctx.fillStyle = C.text; ctx.textAlign = "left";
    if (!fit(txt, 12.5) && alt) { txt = alt; fit(txt, 11); } else if (!fit(txt, 12.5)) fit(txt, 11);
    ctx.canvas.setAttribute("data-title", ctx.measureText(txt).width > mw ? "overflow" : "ok"); ctx.fillText(txt, x, y);
  }
  function nf(v) { if (!isFinite(v)) return "n/a"; var r = Number(v.toPrecision(4)); if (Object.is(r, -0)) r = 0; return String(r); }
  function f2(x) { var r = Math.round(x * 100) / 100; return (Object.is(r, -0) ? 0 : r).toFixed(2); }
  function f3(x) { var r = Math.round(x * 1000) / 1000; return (Object.is(r, -0) ? 0 : r).toFixed(3); }
  function sci(v) { if (v === 0) return "0"; var e = Math.floor(Math.log10(Math.abs(v))), m = v / Math.pow(10, e); return m.toFixed(1) + "e" + e; }
  function big(x) { return Math.round(x).toLocaleString("en-US"); }
  function moveState(S, tgt, ms, draw, prev) {
    if (prev) prev.cancel();
    var from = {}, keys = Object.keys(tgt); keys.forEach(function (k) { from[k] = S[k]; });
    if (!ms) { keys.forEach(function (k) { S[k] = tgt[k]; }); draw(); return null; }
    return Fig.tween(ms, function (t) { var e = Fig.ease(t); keys.forEach(function (k) { S[k] = t >= 1 ? tgt[k] : Fig.lerp(from[k], tgt[k], e); }); draw(); });
  }
  function arrow(ctx, x0, y0, x1, y1, col, lw) {
    var dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy); if (L < 1) return;
    var ux = dx / L, uy = dy / L, hs = Math.min(11, L * 0.45);
    ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = lw || 2.4;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - ux * hs * 0.6, y1 - uy * hs * 0.6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - ux * hs - uy * hs * 0.5, y1 - uy * hs + ux * hs * 0.5); ctx.lineTo(x1 - ux * hs + uy * hs * 0.5, y1 - uy * hs - ux * hs * 0.5); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function box(ctx, x, y, w, h, fill, stroke, lw) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); ctx.lineWidth = 1; } }
  function lines(ctx, arr, x, y, step) { arr.forEach(function (l, i) { if (!l) return; ctx.fillStyle = l[1]; ctx.font = (l[2] || "12.5px ") + (l[3] || "") ; ctx.fillText(l[0], x, y + i * step); }); }

  /* ================================================================== 1. the derivative is a slope */
  var EF = {
    exp: { f: Math.exp, d: Math.E, name: "e^x" },
    sin: { f: Math.sin, d: Math.cos(1), name: "sin x" },
    ln: { f: Math.log, d: 1, name: "ln x" }
  };
  Fig.register("dv-slope", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false;
    var S = { mode: 0, lh: 0, x0: 1, efn: "exp" };
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "lh") { S.lh = ctl.get("lh"); S.mode = 0; draw(); } else if (n === "x0") { S.x0 = ctl.get("x0"); S.mode = 0; draw(); }
      else if (n === "efn") { S.efn = ctl.get("efn"); S.mode = 1; draw(); }
    });
    function sync() { quiet = true; setRange(root, ctl, "lh", Math.round(S.lh * 100) / 100); setRange(root, ctl, "x0", Math.round(S.x0 * 20) / 20); setSeg(root, "efn", S.efn, ctl); quiet = false; }
    function go(t, ms) { S.mode = t.mode; var o = {}; for (var k in t) if (k !== "mode") o[k] = t[k]; tw = moveState(S, o, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); }
    Fig.stepper(root, [
      "The simplest question in calculus: how fast does a function change? Take \\(f(x) = x^2\\) and the point \\(x = 1\\). Move to \\(x + h\\) with \\(h = 1\\) and draw the straight line through the two points on the curve, the <b>secant</b>. Its slope is rise over run: \\((f(x+h) - f(x))/h = (4 - 1)/1 = 3\\).",
      "Shrink the step. With \\(h = 0.5\\) the slope is \\((2.25 - 1)/0.5 = 2.5\\). With \\(h = 0.1\\) it is \\(2.1\\). The second point slides down the curve towards the first, and the secant turns towards a limiting line.",
      "At \\(h = 0.01\\) the slope is \\(2.01\\). For this function the algebra can be done exactly: \\((x+h)^2 - x^2 = 2xh + h^2\\), so the secant slope is \\(2x + h\\). As \\(h\\) goes to 0, that is \\(2x\\). The limit is the <b>derivative</b>, written \\(f'(x)\\) or \\(\\mathrm{d}f/\\mathrm{d}x\\), and the limiting line is the <b>tangent</b> (dashed).",
      "Why the slope matters: it is an exchange rate. Nudging \\(x\\) by a small \\(h\\) changes \\(f\\) by about \\(f'(x) \\cdot h\\). At \\(x = 1\\), \\(h = 0.3\\): the estimate is \\(1 + 2 \\times 0.3 = 1.6\\), the true value is \\(1.69\\), and the gap, \\(h^2 = 0.09\\), is the part the straight line misses. The gap shrinks like \\(h^2\\), so halving \\(h\\) quarters it.",
      "A computer can find slopes without algebra, by choosing a small \\(h\\) and computing the secant slope. But how small? This chart computes it for \\(e^x\\) at \\(x = 1\\), where the true slope is \\(e\\), in the same double-precision arithmetic as NumPy. The error falls as \\(h\\) shrinks (the straight-line error above), until about \\(h = 10^{-8}\\), and then rises again because \\(f(x+h)\\) and \\(f(x)\\) agree in nearly every digit and their difference is mostly rounding noise. At \\(h = 10^{-16}\\), \\(x + h\\) rounds to \\(x\\) itself and the forward difference is exactly 0."
    ], function (i) {
      if (i === 0) go({ mode: 0, lh: 0, x0: 1 }, 700); else if (i === 1) go({ mode: 0, lh: Math.log10(0.5), x0: 1 }, 700);
      else if (i === 2) go({ mode: 0, lh: -2, x0: 1 }, 900); else if (i === 3) go({ mode: 0, lh: Math.log10(0.3), x0: 1 }, 800); else go({ mode: 1 }, 0);
    }, { hold: 8500 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 500 : 380; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i;
      ctx.clearRect(0, 0, W, H0);
      if (S.mode === 1) return drawErr(C, ctx, W, H0, wide);
      var h = Math.pow(10, S.lh), x0 = S.x0, f = function (x) { return x * x; }, y0 = f(x0), m = 2 * x0 + h;
      var pw = wide ? W * 0.58 : W, ph = wide ? H0 : 300, xl = [-0.5, 3.4], yl = [-1, 10.5];
      function X(v) { return 12 + (v - xl[0]) / (xl[1] - xl[0]) * (pw - 24); } function Y(v) { return ph - 14 - (v - yl[0]) / (yl[1] - yl[0]) * (ph - 50); }
      title(ctx, C, "f(x) = x², and the slope between two points", 14, 22);
      ctx.save(); ctx.beginPath(); ctx.rect(2, 30, pw - 4, ph - 32); ctx.clip();
      ctx.strokeStyle = C.line2; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(X(xl[0]), Y(0)); ctx.lineTo(X(xl[1]), Y(0)); ctx.moveTo(X(0), Y(yl[0])); ctx.lineTo(X(0), Y(yl[1])); ctx.stroke();
      ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "center"; [1, 2, 3].forEach(function (v) { ctx.fillText(String(v), X(v), Y(0) + 14); ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(X(v), Y(0) - 3); ctx.lineTo(X(v), Y(0) + 3); ctx.stroke(); });
      ctx.textAlign = "right"; [5, 10].forEach(function (v) { ctx.fillText(String(v), X(0) - 6, Y(v) + 4); });
      ctx.strokeStyle = C.text2; ctx.lineWidth = 2.6; ctx.beginPath(); for (i = 0; i <= 140; i++) { var xx = xl[0] + (xl[1] - xl[0]) * i / 140; if (i) ctx.lineTo(X(xx), Y(f(xx))); else ctx.moveTo(X(xx), Y(f(xx))); } ctx.stroke();
      ctx.setLineDash([6, 4]); ctx.strokeStyle = C.muted; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(X(xl[0]), Y(y0 + 2 * x0 * (xl[0] - x0))); ctx.lineTo(X(xl[1]), Y(y0 + 2 * x0 * (xl[1] - x0))); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = C.accent2; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(X(xl[0]), Y(y0 + m * (xl[0] - x0))); ctx.lineTo(X(xl[1]), Y(y0 + m * (xl[1] - x0))); ctx.stroke();
      var qx = x0 + h, qy = f(qx), ly = y0 + 2 * x0 * h;
      ctx.strokeStyle = Fig.alpha(C.text2, 0.7); ctx.lineWidth = 1.2; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(X(x0), Y(y0)); ctx.lineTo(X(qx), Y(y0)); ctx.lineTo(X(qx), Y(qy)); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = C.danger; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(X(qx), Y(ly)); ctx.lineTo(X(qx), Y(qy)); ctx.stroke(); ctx.lineWidth = 1;
      ctx.fillStyle = C.danger; ctx.beginPath(); ctx.arc(X(qx), Y(ly), 4, 0, 7); ctx.fill();
      ctx.fillStyle = C.accent3; ctx.beginPath(); ctx.arc(X(x0), Y(y0), 6.5, 0, 7); ctx.fill(); ctx.fillStyle = C.accent2; ctx.beginPath(); ctx.arc(X(qx), Y(qy), 6.5, 0, 7); ctx.fill();
      ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.mono; ctx.textAlign = "center"; if (h > 0.12) ctx.fillText("h", X(x0 + h / 2), Y(y0) + 15);
      ctx.restore();
      var tx = wide ? pw + 8 : 16, ty = wide ? 58 : ph + 18, st = 19; ctx.textAlign = "left";
      lines(ctx, [
        ["x = " + nf(x0) + ",  h = " + nf(h), C.text, "600 13px "], null,
        ["secant slope = (f(x+h) − f(x)) / h", C.accent2, "12.5px "],
        ["= (" + nf(f(qx)) + " − " + nf(y0) + ") / " + nf(h) + " = " + nf(m), C.accent2, "600 12.5px "],
        ["  (for x² this is always 2x + h)", C.muted, "11.5px "],
        ["tangent slope f′(x) = 2x = " + nf(2 * x0), C.text2, "12.5px "], null,
        ["linear estimate f(x) + f′(x)·h = " + nf(ly), C.text, "12.5px "],
        ["actual f(x+h) = " + nf(qy), C.text, "12.5px "],
        ["gap = h² = " + nf(h * h), C.danger, "600 12.5px "]
      ].map(function (l) { return l && [l[0], l[1], l[2], C.mono]; }), tx, ty, st);
      ro.textContent = "f(x) = x² at x = " + nf(x0) + " · h = " + nf(h) + " · secant slope " + nf(m) + " · tangent slope " + nf(2 * x0) + " · linear estimate " + nf(ly) + " · actual " + nf(qy) + " · gap h² = " + nf(h * h);
    }
    function drawErr(C, ctx, W, H0, wide) {
      var F = EF[S.efn], x = 1, i, k, pb = { x: 62, y: 44, w: W - 84, h: H0 - 150 }, xl = [-16, -1], yl = [-12, 1];
      function X(lh) { return pb.x + (lh - xl[0]) / (xl[1] - xl[0]) * pb.w; } function Y(le) { return pb.y + pb.h - (Math.max(yl[0], Math.min(yl[1], le)) - yl[0]) / (yl[1] - yl[0]) * pb.h; }
      function errF(h) { return Math.abs((F.f(x + h) - F.f(x)) / h - F.d); } function errC(h) { return Math.abs((F.f(x + h) - F.f(x - h)) / (2 * h) - F.d); }
      title(ctx, C, wide ? "error of the secant slope against the step h  (" + F.name + " at x = 1, true slope " + nf(F.d) + ")" : "error of the slope against the step h (" + F.name + ")", 14, 22);
      ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.lineWidth = 1; ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono;
      ctx.textAlign = "right"; [-12, -9, -6, -3, 0].forEach(function (v) { var yy = Y(v); ctx.beginPath(); ctx.moveTo(pb.x, yy); ctx.lineTo(pb.x + pb.w, yy); ctx.stroke(); ctx.fillText("1e" + (v < 0 ? "−" + (-v) : v), pb.x - 6, yy + 4); });
      ctx.textAlign = "center"; [-16, -13, -10, -7, -4, -1].forEach(function (v) { var xx = X(v); ctx.beginPath(); ctx.moveTo(xx, pb.y); ctx.lineTo(xx, pb.y + pb.h); ctx.stroke(); ctx.fillText("1e" + (v < 0 ? "−" + (-v) : v), xx, pb.y + pb.h + 15); });
      ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText("step h  (from tiny, left, to large, right)", pb.x + pb.w / 2, pb.y + pb.h + 33); ctx.save(); ctx.translate(14, pb.y + pb.h / 2); ctx.rotate(-Math.PI / 2); ctx.fillText("error of the slope", 0, 0); ctx.restore();
      var e3f = errF(1e-3), e3c = errC(1e-3);
      ctx.setLineDash([5, 4]); ctx.lineWidth = 1.3; [[e3f, 1, C.accent2], [e3c, 2, C.accent3]].forEach(function (g) { ctx.strokeStyle = Fig.alpha(g[2], 0.6); ctx.beginPath(); for (k = 0; k <= 20; k++) { var lh = -7 + 6 * k / 20, le = Math.log10(g[0]) + g[1] * (lh + 3); if (le < yl[0]) continue; if (k && le >= yl[0] && !(g[1] === 2 && k > 0 && Math.log10(g[0]) + g[1] * (-7 + 6 * (k - 1) / 20 + 3) < yl[0])) ctx.lineTo(X(lh), Y(le)); else ctx.moveTo(X(lh), Y(le)); } ctx.stroke(); }); ctx.setLineDash([]);
      var best = [[9, 0], [9, 0]];
      [[errF, C.accent2], [errC, C.accent3]].forEach(function (g, gi) {
        ctx.strokeStyle = g[1]; ctx.lineWidth = 2.6; ctx.beginPath(); for (i = 0; i <= 60; i++) { var lh2 = xl[0] + (xl[1] - xl[0]) * i / 60, e = g[0](Math.pow(10, lh2)); if (i) ctx.lineTo(X(lh2), Y(Math.log10(Math.max(e, 1e-30)))); else ctx.moveTo(X(lh2), Y(Math.log10(Math.max(e, 1e-30)))); } ctx.stroke(); ctx.lineWidth = 1;
        for (k = 1; k <= 16; k++) { var e2 = g[0](Math.pow(10, -k)); ctx.fillStyle = g[1]; ctx.beginPath(); ctx.arc(X(-k), Y(Math.log10(Math.max(e2, 1e-30))), 2.8, 0, 7); ctx.fill(); if (e2 < best[gi][0]) best[gi] = [e2, k]; }
      });
      [0, 1].forEach(function (gi) { var b = best[gi], col = gi ? C.accent3 : C.accent2; ctx.strokeStyle = C.danger; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(-b[1]), Y(Math.log10(b[0])), 7, 0, 7); ctx.stroke(); ctx.lineWidth = 1; });
      var ly = pb.y + pb.h + 56; ctx.textAlign = "left"; ctx.font = "12px " + C.mono;
      ctx.fillStyle = C.accent2; ctx.fillText(wide ? "forward  (f(x+h) − f(x)) / h:       best h = 1e−" + best[0][1] + ", error " + sci(best[0][0]) : "forward: best h = 1e−" + best[0][1] + ", error " + sci(best[0][0]), 16, ly);
      ctx.fillStyle = C.accent3; ctx.fillText(wide ? "central  (f(x+h) − f(x−h)) / 2h:   best h = 1e−" + best[1][1] + ", error " + sci(best[1][0]) : "central: best h = 1e−" + best[1][1] + ", error " + sci(best[1][0]), 16, ly + 19);
      ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.textAlign = "right"; ctx.fillText(wide ? "dashed: error ∝ h (forward) and ∝ h² (central)" : "dashed: ∝ h and ∝ h²", pb.x + pb.w - 10, pb.y + pb.h - 12); ctx.textAlign = "left";
      ro.textContent = F.name + " at x = 1: forward difference best at h = 1e−" + best[0][1] + " (error " + sci(best[0][0]) + "), central difference best at h = 1e−" + best[1][1] + " (error " + sci(best[1][0]) + "); at h = 1e−16 the error is " + sci(errF(1e-16));
    }
    draw();
    return { redraw: draw };
  });

  /* ================================================================== 2. the gradient */
  Fig.register("dv-gradient", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, drag = false, geo = null;
    var S = { px: 2, py: 1, ang: 30, eta: 0.01, show: 0 };
    var GA = Math.atan2(10, 2) * 180 / Math.PI;
    function fv(x, y) { return 0.5 * (x * x + 10 * y * y); }
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "ang") { S.ang = ctl.get("ang"); S.show = Math.max(2, S.show === 3 ? 2 : S.show); draw(); } else if (n === "eta") { S.eta = ctl.get("eta"); S.show = 3; draw(); }
      else if (n === "action:uphill") { S.show = 2; go({ ang: gradAng() }, 600); } else if (n === "action:contour") { S.show = 2; go({ ang: gradAng() - 90 }, 600); } else if (n === "action:downhill") { S.show = 2; go({ ang: gradAng() + 180 > 180 ? gradAng() - 180 : gradAng() + 180 }, 600); }
    });
    function gradAng() { return Math.atan2(10 * S.py, S.px) * 180 / Math.PI; }
    function sync() { quiet = true; setRange(root, ctl, "ang", Math.round(S.ang)); setRange(root, ctl, "eta", Math.round(S.eta * 200) / 200); quiet = false; }
    function go(t, ms) { tw = moveState(S, t, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); }
    Fig.stepper(root, [
      "A function of two numbers: \\(f(x, y) = \\tfrac12 (x^2 + 10 y^2)\\), a bowl that is ten times steeper in \\(y\\) than in \\(x\\). The curves are <b>contour lines</b>, the points where \\(f\\) has the same value, like the height lines of a map. The point \\(P = (2, 1)\\) has \\(f = 7\\). (Drag \\(P\\).)",
      "Hold \\(y\\) fixed and ask how \\(f\\) changes with \\(x\\): that is the <b>partial derivative</b> \\(\\partial f/\\partial x = x = 2\\). Likewise \\(\\partial f/\\partial y = 10y = 10\\). The list of all the partial derivatives is the <b>gradient</b>, \\(\\nabla f = (2, 10)\\), drawn here at one tenth of its length. It points uphill, perpendicular to the contour through \\(P\\), and its length, \\(\\lVert \\nabla f \\rVert = 10.2\\), says how steep the bowl is.",
      "What is the slope if you walk in some other direction, given by a unit vector \\(u\\) (here at 30°)? The <b>directional derivative</b> is the dot product \\(\\nabla f \\cdot u = 2\\cos 30° + 10 \\sin 30° = 6.73\\), which is \\(\\lVert \\nabla f \\rVert \\cos\\theta\\) with \\(\\theta\\) the angle between \\(u\\) and the gradient. Walking 0.01 along \\(u\\) raises \\(f\\) by about 0.067.",
      "Rotate \\(u\\) until it lies along the gradient: \\(\\theta = 0\\), the cosine is 1, and the slope is the largest it can be, 10.2. The gradient is the direction of steepest ascent, and its length is the steepness in that direction.",
      "Turn \\(u\\) a quarter-turn away: the cosine is 0, and the slope is 0. Walking along the contour line neither climbs nor descends. This is why the gradient is perpendicular to contours.",
      "To go downhill, step against the gradient: \\(P - \\eta \\nabla f\\). With a small step \\(\\eta = 0.01\\) the point moves to \\((1.98, 0.90)\\), and \\(f\\) falls from 7 to 6.01. The straight-line prediction, \\(\\eta \\lVert \\nabla f \\rVert^2 = 1.04\\), is close to the actual drop, 0.99. This is the whole idea of gradient descent: the details of how far to step are the subject of the optimiser post.",
      "A larger step, \\(\\eta = 0.1\\), lands at \\((1.8, 0)\\), with \\(f = 1.62\\). The line predicted a drop of 10.4, and the bowl gave 5.38: the slope is only the slope <em>here</em>, and it changes as you move. The gradient points uphill locally, and in a narrow valley it does not point at the minimum.",
      "A step \\(\\eta = 0.25\\) overshoots the valley floor and lands on the opposite wall at \\((1.5, -1.5)\\), where \\(f = 12.4\\): higher than where it started. A gradient says which way is downhill for an infinitesimal step, and nothing more."
    ], function (i) {
      if (i === 0) { S.show = 0; go({ px: 2, py: 1 }, 500); } else if (i === 1) { S.show = 1; go({ px: 2, py: 1 }, 500); }
      else if (i === 2) { S.show = 2; go({ px: 2, py: 1, ang: 30 }, 700); } else if (i === 3) { S.show = 2; go({ px: 2, py: 1, ang: GA }, 800); }
      else if (i === 4) { S.show = 2; go({ px: 2, py: 1, ang: GA - 90 }, 800); } else if (i === 5) { S.show = 3; go({ px: 2, py: 1, eta: 0.01 }, 700); }
      else if (i === 6) { S.show = 3; go({ px: 2, py: 1, eta: 0.1 }, 900); } else { S.show = 3; go({ px: 2, py: 1, eta: 0.25 }, 900); }
    }, { hold: 8500 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 560 : 400; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, x = S.px, y = S.py, gx = x, gy = 10 * y, gl = Math.hypot(gx, gy), f0 = fv(x, y);
      ctx.clearRect(0, 0, W, H0);
      var pw = wide ? W * 0.6 : W, ph = wide ? H0 : 330, u = Math.min((pw - 16) / 7.4, (ph - 40) / 5.2), ox = pw / 2, oy = 34 + (ph - 34) / 2; geo = { ox: ox, oy: oy, u: u, pw: pw, ph: ph };
      function PX(v) { return ox + v * u; } function PY(v) { return oy - v * u; }
      title(ctx, C, "contour lines of f(x, y) = ½(x² + 10y²)", 14, 22);
      ctx.save(); ctx.beginPath(); ctx.rect(2, 30, pw - 4, ph - 32); ctx.clip();
      ctx.strokeStyle = C.line2; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(PX(-3.7), PY(0)); ctx.lineTo(PX(3.7), PY(0)); ctx.moveTo(PX(0), PY(-2.6)); ctx.lineTo(PX(0), PY(2.6)); ctx.stroke();
      [0.5, 1.5, 3, 5, 8, 12, 18].forEach(function (c) { ctx.strokeStyle = Fig.alpha(C.line2, 0.9); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(ox, oy, Math.sqrt(2 * c) * u, Math.sqrt(2 * c / 10) * u, 0, 0, 7); ctx.stroke(); });
      ctx.strokeStyle = Fig.alpha(C.accent3, 0.85); ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(ox, oy, Math.sqrt(2 * f0) * u, Math.sqrt(2 * f0 / 10) * u, 0, 0, 7); ctx.stroke(); ctx.lineWidth = 1;
      var sc = 0.1;
      if (S.show >= 1) { arrow(ctx, PX(x), PY(y), PX(x + sc * gx), PY(y + sc * gy), C.danger, 3.4); ctx.fillStyle = C.danger; ctx.font = "700 13px " + C.head; ctx.textAlign = "left"; ctx.fillText("∇f", PX(x + sc * gx) + 8, PY(y + sc * gy) + 4); }
      if (S.show >= 2) { var a = S.ang * Math.PI / 180; arrow(ctx, PX(x), PY(y), PX(x + Math.cos(a)), PY(y + Math.sin(a)), C.accent2, 3.2); ctx.fillStyle = C.accent2; ctx.font = "700 13px " + C.head; ctx.textAlign = "left"; ctx.fillText("u", PX(x + 1.12 * Math.cos(a)), PY(y + 1.12 * Math.sin(a)) + 4); }
      var nx = x - S.eta * gx, ny = y - S.eta * gy;
      if (S.show === 3) { arrow(ctx, PX(x), PY(y), PX(nx), PY(ny), C.accent, 3); ctx.fillStyle = Fig.alpha(C.accent, 0.25); ctx.strokeStyle = C.accent; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(PX(nx), PY(ny), 7, 0, 7); ctx.fill(); ctx.stroke(); ctx.lineWidth = 1; }
      ctx.fillStyle = C.accent3; ctx.beginPath(); ctx.arc(PX(x), PY(y), 7, 0, 7); ctx.fill(); ctx.fillStyle = C.text; ctx.font = "700 13px " + C.head; ctx.textAlign = "right"; ctx.fillText("P", PX(x) - 10, PY(y) - 8);
      ctx.restore();
      var tx = wide ? pw + 8 : 16, ty = wide ? 52 : ph + 20, st = 19, L = [], th = Math.atan2(gy, gx) * 180 / Math.PI - S.ang; th = ((th + 540) % 360) - 180;
      L.push(["P = (" + f2(x) + ", " + f2(y) + "),  f(P) = " + f3(f0), C.text, "600 12.5px "]);
      if (S.show >= 1) { L.push(["∂f/∂x = x = " + f2(gx), C.danger, "12.5px "]); L.push(["∂f/∂y = 10y = " + f2(gy), C.danger, "12.5px "]); L.push(["∇f = (" + f2(gx) + ", " + f2(gy) + "),  ‖∇f‖ = " + f3(gl), C.danger, "600 12.5px "]); }
      if (S.show === 2) { var a2 = S.ang * Math.PI / 180, du = gx * Math.cos(a2) + gy * Math.sin(a2); L.push(null); L.push(["u at " + Math.round(S.ang) + "° = (" + f2(Math.cos(a2)) + ", " + f2(Math.sin(a2)) + ")", C.accent2, "12.5px "]); L.push(["∇f · u = " + f3(du), C.accent2, "600 12.5px "]); L.push(["angle θ between ∇f and u: " + Math.abs(th).toFixed(1) + "°", C.text2, "12px "]); L.push(["‖∇f‖ cos θ = " + f3(gl * Math.cos(th * Math.PI / 180)), C.text2, "12px "]); }
      if (S.show === 3) { var f1 = fv(nx, ny); L.push(null); L.push(["step η = " + S.eta.toFixed(3), C.accent, "600 12.5px "]); L.push(["new point P − η∇f = (" + f2(nx) + ", " + f2(ny) + ")", C.accent, "12px "]); L.push(["f: " + f3(f0) + " → " + f3(f1), C.text, "12.5px "]); L.push(["predicted drop η‖∇f‖² = " + f3(S.eta * gl * gl), C.text2, "12px "]); L.push(["actual drop = " + f3(f0 - f1), f0 - f1 < 0 ? C.danger : C.text, "600 12.5px "]); }
      ctx.textAlign = "left"; lines(ctx, L.map(function (l) { return l && [l[0], l[1], l[2], C.mono]; }), tx, ty, st);
      ro.textContent = "P = (" + f2(x) + ", " + f2(y) + ") · f = " + f3(f0) + " · ∇f = (" + f2(gx) + ", " + f2(gy) + ") · ‖∇f‖ = " + f3(gl) + (S.show === 2 ? " · u at " + Math.round(S.ang) + "° · ∇f·u = " + f3(gx * Math.cos(S.ang * Math.PI / 180) + gy * Math.sin(S.ang * Math.PI / 180)) : "") + (S.show === 3 ? " · η = " + S.eta.toFixed(3) + " · f after the step = " + f3(fv(nx, ny)) : "");
    }
    function at(e) { var rc = canvas.getBoundingClientRect(); return [(e.clientX - rc.left - geo.ox) / geo.u, -(e.clientY - rc.top - geo.oy) / geo.u]; }
    canvas.addEventListener("pointerdown", function (e) { if (!geo) return; var p = at(e); if (Math.hypot((p[0] - S.px) * geo.u, (p[1] - S.py) * geo.u) < 26) { drag = true; if (tw) tw.cancel(); canvas.setPointerCapture(e.pointerId); } });
    canvas.addEventListener("pointermove", function (e) { if (!drag) return; var p = at(e); S.px = Math.max(-3.2, Math.min(3.2, Math.round(p[0] * 20) / 20)); S.py = Math.max(-2, Math.min(2, Math.round(p[1] * 20) / 20)); draw(); });
    canvas.addEventListener("pointerup", function () { drag = false; });
    canvas.style.touchAction = "none"; canvas.style.cursor = "grab";
    draw();
    return { redraw: draw };
  });

  /* ================================================================== 3. the chain rule */
  Fig.register("dv-chain", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false;
    var S = { mode: 0, x: 1, ld: -2, hi: 0, n: 1000, L: 10 };
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "x") { S.x = ctl.get("x"); S.mode = 0; S.hi = Math.max(S.hi, 1); draw(); } else if (n === "ld") { S.ld = ctl.get("ld"); S.mode = 0; S.hi = Math.max(S.hi, 2); draw(); }
      else if (n === "n") { S.n = ctl.get("n"); S.mode = 1; draw(); } else if (n === "L") { S.L = ctl.get("L"); S.mode = 1; draw(); }
    });
    function sync() { quiet = true; setRange(root, ctl, "x", Math.round(S.x * 20) / 20); setRange(root, ctl, "ld", Math.round(S.ld * 10) / 10); setRange(root, ctl, "n", Math.round(S.n)); setRange(root, ctl, "L", Math.round(S.L)); quiet = false; }
    function go(t, ms) { S.mode = t.mode; S.hi = t.hi; var o = {}; ["x", "ld", "n", "L"].forEach(function (k) { if (t[k] !== undefined) o[k] = t[k]; }); tw = moveState(S, o, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); }
    Fig.stepper(root, [
      "A <b>composition</b>: feed \\(x\\) through three functions in a row. First \\(u = 2x + 1\\), then \\(v = u^2\\), then \\(y = \\ln v\\). At \\(x = 1\\): \\(u = 3\\), \\(v = 9\\), \\(y = \\ln 9 = 2.197\\). The question is how \\(y\\) responds when \\(x\\) is nudged.",
      "Each block has its own slope at the value it receives. The slope of \\(2x + 1\\) is 2 everywhere. The slope of \\(u^2\\) is \\(2u\\), which is 6 at \\(u = 3\\). The slope of \\(\\ln v\\) is \\(1/v\\), which is \\(1/9\\) at \\(v = 9\\).",
      "Now wiggle \\(x\\) by a small \\(\\delta\\) and follow the wiggle through the blocks. The first block multiplies it by about 2, the second multiplies that by about 6, the third by about \\(1/9\\). The numbers under the boxes are the exact changes. The ratio of each change to the one before it is close to the block's slope, and gets closer as \\(\\delta\\) shrinks.",
      "The overall response is the product of the local slopes: \\(\\dfrac{\\mathrm{d}y}{\\mathrm{d}x} = \\dfrac{\\mathrm{d}y}{\\mathrm{d}v}\\,\\dfrac{\\mathrm{d}v}{\\mathrm{d}u}\\,\\dfrac{\\mathrm{d}u}{\\mathrm{d}x} = \\tfrac19 \\cdot 6 \\cdot 2 = \\tfrac43\\). That is the <b>chain rule</b>. An independent check: \\(y = \\ln (2x+1)^2 = 2 \\ln(2x + 1)\\), whose slope is \\(4/(2x+1) = 4/3\\) at \\(x = 1\\). With \\(\\delta = 10^{-4}\\) the measured ratio agrees to four decimals.",
      "With many numbers in and out, each block has a <b>Jacobian</b>: a matrix of all the partial derivatives, with one row per output and one column per input, so a block from \\(n\\) numbers to \\(n\\) numbers has an \\(n \\times n\\) Jacobian. The chain rule becomes a product of matrices, and the shape rule of the last post applies. The loss is one number, so the product starts with a single row. Multiplying from the loss side keeps the running result a row of \\(n\\) numbers: each step costs \\(2n^2\\). Multiplying the matrices together first costs \\(2n^3\\) per product.",
      "The chart counts the operations for \\(L\\) Jacobians of size \\(n \\times n\\). At \\(n = 1{,}000\\) and \\(L = 10\\), the row-first order needs \\(2.0 \\times 10^7\\) operations and the matrices-first order \\(1.8 \\times 10^{10}\\), 900 times more, for the same answer. This is the order-of-multiplication point of the last post, and it is why libraries compute gradients starting from the loss and working backwards."
    ], function (i) {
      if (i === 0) go({ mode: 0, hi: 0, x: 1, ld: -2 }, 600); else if (i === 1) go({ mode: 0, hi: 1, x: 1, ld: -2 }, 600); else if (i === 2) go({ mode: 0, hi: 2, x: 1, ld: -2 }, 600);
      else if (i === 3) go({ mode: 0, hi: 3, x: 1, ld: -4 }, 900); else if (i === 4) go({ mode: 1, hi: 3, n: 1000, L: 10 }, 0); else go({ mode: 1, hi: 3, n: 1000, L: 10 }, 0);
    }, { hold: 8500 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 480 : 360; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i;
      ctx.clearRect(0, 0, W, H0);
      if (S.mode === 1) return drawCost(C, ctx, W, H0, wide);
      var x = S.x, d = Math.pow(10, S.ld), g = function (v) { return 2 * v + 1; }, hh = function (v) { return v * v; }, lg = Math.log;
      var u = g(x), v = hh(u), y = lg(v), x2 = x + d, u2 = g(x2), v2 = hh(u2), y2 = lg(v2), vals = [x, u, v, y], dl = [d, u2 - u, v2 - v, y2 - y], sl = [2, 2 * u, 1 / v], names = [wide ? "2x + 1" : "2x+1", "( )²", "ln"], vn = ["x", "u", "v", "y"];
      var bw = Math.min(92, (W - 28) / 6.6), gap = bw * 0.9, x0 = (W - (4 * bw + 3 * gap)) / 2, by = 54, bh = 38;
      title(ctx, C, "a chain of three functions", 14, 22);
      for (i = 0; i < 4; i++) {
        var bx = x0 + i * (bw + gap); box(ctx, bx, by, bw, bh, Fig.alpha(i === 0 ? C.accent3 : i === 3 ? C.accent : C.accent2, 0.14), i === 0 ? C.accent3 : i === 3 ? C.accent : C.accent2, 1.5);
        ctx.fillStyle = C.text; ctx.font = "600 " + (wide ? 14 : 12) + "px " + C.mono; ctx.textAlign = "center"; ctx.fillText(nf(vals[i]), bx + bw / 2, by + 24); ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText(vn[i], bx + bw / 2, by - 6);
        if (i < 3) { var ax = bx + bw + 3; arrow(ctx, ax, by + bh / 2, ax + gap - 6, by + bh / 2, C.text2, 2); ctx.fillStyle = C.text2; ctx.font = "600 " + (wide ? 12.5 : 11) + "px " + C.mono; ctx.fillText(names[i], bx + bw + gap / 2, by + bh / 2 - 8); }
      }
      var ry = by + bh + 34;
      if (S.hi >= 1) {
        ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.textAlign = "left"; ctx.fillText("slope of each block at its input", 14, ry - 8);
        for (i = 0; i < 3; i++) { var cx = x0 + i * (bw + gap) + bw + gap / 2; ctx.fillStyle = C.accent2; ctx.font = "600 " + (wide ? 13.5 : 12) + "px " + C.mono; ctx.textAlign = "center"; ctx.fillText(nf(sl[i]), cx, ry + 12); }
      }
      if (S.hi >= 2) {
        var wy = ry + 52; ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.textAlign = "left"; ctx.fillText(wide ? "wiggle x by δ = " + nf(d) + ": exact change of x, u, v, y" : "wiggle x by δ = " + nf(d) + ": exact changes", 14, wy - 10);
        for (i = 0; i < 4; i++) { var cx2 = x0 + i * (bw + gap) + bw / 2; ctx.fillStyle = C.text; ctx.font = (wide ? 12.5 : 11) + "px " + C.mono; ctx.textAlign = "center"; ctx.fillText((wide ? "Δ" + vn[i] + " = " : "") + (Math.abs(dl[i]) < 1e-3 ? sci(dl[i]) : nf(dl[i])), cx2, wy + 8); }
        for (i = 0; i < 3; i++) { var cx3 = x0 + i * (bw + gap) + bw + gap / 2; ctx.fillStyle = C.accent2; ctx.font = (wide ? 12.5 : 11) + "px " + C.mono; ctx.textAlign = "center"; ctx.fillText("×" + nf(dl[i + 1] / dl[i]), cx3, wy + 30); }
        ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.textAlign = "left"; ctx.fillText("ratio of each change to the one before it", 14, wy + 50);
      }
      if (S.hi >= 3) {
        var ty = ry + 52 + 82, chain = sl[0] * sl[1] * sl[2], num = dl[3] / dl[0], closed = 4 / (2 * x + 1); ctx.textAlign = "left";
        ctx.fillStyle = C.text; ctx.font = "600 " + (wide ? 13 : 12) + "px " + C.mono; ctx.fillText("chain rule: " + nf(sl[2]) + " × " + nf(sl[1]) + " × " + nf(sl[0]) + " = " + nf(chain), 14, ty);
        ctx.fillStyle = C.text2; ctx.font = (wide ? 12.5 : 11.5) + "px " + C.mono; ctx.fillText("measured Δy / Δx = " + nf(num) + "      closed form 4/(2x+1) = " + nf(closed), 14, ty + 20);
      }
      ro.textContent = "x = " + nf(x) + ", u = " + nf(u) + ", v = " + nf(v) + ", y = " + nf(y) + " · local slopes " + nf(sl[0]) + ", " + nf(sl[1]) + ", " + nf(sl[2]) + " · product " + nf(sl[0] * sl[1] * sl[2]) + " · measured Δy/Δx at δ = " + nf(d) + ": " + nf(dl[3] / dl[0]);
    }
    function drawCost(C, ctx, W, H0, wide) {
      var n = S.n, L = S.L, opsV = L * 2 * n * n, opsM = (L - 1) * 2 * n * n * n + 2 * n * n, lo = 3, hi = 15, pb = { x: 20, y: 70, w: W - 40 };
      title(ctx, C, "operations for a chain of " + L + " Jacobians of size " + big(n) + " × " + big(n), 14, 22, "operations, " + L + " Jacobians of " + big(n) + " × " + big(n));
      function X(v) { return pb.x + (Math.log10(v) - lo) / (hi - lo) * pb.w; }
      ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "center";
      [3, 6, 9, 12, 15].forEach(function (v) { var xx = pb.x + (v - lo) / (hi - lo) * pb.w; ctx.beginPath(); ctx.moveTo(xx, pb.y - 14); ctx.lineTo(xx, pb.y + 150); ctx.stroke(); ctx.fillText("1e" + v, xx, pb.y + 166); });
      [[opsV, C.accent, "row first:  L · 2n²", 0], [opsM, C.danger, "matrices first:  (L−1) · 2n³ + 2n²", 1]].forEach(function (b) {
        var yy = pb.y + b[3] * 70; ctx.fillStyle = Fig.alpha(b[1], 0.8); ctx.fillRect(pb.x, yy, Math.max(2, X(b[0]) - pb.x), 28);
        ctx.fillStyle = C.text; ctx.font = "600 12px " + C.mono; ctx.textAlign = "left"; ctx.fillText(b[2], pb.x + 4, yy - 6); ctx.font = "12px " + C.mono; ctx.fillText(sci(b[0]) + " operations", Math.min(X(b[0]) + 8, W - 150), yy + 18);
      });
      ctx.fillStyle = C.text; ctx.font = "600 13px " + C.mono; ctx.textAlign = "left"; ctx.fillText("the second order costs " + big(opsM / opsV) + " times more", 14, pb.y + 196);
      ctx.fillStyle = C.muted; ctx.font = "11.5px " + C.mono; ctx.fillText("same answer from both orders; the ratio is about n · (L−1)/L", 14, pb.y + 216);
      ro.textContent = "n = " + big(n) + ", L = " + L + " · row first " + sci(opsV) + " operations · matrices first " + sci(opsM) + " operations · ratio " + big(opsM / opsV);
    }
    draw();
    return { redraw: draw };
  });

  /* ================================================================== 4. softmax and cross-entropy */
  function loadData() {
    if (!cache.d) cache.d = fetch("/assets/data/svd-bigram.json").then(function (r) { if (!r.ok) throw new Error("svd-bigram.json " + r.status); return r.json(); });
    return cache.d;
  }
  function softmax(z) { var m = -Infinity, i, s = 0, p = []; for (i = 0; i < z.length; i++) if (z[i] > m) m = z[i]; for (i = 0; i < z.length; i++) { p[i] = Math.exp(z[i] - m); s += p[i]; } for (i = 0; i < z.length; i++) p[i] /= s; return p; }
  Fig.register("dv-softmax", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, D = null;
    var inC = root.querySelector("input.cx"), inN = root.querySelector("input.nx");
    var S = { mode: 0, ctx: "q", nxt: "u", s: 1 };
    var ctl = Fig.bind(root, function (n) { if (quiet) return; if (n === "s") { S.s = ctl.get("s"); S.mode = 0; draw(); } });
    function sync() { quiet = true; setRange(root, ctl, "s", Math.round(S.s * 20) / 20); inC.value = S.ctx; inN.value = S.nxt; quiet = false; }
    function go(t, ms) { for (var k in t) if (k !== "s") S[k] = t[k]; tw = moveState(S, t.s === undefined ? {} : { s: t.s }, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); sync(); }
    function ready(fn) { if (D) fn(); else loadData().then(function (d) { D = d.names; fn(); }).catch(function (e) { failed(root, e); }); }
    function readIn() { [[inC, "ctx"], [inN, "nxt"]].forEach(function (z) { var c = z[0].value.slice(-1).toLowerCase(); if (c && D && D.chars.indexOf(c) >= 0) S[z[1]] = c; }); S.mode = 0; draw(); }
    inC.addEventListener("input", readIn); inN.addEventListener("input", readIn);
    Fig.stepper(root, [
      "The real table of letter-pair counts again. Take the row for the letter <i>q</i> and turn the counts into scores, \\(z_i = \\ln(\\text{count}_i + 1)\\), so that a zero count scores 0. Softmax turns the 27 scores into probabilities \\(p\\): <i>u</i> gets 0.692 (it follows <i>q</i> 206 times out of 272). If <i>u</i> is the letter that actually came next, the loss is \\(-\\ln p_u = 0.368\\) nats.",
      "How does that loss change if one score is nudged? The answer, derived below, is the bar chart in the middle: \\(\\partial L/\\partial z_i = p_i - y_i\\), where \\(y\\) is the one-hot vector of the true letter. For <i>u</i> it is \\(0.692 - 1 = -0.308\\): raise that score. For every other letter it is just its probability: lower them in proportion. The 27 entries add up to 0, because the loss cannot change when every score moves together. A direct nudge-and-measure check agrees to \\(10^{-10}\\).",
      "Suppose instead that a rare letter, <i>x</i>, had come next. Now \\(p_x = 0.0033\\) and the loss is 5.70 nats. The gradient is \\(-0.997\\) on <i>x</i> and \\(+0.692\\) on <i>u</i>: a big push exactly because the model was confidently wrong. The gradient grows with the error and does not fade.",
      "The matrix on the right is the <b>Jacobian of softmax</b>: how every probability moves when every score moves. Entry \\((i, j)\\) is \\(\\partial p_i / \\partial z_j = p_i(\\delta_{ij} - p_j)\\): \\(p_i(1 - p_i)\\) on the diagonal and \\(-p_i p_j\\) elsewhere. In matrix form, \\(J = \\mathrm{diag}(p) - p p^\\top\\). Only <i>u</i> has a large entry. Every row sums to 0, because the probabilities always add up to 1.",
      "Make the scores more extreme (scale 4). Almost all the probability sits on <i>u</i>, and the Jacobian shrinks towards the zero matrix: when \\(p_i\\) is near 0 or near 1, \\(p_i(1-p_i)\\) is near 0. A saturated softmax barely responds to its inputs. The loss gradient \\(p - y\\) is a different thing: with <i>x</i> as the true letter it stays large, because the model is confidently wrong.",
      "A toy case with three options and scores \\((-5, 5, 0)\\), the first option correct, as in the post on likelihood. Cross-entropy pushes with a gradient of length 1.41. Squared error on the probabilities has to pass through the softmax Jacobian, which is almost zero here, and pushes with 0.019, 75 times weaker. The chain rule is what makes the difference."
    ], function (i) {
      if (i === 0) go({ mode: 0, ctx: "q", nxt: "u", s: 1 }, 500); else if (i === 1) go({ mode: 0, ctx: "q", nxt: "u", s: 1 }, 500); else if (i === 2) go({ mode: 0, ctx: "q", nxt: "x", s: 1 }, 500);
      else if (i === 3) go({ mode: 0, ctx: "q", nxt: "u", s: 1 }, 500); else if (i === 4) go({ mode: 0, ctx: "q", nxt: "x", s: 4 }, 900); else go({ mode: 1 }, 0);
    }, { hold: 9000 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 800 : 400; }, function () { draw(); });
    function Lval(z, k) { var p = softmax(z); return -Math.log(p[k]); }
    function draw() {
      if (!cv || cv.w < 50) return; if (!D) { ready(draw); return; }
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, j;
      ctx.clearRect(0, 0, W, H0);
      if (S.mode === 1) return drawToy(C, ctx, W, H0, wide);
      var V = D.chars.length, ci = D.chars.indexOf(S.ctx), ni = D.chars.indexOf(S.nxt), row = D.N[ci], z = row.map(function (c) { return Math.log(c + 1) * S.s; }), p = softmax(z), y = z.map(function (_, k) { return k === ni ? 1 : 0; });
      var g = p.map(function (v, k) { return v - y[k]; }), loss = -Math.log(p[ni]), gn = Math.sqrt(g.reduce(function (a, v) { return a + v * v; }, 0)), J = [], jf = 0, num = 0;
      for (i = 0; i < V; i++) { J.push([]); for (j = 0; j < V; j++) { var v = (i === j ? p[i] : 0) - p[i] * p[j]; J[i].push(v); jf += v * v; } } jf = Math.sqrt(jf);
      for (i = 0; i < V; i++) { var zp = z.slice(), zm = z.slice(); zp[i] += 1e-6; zm[i] -= 1e-6; num = Math.max(num, Math.abs((Lval(zp, ni) - Lval(zm, ni)) / 2e-6 - g[i])); }
      var lab = function (k) { return k === 0 ? "." : D.chars[k]; };
      // panels: probabilities, gradient, Jacobian
      var pw1 = wide ? W * 0.31 : W - 30, bh = wide ? 170 : 110, x1 = 16, y1 = 58, x2 = wide ? x1 + pw1 + 22 : 16, y2 = wide ? 58 : y1 + bh + 56, jx = wide ? x2 + pw1 + 22 : 16, jy = wide ? 58 : y2 + bh + 70, cs = wide ? Math.min(8.2, (W - jx - 16) / V) : Math.min(11, (W - 40) / V);
      function bars(x, y0, w, h, vals, vmin, vmax, colFn, title2) {
        var bw2 = w / V, zero = y0 + h * (vmax / (vmax - vmin)); ctx.fillStyle = C.text2; ctx.font = "600 12.5px " + C.head; ctx.textAlign = "left"; ctx.fillText(title2, x, y0 - 12);
        ctx.strokeStyle = C.line2; ctx.beginPath(); ctx.moveTo(x, zero); ctx.lineTo(x + w, zero); ctx.stroke();
        for (var k = 0; k < V; k++) { var hh = vals[k] / (vmax - vmin) * h; ctx.fillStyle = colFn(k, vals[k]); ctx.fillRect(x + k * bw2 + 0.5, hh >= 0 ? zero - hh : zero, bw2 - 1, Math.max(1, Math.abs(hh))); }
        ctx.fillStyle = C.muted; ctx.font = "9.5px " + C.mono; ctx.textAlign = "center"; for (k = 0; k < V; k++) ctx.fillText(lab(k), x + k * bw2 + bw2 / 2, y0 + h + 12);
        var order = vals.map(function (v, k) { return k; }).sort(function (a, b) { return Math.abs(vals[b]) - Math.abs(vals[a]); }).slice(0, 2);
        ctx.fillStyle = C.text; ctx.font = "600 11px " + C.mono; order.forEach(function (k) { if (Math.abs(vals[k]) > 0.02) { ctx.textAlign = "center"; var hh2 = vals[k] / (vmax - vmin) * h; ctx.fillText(f3(vals[k]), Math.min(Math.max(x + k * bw2 + bw2 / 2, x + 20), x + w - 20), hh2 >= 0 ? zero - hh2 - 4 : zero - 5); } });
      }
      bars(x1, y1, pw1, bh, p, 0, 1, function (k) { return k === ni ? C.danger : Fig.alpha(C.accent3, 0.85); }, "probabilities p  (true letter in red)");
      bars(x2, y2, pw1, bh, g, -1, 1, function (k, v) { return v < 0 ? C.danger : C.accent2; }, "gradient of the loss  p − y");
      ctx.fillStyle = C.text2; ctx.font = "600 12.5px " + C.head; ctx.textAlign = "left"; ctx.fillText("Jacobian of softmax  diag(p) − ppᵀ", jx, jy - 12);
      var mj = 0; for (i = 0; i < V; i++) for (j = 0; j < V; j++) mj = Math.max(mj, Math.abs(J[i][j]));
      for (i = 0; i < V; i++) for (j = 0; j < V; j++) { var t = Math.sqrt(Math.abs(J[i][j]) / 0.25); ctx.fillStyle = J[i][j] < 0 ? Fig.alpha(C.danger, 0.06 + 0.94 * Math.min(1, t)) : Fig.alpha(C.accent3, 0.04 + 0.96 * Math.min(1, t)); ctx.fillRect(jx + j * cs, jy + i * cs, cs, cs); }
      ctx.strokeStyle = C.line2; ctx.strokeRect(jx - 0.5, jy - 0.5, V * cs + 1, V * cs + 1);
      var tx = 16, ty = wide ? Math.max(58 + bh + 44, jy + V * cs + 28) : jy + V * cs + 24, st = 18; ctx.textAlign = "left";
      lines(ctx, [
        [(wide ? "row of \"" + S.ctx + "\" · true next letter \"" + S.nxt + "\" · scores ln(count + 1) × " : "context \"" + S.ctx + "\", next \"" + S.nxt + "\", scale ") + f2(S.s), C.text, "600 12.5px ", C.mono],
        ["p(" + S.nxt + ") = " + f3(p[ni]) + "   loss −ln p = " + f3(loss) + " nats", C.text2, "12.5px ", C.mono],
        ["‖p − y‖ = " + f3(gn) + "   ‖J‖ = " + f3(jf), C.text2, "12.5px ", C.mono],
        [(wide ? "entries of p − y add up to " : "sum of p − y: ") + sci(Math.abs(g.reduce(function (a, v) { return a + v; }, 0))) + (wide ? "; nudge-and-measure differs by at most " : ", check ") + sci(num), C.muted, "11.5px ", C.mono]
      ], tx, ty, st);
      ro.textContent = "context " + S.ctx + ", true next " + S.nxt + ", scale " + f2(S.s) + " · p(" + S.nxt + ") = " + f3(p[ni]) + " · loss " + f3(loss) + " nats · ‖p − y‖ = " + f3(gn) + " · ‖J‖ = " + f3(jf) + " · numeric check error " + sci(num);
    }
    function drawToy(C, ctx, W, H0, wide) {
      var z = [-5, 5, 0], y = [1, 0, 0], p = softmax(z), gce = p.map(function (v, k) { return v - y[k]; }), J = [], i, j, gsq = [0, 0, 0];
      for (i = 0; i < 3; i++) { J.push([]); for (j = 0; j < 3; j++) J[i].push((i === j ? p[i] : 0) - p[i] * p[j]); }
      for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) gsq[i] += J[i][j] * 2 * (p[j] - y[j]);
      var nce = Math.sqrt(gce.reduce(function (a, v) { return a + v * v; }, 0)), nsq = Math.sqrt(gsq.reduce(function (a, v) { return a + v * v; }, 0));
      title(ctx, C, wide ? "three options, scores (−5, 5, 0), the first one is right" : "scores (−5, 5, 0), option 1 is right", 14, 22);
      var cw = wide ? (W - 60) / 3 : W - 32, ch = 120;
      function panel(k, label, vals, vmax, col, foot) {
        var x = wide ? 16 + k * (cw + 14) : 16, y0 = wide ? 70 : 60 + k * (ch + 96), bw2 = Math.min(60, cw / 5), zero = y0 + ch / 2; ctx.fillStyle = C.text2; ctx.font = "600 12.5px " + C.head; ctx.textAlign = "left"; ctx.fillText(label, x, y0 - 14);
        ctx.strokeStyle = C.line2; ctx.beginPath(); ctx.moveTo(x, zero); ctx.lineTo(x + cw, zero); ctx.stroke();
        vals.forEach(function (v, i2) { var hh = v / vmax * (ch / 2 - 6), bx = x + 20 + i2 * (bw2 + 22); ctx.fillStyle = v < 0 ? C.danger : col; ctx.fillRect(bx, hh >= 0 ? zero - hh : zero, bw2, Math.max(1.5, Math.abs(hh))); ctx.fillStyle = C.text; ctx.font = "600 11.5px " + C.mono; ctx.textAlign = "center"; ctx.fillText(Math.abs(v) < 0.0005 && v !== 0 ? sci(v) : f3(v), bx + bw2 / 2, hh >= 0 ? zero - hh - 5 : zero - hh + 14); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.fillText("option " + (i2 + 1), bx + bw2 / 2, y0 + ch + 26); });
        ctx.fillStyle = C.text; ctx.font = "600 12.5px " + C.mono; ctx.textAlign = "left"; ctx.fillText(foot, x, y0 + ch + 48);
      }
      panel(0, "probabilities p", p, 1, C.accent3, "softmax of the scores");
      panel(1, "cross-entropy gradient  p − y", gce, 1, C.accent2, "length " + f3(nce));
      panel(2, "squared-error gradient", gsq, 0.02, C.accent2, "length " + f3(nsq) + "  (" + nf(nce / nsq) + "× smaller)");
      ro.textContent = "scores (−5, 5, 0), first option correct · cross-entropy gradient length " + f3(nce) + " · squared-error gradient length " + f3(nsq) + " · ratio " + nf(nce / nsq);
    }
    ready(function () { sync(); draw(); });
    return { redraw: draw };
  });

  /* ================================================================== 5. repeated multiplication */
  Fig.register("dv-product", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false;
    var S = { mode: 0, g: 0.9, L: 50, kind: 0, seed: 6 }, DIM = 128, TR = null, trSeed = -1;
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "g") { S.g = ctl.get("g"); S.mode = 0; draw(); } else if (n === "L") { S.L = ctl.get("L"); S.mode = 0; draw(); }
      else if (n === "action:new") { S.seed += 1; S.kind = 1; S.mode = 0; draw(); }
    });
    function sync() { quiet = true; setRange(root, ctl, "g", Math.round(S.g * 200) / 200); setRange(root, ctl, "L", Math.round(S.L)); quiet = false; }
    function go(t, ms) { S.mode = t.mode; S.kind = t.kind; var o = {}; ["g", "L"].forEach(function (k) { if (t[k] !== undefined) o[k] = t[k]; }); tw = moveState(S, o, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); }
    function trajectory() {                       // lengths after L layers, each layer a new random matrix with entries of variance 1/DIM, applied to a unit vector
      if (trSeed === S.seed && TR) return TR;
      var r = rng(1000 + S.seed * 7919), d = DIM, x = new Float64Array(d), i, j, l, s0 = 0, cum = [1], c = 1, sd = 1 / Math.sqrt(d);
      for (i = 0; i < d; i++) { x[i] = r.normal(); s0 += x[i] * x[i]; } s0 = Math.sqrt(s0); for (i = 0; i < d; i++) x[i] /= s0;
      for (l = 1; l <= 100; l++) { var y = new Float64Array(d), n2 = 0; for (i = 0; i < d; i++) { var a = 0; for (j = 0; j < d; j++) a += r.normal() * sd * x[j]; y[i] = a; n2 += a * a; } n2 = Math.sqrt(n2); for (i = 0; i < d; i++) x[i] = y[i] / n2; c *= n2; cum.push(c); }
      TR = cum; trSeed = S.seed; return TR;
    }
    Fig.stepper(root, [
      "The chain rule makes a gradient through many steps a <em>product</em>, so start with the simplest product: the same number \\(g\\) multiplied \\(L\\) times. With \\(g = 0.9\\), the product is \\(0.9^{50} = 0.0052\\) after 50 steps and \\(0.9^{100} = 2.7 \\times 10^{-5}\\) after 100. It <b>vanishes</b>. (The vertical axis is logarithmic: each gridline is a factor of 100.)",
      "With \\(g = 1.1\\) the same arithmetic <b>explodes</b>: \\(1.1^{50} = 117\\) and \\(1.1^{100} = 13{,}780\\). Only \\(g\\) very close to 1 avoids both, and a change of a single percent per step is enough to leave: \\(1.01^{1000} = 21{,}000\\) and \\(0.99^{1000} = 4.3 \\times 10^{-5}\\). Exponential growth and decay, as in the post on growth, is the whole mechanism.",
      "Now the same with matrices. Let each layer be a new \\(128 \\times 128\\) matrix \\(W\\) of random numbers with variance \\(g^2/128\\). Each entry of \\(Wx\\) is the dot product of a random row with \\(x\\), a number of size about \\(g\\lVert x \\rVert/\\sqrt{128}\\) (the square-root rule of the post on dimensions), and there are 128 of them, so \\(\\lVert Wx \\rVert \\approx g \\lVert x \\rVert\\): each layer multiplies the length by \\(g\\). The measured length (solid) follows \\(g^L\\) (dashed), with a wobble from the random draws. Here \\(g = 1.1\\).",
      "The same for \\(g = 0.9\\): the length shrinks as \\(0.9^L\\). The gradient flowing backwards through the layers is the same kind of product, of the transposed matrices, so it shrinks or grows the same way: early layers receive almost no signal (vanishing) or an enormous one (exploding). The wobble in the solid line comes from the particular random matrices; \"new random matrices\" draws others.",
      "At \\(g = 1\\) a typical vector keeps roughly its length, which looks safe. But a typical vector is not the whole story. The next panel replays a NumPy run with \\(d = 256\\) and \\(g = 1\\): the length of one random vector stays between 1.01 and 1.36, while the most that the product can stretch <em>any</em> vector, its spectral norm, grows from 1.97 for one layer to 6.19 after 20 and 7.86 after 50. A gradient is not a random vector, and it can find the stretched directions.",
      "That is the structure of the problem in the paper of Pascanu, Mikolov and Bengio (the next section): the gradient involves a product of Jacobian matrices, which \"can shrink to zero or explode to infinity\", along some directions. The practical answers differ. For exploding gradients, rescale the gradient when its length is too big (gradient clipping, below). For vanishing gradients, there is no rescaling that brings back information that is already gone, and the usual answers change the structure of the model."
    ], function (i) {
      if (i === 0) go({ mode: 0, kind: 0, g: 0.9, L: 100 }, 800); else if (i === 1) go({ mode: 0, kind: 0, g: 1.1, L: 100 }, 800); else if (i === 2) go({ mode: 0, kind: 1, g: 1.1, L: 100 }, 800);
      else if (i === 3) go({ mode: 0, kind: 1, g: 0.9, L: 100 }, 800); else if (i === 4) go({ mode: 1, kind: 1, g: 1, L: 50 }, 0); else go({ mode: 1, kind: 1, g: 1, L: 50 }, 0);
    }, { hold: 9000 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 440 : 380; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, k, g = S.g, Lm = Math.round(S.L);
      ctx.clearRect(0, 0, W, H0);
      var pb = { x: 56, y: 44, w: W - 76, h: H0 - 134 };
      if (S.mode === 1) {                           // replay of NumPy numbers
        var Ls = [1, 5, 20, 50], worst = [1.97, 3.57, 6.19, 7.86], typ = [1.01, 1.12, 1.26, 1.36], lo = Math.log10(0.5), hi = Math.log10(20);
        title(ctx, C, wide ? "g = 1, d = 256, independent random matrices, computed in NumPy" : "NumPy run: g = 1, d = 256", 14, 22);
        function Yv(v) { return pb.y + pb.h - (Math.log10(v) - lo) / (hi - lo) * pb.h; }
        ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "right"; [0.5, 1, 2, 5, 10, 20].forEach(function (v) { ctx.beginPath(); ctx.moveTo(pb.x, Yv(v)); ctx.lineTo(pb.x + pb.w, Yv(v)); ctx.stroke(); ctx.fillText(String(v), pb.x - 6, Yv(v) + 4); });
        var slot = pb.w / 4;
        Ls.forEach(function (L, q) { var cx = pb.x + slot * (q + 0.5); ctx.fillStyle = C.accent2; ctx.beginPath(); ctx.arc(cx - 22, Yv(worst[q]), 7, 0, 7); ctx.fill(); ctx.fillStyle = C.accent3; ctx.beginPath(); ctx.arc(cx + 22, Yv(typ[q]), 7, 0, 7); ctx.fill(); ctx.fillStyle = C.text; ctx.font = "600 12px " + C.mono; ctx.textAlign = "center"; ctx.fillText(String(worst[q]), cx - 22, Yv(worst[q]) - 12); ctx.fillText(String(typ[q]), cx + 22, Yv(typ[q]) - 12); ctx.fillStyle = C.muted; ctx.font = "11.5px " + C.mono; ctx.fillText(wide ? "after " + L + (L === 1 ? " layer" : " layers") : "L = " + L, cx, pb.y + pb.h + 20); });
        ctx.fillStyle = C.accent2; ctx.font = "12px " + C.mono; ctx.textAlign = "left"; ctx.fillText(wide ? "● most that any vector can be stretched (spectral norm)" : "● spectral norm (worst case)", pb.x, H0 - 40); ctx.fillStyle = C.accent3; ctx.fillText(wide ? "● length of one random unit vector after the product" : "● one random vector", pb.x, H0 - 20);
        ro.textContent = "NumPy, d = 256, g = 1: spectral norm after 1, 5, 20, 50 layers = " + worst.join(", ") + "; length of one random vector = " + typ.join(", "); return;
      }
      var lo2 = -10, hi2 = 8; function Y(le) { return pb.y + pb.h - (Math.max(lo2, Math.min(hi2, le)) - lo2) / (hi2 - lo2) * pb.h; } function X(l) { return pb.x + l / 100 * pb.w; }
      title(ctx, C, wide ? "size of a vector (or of a gradient) after L multiplications by g" : "size after L multiplications by g", 14, 22);
      ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "right"; ctx.lineWidth = 1;
      [-10, -8, -6, -4, -2, 0, 2, 4, 6, 8].forEach(function (v) { ctx.strokeStyle = v === 0 ? C.line2 : Fig.alpha(C.line, 0.6); ctx.beginPath(); ctx.moveTo(pb.x, Y(v)); ctx.lineTo(pb.x + pb.w, Y(v)); ctx.stroke(); ctx.fillText("1e" + (v < 0 ? "−" + (-v) : v), pb.x - 6, Y(v) + 4); });
      ctx.textAlign = "center"; [0, 20, 40, 60, 80, 100].forEach(function (v) { ctx.fillText(String(v), X(v), pb.y + pb.h + 15); }); ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText("number of multiplications L", pb.x + pb.w / 2, pb.y + pb.h + 33);
      ctx.save(); ctx.beginPath(); ctx.rect(pb.x, pb.y - 4, pb.w, pb.h + 8); ctx.clip();
      ctx.setLineDash([6, 4]); ctx.strokeStyle = C.muted; ctx.lineWidth = 2; ctx.beginPath(); for (i = 0; i <= 100; i++) { var ye = Y(i * Math.log10(g)); if (i) ctx.lineTo(X(i), ye); else ctx.moveTo(X(i), ye); } ctx.stroke(); ctx.setLineDash([]);
      var tr = null; if (S.kind === 1) { tr = trajectory(); ctx.strokeStyle = C.accent2; ctx.lineWidth = 2.8; ctx.beginPath(); for (i = 0; i <= 100; i++) { var ym = Y(Math.log10(Math.max(1e-30, tr[i])) + i * Math.log10(g)); if (i) ctx.lineTo(X(i), ym); else ctx.moveTo(X(i), ym); } ctx.stroke(); }
      ctx.restore(); ctx.lineWidth = 1;
      var lv = Math.pow(g, Lm), mv = tr ? tr[Lm] * lv : null;
      ctx.strokeStyle = Fig.alpha(C.text2, 0.5); ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(X(Lm), pb.y); ctx.lineTo(X(Lm), pb.y + pb.h); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = C.muted; ctx.beginPath(); ctx.arc(X(Lm), Y(Math.log10(lv)), 5.5, 0, 7); ctx.fill(); if (mv !== null) { ctx.fillStyle = C.accent2; ctx.beginPath(); ctx.arc(X(Lm), Y(Math.log10(mv)), 5.5, 0, 7); ctx.fill(); }
      var ty = H0 - 36; ctx.textAlign = "left"; ctx.font = "12.5px " + C.mono; ctx.fillStyle = C.text2; ctx.fillText("g = " + f3(g) + "   g^" + Lm + " = " + sci(lv) + "  (dashed)", 16, ty);
      if (mv !== null) { ctx.fillStyle = C.accent2; ctx.fillText((wide ? "random " + DIM + " × " + DIM + " layers: length after " + Lm + " layers = " : "random layers, L = " + Lm + ": ") + sci(mv) + "  (solid)", 16, ty + 19); }
      ro.textContent = "g = " + f3(g) + " · after " + Lm + " multiplications: g^L = " + sci(lv) + (mv !== null ? " · measured with random " + DIM + " × " + DIM + " layers: " + sci(mv) : "");
    }
    draw();
    return { redraw: draw };
  });
})();
