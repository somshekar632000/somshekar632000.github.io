/* Figures for "Basics: Floating Point and Precision".
 * Every number shown is produced by roundTo(), a round-to-nearest-even emulation of float32, bfloat16, float16 and the two
 * FP8 formats, checked against PyTorch on thousands of values (see the post). Figure 5 uses the real names and Kannada words
 * of the series. All random numbers come from a local generator, not from Fig.rng. */
(function () {
  "use strict";
  var Fig = window.Fig, cache = {};

  /* ---------------------------------------------------------------- number formats */
  var FM = {
    fp32: { key: "fp32", name: "float32", E: 8, M: 23, bias: 127, inf: true, max: 3.4028234663852886e38 },
    bf16: { key: "bf16", name: "bfloat16", E: 8, M: 7, bias: 127, inf: true, max: 3.3895313892515355e38 },
    fp16: { key: "fp16", name: "float16", E: 5, M: 10, bias: 15, inf: true, max: 65504 },
    e5m2: { key: "e5m2", name: "FP8 E5M2", E: 5, M: 2, bias: 15, inf: true, max: 57344 },
    e4m3: { key: "e4m3", name: "FP8 E4M3", E: 4, M: 3, bias: 7, inf: false, max: 448 }
  };
  function ulpAt(a, F) { var emin = 1 - F.bias, e = Math.floor(Math.log2(a)); if (Math.pow(2, e) > a) e--; else if (Math.pow(2, e + 1) <= a) e++; return Math.pow(2, Math.max(e, emin) - F.M); }
  function roundTo(x, F) {
    if (x !== x) return NaN; if (x === 0) return x;
    var s = x < 0 ? -1 : 1, a = Math.abs(x);
    if (!isFinite(a)) return F.inf ? s * Infinity : NaN;
    var ulp = ulpAt(a, F), q = a / ulp, fl = Math.floor(q), d = q - fl, r = d > 0.5 ? fl + 1 : d < 0.5 ? fl : (fl % 2 === 0 ? fl : fl + 1), v = r * ulp;
    if (v > F.max) return F.inf ? s * Infinity : s * F.max;     // E4M3 has no infinity: PyTorch's cast saturates at 448
    return s * v;
  }
  function R(x, F) { return F === FM.fp32 ? Math.fround(x) : roundTo(x, F); }
  Fig.fpRound = function (x, key) { return roundTo(x, FM[key]); };
  function fields(v, F) {            // sign, exponent field, mantissa field of a value that is representable in F
    var s = (v < 0 || Object.is(v, -0)) ? 1 : 0, a = Math.abs(v), emax = (1 << F.E) - 1, emin = 1 - F.bias;
    if (v !== v) return { s: 0, ef: emax, mf: F.inf ? Math.pow(2, F.M - 1) : Math.pow(2, F.M) - 1, kind: "nan" };
    if (!isFinite(a)) return { s: s, ef: emax, mf: 0, kind: "inf" };
    if (a === 0) return { s: s, ef: 0, mf: 0, kind: "zero" };
    if (a < Math.pow(2, emin)) return { s: s, ef: 0, mf: Math.round(a / Math.pow(2, emin - F.M)), kind: "sub" };
    var e = Math.floor(Math.log2(a)); if (Math.pow(2, e) > a) e--; else if (Math.pow(2, e + 1) <= a) e++;
    return { s: s, ef: e + F.bias, mf: Math.round((a / Math.pow(2, e) - 1) * Math.pow(2, F.M)), kind: "normal", e: e };
  }
  function bin(n, w) { var t = n.toString(2); while (t.length < w) t = "0" + t; return t; }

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
  function sci(v, d) { if (v === 0) return "0"; if (!isFinite(v)) return v > 0 ? "inf" : "-inf"; var e = Math.floor(Math.log10(Math.abs(v))), m = v / Math.pow(10, e); if (Math.abs(m) >= 9.9995) { m /= 10; e += 1; } return m.toFixed(d === undefined ? 2 : d) + "e" + e; }
  function num(v) { if (v !== v) return "NaN"; if (!isFinite(v)) return v > 0 ? "inf" : "-inf"; var a = Math.abs(v); if (a !== 0 && (a >= 1e7 || a < 1e-4)) return sci(v, 4); return String(Number(v.toPrecision(17))); }
  function big(x) { return Math.round(x).toLocaleString("en-US"); }
  function moveState(S, tgt, ms, draw, prev) {
    if (prev) prev.cancel();
    var from = {}, keys = Object.keys(tgt); keys.forEach(function (k) { from[k] = S[k]; });
    if (!ms || !keys.length) { keys.forEach(function (k) { S[k] = tgt[k]; }); draw(); return null; }
    return Fig.tween(ms, function (t) { var e = Fig.ease(t); keys.forEach(function (k) { S[k] = t >= 1 ? tgt[k] : Fig.lerp(from[k], tgt[k], e); }); draw(); });
  }
  function lines(ctx, arr, x, y, step) { arr.forEach(function (l, i) { if (!l) return; ctx.fillStyle = l[1]; ctx.font = l[2]; ctx.fillText(l[0], x, y + i * step); }); }
  function vline(ctx, x, y0, y1, col, dash, lw) { ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw || 1.6; if (dash) ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); ctx.restore(); }
  function parseVal(t) { var v = parseFloat(String(t).replace(/[,\s]/g, "")); return isNaN(v) ? null : v; }
  function fcol(C, k) { return k === "fp32" ? C.accent3 : k === "bf16" ? C.accent2 : k === "fp16" ? C.accent : k === "e5m2" ? C.accent4 : C.muted; }

  /* ================================================================== 1. the bits of a number */
  Fig.register("fp-bits", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, quiet = false, inV = root.querySelector("input.fv");
    var S = { fmt: "fp32", x: 0.1 };
    var ctl = Fig.bind(root, function (n) { if (quiet) return; if (n === "fmt") { S.fmt = ctl.get("fmt"); draw(); } });
    inV.addEventListener("input", function () { var v = parseVal(inV.value); if (v !== null) { S.x = v; draw(); } });
    function sync() { quiet = true; setSeg(root, "fmt", S.fmt, ctl); inV.value = String(S.x); quiet = false; }
    function go(f, x) { S.fmt = f; S.x = x; sync(); draw(); }
    Fig.stepper(root, [
      "A floating-point number is stored as three fields of bits: a <b>sign</b> (red), an <b>exponent</b> (orange) and a <b>mantissa</b> (blue). Here is 0.1 as a 32-bit float (float32). The sign is 0 (positive). The exponent field holds 123, and 127 is subtracted (the <b>bias</b>) to get \\(-4\\). The mantissa field holds 5,033,165, which means \\(1 + 5{,}033{,}165/2^{23} = 1.6000000238\\). The number is \\((-1)^s \\times 2^{e} \\times (1 + m/2^{23}) = 2^{-4} \\times 1.6000000238\\).",
      "That is not 0.1. The stored number is 0.10000000149011612, off by \\(1.5 \\times 10^{-9}\\), a relative error of \\(1.5 \\times 10^{-8}\\). No finite string of bits holds 0.1 in binary exactly (it is \\(0.000110011001100\\ldots\\) forever), so every format stores the nearest number it can. This is <b>rounding</b>, and the largest relative rounding error is about \\(\\varepsilon/2\\), where \\(\\varepsilon\\), the <b>machine epsilon</b>, is the gap between 1 and the next number.",
      "The same 0.1 in float16 (5 exponent bits, 10 mantissa bits): 0.0999755859375, off by \\(2.4 \\times 10^{-4}\\) in relative terms: three digits instead of seven or eight.",
      "And in bfloat16, with the exponent of float32 (8 bits) but only 7 mantissa bits: 0.10009765625, a relative error of \\(9.8 \\times 10^{-4}\\), one digit less than float16 and 2^3 times coarser. What bfloat16 buys is range, which is the next step.",
      "Range. The largest float16 is 65,504. 70,000 does not fit: it rounds to <b>infinity</b>. The mantissa and exponent have only so many patterns, and the exponent field stops at 30 (31 is reserved for infinity and NaN).",
      "In bfloat16, 70,000 is stored as 70,144: finite, but with a gap of 512 between neighbours (0.2% off). Range or precision: float16 has more of the second, bfloat16 more of the first (its largest number is \\(3.4 \\times 10^{38}\\), like float32).",
      "Now the small end. 3e-8 in float16 is below the smallest <em>normal</em> number, 6.1e-5, where the exponent field is 0. There the format uses <b>subnormal</b> numbers: no implicit leading 1, a fixed exponent \\(2^{-14}\\), and a mantissa that counts steps of \\(2^{-24}\\). 3e-8 lands on the smallest of them, \\(5.96 \\times 10^{-8}\\), a relative error of 99%: it keeps one significant bit. Anything below half of that, 2.98e-8, becomes exactly 0, which is <b>underflow</b>. Try 1e-8."
    ], function (i) { if (i === 0) go("fp32", 0.1); else if (i === 1) go("fp32", 0.1); else if (i === 2) go("fp16", 0.1); else if (i === 3) go("bf16", 0.1); else if (i === 4) go("fp16", 70000); else if (i === 5) go("bf16", 70000); else go("fp16", 3e-8); }, { hold: 9500 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 520 : 400; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, F = FM[S.fmt], i, x = S.x, v = R(x, F), f = fields(v, F), nb = 1 + F.E + F.M;
      ctx.clearRect(0, 0, W, H0); title(ctx, C, F.name + ": " + nb + " bits = 1 sign + " + F.E + " exponent + " + F.M + " mantissa", 14, 22, F.name + ": 1 sign + " + F.E + " exp + " + F.M + " mantissa");
      var cw = Math.min(26, (W - 28) / nb), x0 = (W - cw * nb) / 2, y0 = 44, bits = bin(f.s, 1) + bin(f.ef, F.E) + bin(f.mf, F.M);
      for (i = 0; i < nb; i++) { var col = i === 0 ? C.danger : i <= F.E ? C.accent2 : C.accent3; ctx.fillStyle = Fig.alpha(col, 0.2); ctx.fillRect(x0 + i * cw + 0.5, y0, cw - 1, 30); ctx.strokeStyle = Fig.alpha(col, 0.8); ctx.strokeRect(x0 + i * cw + 0.5, y0 + 0.5, cw - 1, 29); ctx.fillStyle = C.text; ctx.font = "600 " + Math.min(14, cw * 0.62) + "px " + C.mono; ctx.textAlign = "center"; ctx.fillText(bits[i], x0 + i * cw + cw / 2, y0 + 20); }
      ctx.font = "11px " + C.mono; ctx.fillStyle = C.danger; ctx.fillText("sign", x0 + cw / 2, y0 + 46); ctx.fillStyle = C.accent2; ctx.fillText("exponent", x0 + cw * (1 + F.E / 2), y0 + 46); ctx.fillStyle = C.accent3; ctx.fillText("mantissa", x0 + cw * (1 + F.E + F.M / 2), y0 + 46);
      var ty = y0 + 78, st = 20; ctx.textAlign = "left"; var L = [], emaxF = (1 << F.E) - 1, emin = 1 - F.bias;
      L.push(["you typed " + num(x), C.text2, "12.5px " + C.mono]);
      if (f.kind === "nan") L.push(["stored as NaN (not a number): the exponent field is all ones", C.danger, "600 12.5px " + C.mono]);
      else if (f.kind === "inf") L.push(["too large for " + F.name + " (largest " + num(F.max) + "): stored as " + (v > 0 ? "" : "-") + "infinity, exponent field all ones", C.danger, "600 12.5px " + C.mono]);
      else if (f.kind === "zero") L.push(["too small for " + F.name + " (smallest subnormal " + num(Math.pow(2, emin - F.M)) + "): stored as 0, which is underflow", C.danger, "600 12.5px " + C.mono]);
      else {
        var sg = f.s ? "-" : "";
        L.push(["sign s = " + f.s + "    exponent field = " + f.ef + (f.kind === "sub" ? "  (0 means subnormal)" : "  →  " + f.ef + " − " + F.bias + " = " + f.e), C.text2, "12.5px " + C.mono]);
        if (f.kind === "normal") { L.push(["mantissa field = " + big(f.mf) + "  →  1 + " + big(f.mf) + " / 2^" + F.M + " = " + num(1 + f.mf / Math.pow(2, F.M)), C.text2, "12.5px " + C.mono]); L.push(["value = (−1)^" + f.s + " × 2^" + f.e + " × " + num(1 + f.mf / Math.pow(2, F.M)) + " = " + sg + num(Math.abs(v)), C.accent, "600 12.5px " + C.mono]); }
        else { L.push(["mantissa field = " + big(f.mf) + "  →  value = (−1)^" + f.s + " × 2^" + emin + " × " + big(f.mf) + " / 2^" + F.M + " = " + sg + num(Math.abs(v)), C.accent, "600 12.5px " + C.mono]); }
        var err = v - x, ulp = ulpAt(Math.abs(v), F);
        L.push(["error " + sci(err, 2) + (x !== 0 ? "   relative " + sci(Math.abs(err / x), 2) : "") + "     neighbours of the stored value are " + sci(ulp, 2) + " apart", Math.abs(err / x) > 0.01 ? C.danger : C.text2, "12px " + C.mono]);
      }
      if (!F.inf && isFinite(x) && Math.abs(x) > F.max) L.push(["above " + F.max + ": the conversion saturates at the largest number (FP8 E4M3 has no infinity)", C.danger, "600 12px " + C.mono]);
      L.push(null); L.push(["smallest subnormal " + num(Math.pow(2, emin - F.M)) + "   smallest normal " + num(Math.pow(2, emin)) + "   largest " + num(F.max), C.muted, "11.5px " + C.mono]); L.push(["machine epsilon (gap between 1 and the next number) " + num(Math.pow(2, -F.M)), C.muted, "11.5px " + C.mono]);
      lines(ctx, L, 16, ty, st);
      ro.textContent = F.name + ": " + num(x) + " is stored as " + num(v) + " (bits " + bits + ")";
    }
    sync(); draw();
    return { redraw: draw };
  });

  /* ================================================================== 2. gaps between numbers */
  Fig.register("fp-gaps", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false;
    var S = { view: "rel", lx: 0 };
    var ctl = Fig.bind(root, function (n) { if (quiet) return; if (n === "view") { S.view = ctl.get("view"); draw(); } else if (n === "lx") { S.lx = ctl.get("lx"); draw(); } });
    function sync() { quiet = true; setSeg(root, "view", S.view, ctl); setRange(root, ctl, "lx", Math.round(S.lx * 100) / 100); quiet = false; }
    function go(t, ms) { if (t.view) S.view = t.view; var o = {}; if (t.lx !== undefined) o.lx = t.lx; tw = moveState(S, o, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); sync(); }
    Fig.stepper(root, [
      "Floating-point numbers are not evenly spaced. Each time the exponent goes up by one, the spacing doubles. This chart shows the gap between a number and the next one that the format can store, for five formats (blue: float32, orange: bfloat16, green: float16, pink: FP8 E5M2, grey: FP8 E4M3). Each curve is a staircase: constant gaps within a power of two, then twice as large. Near 1 the gap is \\(1.2 \\times 10^{-7}\\) in float32 and \\(7.8 \\times 10^{-3}\\) in bfloat16; near 1,000 it is 512 times larger.",
      "Divide the gap by the number and the staircase becomes a saw-tooth: the <b>relative gap</b> is between \\(\\varepsilon/2\\) and \\(\\varepsilon\\) all the way across the range: \\(6\\text{e-}8\\) to \\(1.2\\text{e-}7\\) for float32, \\(0.4\\%\\) to \\(0.8\\%\\) for bfloat16, \\(0.05\\%\\) to \\(0.1\\%\\) for float16. A floating-point number keeps a fixed number of significant digits, wherever it is: that is the point of the format.",
      "At the small end, the rule changes. Below the smallest normal number the gap stops shrinking (it stays at \\(2^{-24}\\) for float16), so the relative gap climbs, up to 100% at the smallest subnormal number: the digits drain away. The curves end at the smallest subnormal on the left (below it, numbers round to 0) and the largest number on the right (above it, to infinity). float16 covers about \\(6 \\times 10^{-8}\\) to \\(6.5 \\times 10^{4}\\); bfloat16 and float32 cover \\(10^{-38}\\) to \\(10^{38}\\).",
      "What the gap means for arithmetic. Add a small update to a number \\(x\\) and the sum is rounded to the nearest stored number, so an update smaller than <b>half the gap</b> at \\(x\\) changes nothing. For a weight near 1.0 the smallest update that registers is \\(6 \\times 10^{-8}\\) in float32, \\(4.9 \\times 10^{-4}\\) in float16, and \\(3.9 \\times 10^{-3}\\) in bfloat16: adding 0.001 to 1.0 in bfloat16 leaves it at 1.0. Move the slider to a larger number and these thresholds rise in proportion."
    ], function (i) { if (i === 0) go({ view: "abs", lx: 0 }, 500); else if (i === 1) go({ view: "rel", lx: 0 }, 500); else if (i === 2) go({ view: "rel", lx: -6 }, 800); else go({ view: "rel", lx: 0 }, 700); }, { hold: 9500 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 600 : 400; }, function () { draw(); });
    function gapAt(x, F) { return ulpAt(x, F); }
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, keys = ["fp32", "bf16", "fp16", "e5m2", "e4m3"], rel = S.view === "rel";
      ctx.clearRect(0, 0, W, H0);
      var pb = { x: 56, y: 40, w: W - 76, h: H0 - (wide ? 150 : 210) }, xl = [-46, 39], yl = rel ? [-8.5, 0.3] : [-50, 38];
      function X(lx) { return pb.x + (lx - xl[0]) / (xl[1] - xl[0]) * pb.w; } function Y(ly) { return pb.y + pb.h - (Math.max(yl[0], Math.min(yl[1], ly)) - yl[0]) / (yl[1] - yl[0]) * pb.h; }
      title(ctx, C, rel ? "gap to the next number, divided by the number" : "gap to the next number", 14, 22, rel ? "relative gap to the next number" : "gap to the next number");
      ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "right"; (rel ? [-8, -6, -4, -2, 0] : [-40, -30, -20, -10, 0, 10, 20, 30]).forEach(function (v) { ctx.beginPath(); ctx.moveTo(pb.x, Y(v)); ctx.lineTo(pb.x + pb.w, Y(v)); ctx.stroke(); ctx.fillText("1e" + (v < 0 ? "−" + (-v) : v), pb.x - 6, Y(v) + 4); });
      ctx.textAlign = "center"; (wide ? [-40, -30, -20, -10, 0, 10, 20, 30] : [-40, -20, 0, 20]).forEach(function (v) { ctx.fillText("1e" + (v < 0 ? "−" + (-v) : v), X(v), pb.y + pb.h + 14); }); ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText("the number x", pb.x + pb.w / 2, pb.y + pb.h + 32);
      keys.forEach(function (k) {
        var F = FM[k], lo = Math.log10(Math.pow(2, 1 - F.bias - F.M)), hi = Math.log10(F.max), n = 700, started = false; ctx.strokeStyle = fcol(C, k); ctx.lineWidth = 2; ctx.beginPath();
        for (i = 0; i <= n; i++) { var lx = lo + (hi - lo) * i / n, x = Math.pow(10, lx), g = gapAt(x, F), ly = Math.log10(rel ? g / x : g); if (!started) { ctx.moveTo(X(lx), Y(ly)); started = true; } else ctx.lineTo(X(lx), Y(ly)); } ctx.stroke(); ctx.lineWidth = 1;
        ctx.fillStyle = fcol(C, k); ctx.beginPath(); ctx.arc(X(lo), Y(Math.log10(rel ? 1 : Math.pow(2, 1 - F.bias - F.M))), 3.5, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(X(hi), Y(Math.log10(rel ? Math.pow(2, -F.M) : gapAt(F.max, F))), 3.5, 0, 7); ctx.fill();
      });
      var xs = Math.pow(10, S.lx); vline(ctx, X(S.lx), pb.y, pb.y + pb.h, C.danger, [4, 3], 1.6);
      var ly2 = pb.y + pb.h + 56, xtxt = (S.lx >= -3 && S.lx <= 6 ? String(Number(xs.toPrecision(3))) : sci(xs, 2)), L = [[wide ? "at x = " + xtxt + ", an update smaller than half the gap is lost:" : "half the gap at x = " + xtxt + ":", C.text, "600 12px " + C.mono]], row = "";
      keys.forEach(function (k, j) { var F = FM[k]; if (xs >= Math.pow(2, 1 - F.bias - F.M) && xs <= F.max) row = F.name + " " + sci(gapAt(xs, F) / 2, 1); else row = F.name + " (outside its range)"; L.push([row, fcol(C, k), "12px " + C.mono]); });
      ctx.textAlign = "left"; if (wide) { lines(ctx, L.slice(0, 1), 14, ly2, 18); keys.forEach(function (k, j) { ctx.fillStyle = fcol(C, k); ctx.font = "12px " + C.mono; ctx.fillText(L[j + 1][0], 14 + (j % 3) * (W / 3), ly2 + 22 + Math.floor(j / 3) * 18); }); } else lines(ctx, L, 14, ly2, 18);
      ro.textContent = "x = " + sci(xs, 2) + " · half the gap: " + keys.map(function (k) { var F = FM[k]; return xs >= Math.pow(2, 1 - F.bias - F.M) && xs <= F.max ? F.name + " " + sci(gapAt(xs, F) / 2, 1) : F.name + " out of range"; }).join(", ");
    }
    sync(); draw();
    return { redraw: draw };
  });

  /* ================================================================== 3. summing */
  Fig.register("fp-sum", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, memo = {};
    var S = { fmt: "fp16", how: "seq", ln: 4 };
    var ctl = Fig.bind(root, function (n) { if (quiet) return; if (n === "fmt") { S.fmt = ctl.get("fmt"); draw(); } else if (n === "how") { S.how = ctl.get("how"); draw(); } else if (n === "ln") { S.ln = ctl.get("ln"); draw(); } });
    function sync() { quiet = true; setSeg(root, "fmt", S.fmt, ctl); setSeg(root, "how", S.how, ctl); setRange(root, ctl, "ln", Math.round(S.ln * 100) / 100); quiet = false; }
    function go(t, ms) { S.fmt = t.fmt; S.how = t.how; tw = moveState(S, { ln: t.ln }, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); sync(); }
    function run(F, n, how) {
      var key = F.key + ":" + n + ":" + how; if (memo[key]) return memo[key];
      var inc = R(0.1, F), s = 0, i, out = { inc: inc }, pts = [], step = Math.max(1, Math.floor(n / 300));
      if (how === "seq") { for (i = 1; i <= n; i++) { s = R(s + inc, F); if (i % step === 0 || i === n) pts.push([i, s]); } out.sum = s; out.pts = pts; }
      else if (how === "wide") { var a = 0; for (i = 1; i <= n; i++) { a = Math.fround(a + inc); if (i % step === 0 || i === n) pts.push([i, a]); } out.sum = a; out.pts = pts; }
      else if (how === "pair") { var arr = new Float64Array(n); arr.fill(inc); var len = n; while (len > 1) { var h = len >> 1, k; for (k = 0; k < h; k++) arr[k] = R(arr[2 * k] + arr[2 * k + 1], F); if (len & 1) arr[h] = arr[len - 1], len = h + 1; else len = h; } out.sum = arr[0]; }
      else { var c = 0, t, y; for (i = 1; i <= n; i++) { y = R(inc - c, F); t = R(s + y, F); c = R(R(t - s, F) - y, F); s = t; } out.sum = s; }
      memo[key] = out; return out;
    }
    Fig.stepper(root, [
      "Add up 10,000 copies of 0.1, one at a time, in float16. The sum climbs at first, then goes flat: at the 2,208th addition it reaches 256.0 and stays there. The reason is the gap from the last figure. Near 256 the gap between float16 numbers is 0.25, and an update of 0.1 is less than half of it, so 256 + 0.1 rounds back to 256. The final answer is 256 where the exact answer is 1,000.",
      "In bfloat16 the same sum stalls at 32, after 277 additions: the gap near 32 is 0.25, and the stored 0.1 is 0.1001. A running total in a low-precision format can stop absorbing numbers long before it overflows.",
      "float32 has more room, but not unlimited room. Add 1,000,000 copies of 0.1 one at a time and the answer is 100,958.34 where the exact sum of the stored numbers is 100,000.0015: an error of 0.96%. The error does not come from one bad step. It comes from a million roundings, each one small, and they do not cancel because once the total is large, every addition is rounded to a coarser grid.",
      "The order of the additions matters. <b>Pairwise</b> summation adds the numbers in pairs, then adds the pairs, and so on, so that every addition is between numbers of similar size. The error falls from 0.96% to about \\(10^{-8}\\) (1.5e-8 for the binary tree of this figure), close to the best a float32 can do. NumPy's <code>sum</code> pairs up the numbers in blocks and gets 100,000.0078 here, an error of \\(6 \\times 10^{-8}\\).",
      "<b>Kahan summation</b> keeps the rounding error of each addition in a second variable and puts it back into the next one: it gets 100,000.0 in float32. It costs a few more operations per number.",
      "The other fix is what GPUs do: keep the numbers in the low-precision format but accumulate their sum in float32 (the \"float32 accumulator\" button). Sixteen-bit numbers added into a 32-bit sum come out right: 10,000 copies of the float16 0.1 give 999.76 (the sum can be rounded to float16 once, at the end), which is 10,000 times the stored 0.0999756. The mixed-precision paper that the next section reads states this rule: reductions should be carried out in float32."
    ], function (i) { if (i === 0) go({ fmt: "fp16", how: "seq", ln: 4 }, 500); else if (i === 1) go({ fmt: "bf16", how: "seq", ln: 4 }, 500); else if (i === 2) go({ fmt: "fp32", how: "seq", ln: 6 }, 800); else if (i === 3) go({ fmt: "fp32", how: "pair", ln: 6 }, 600); else if (i === 4) go({ fmt: "fp32", how: "kahan", ln: 6 }, 600); else go({ fmt: "fp16", how: "wide", ln: 4 }, 600); }, { hold: 9500 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 610 : 400; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, F = FM[S.fmt], n = Math.min(F === FM.fp32 ? 1e6 : 1e5, Math.max(2, Math.round(Math.pow(10, S.ln)))), r = run(F, n, S.how), exact = n * r.inc, truth = n * 0.1;
      ctx.clearRect(0, 0, W, H0); title(ctx, C, "adding " + big(n) + " copies of 0.1 in " + F.name + (S.how === "seq" ? ", one at a time" : S.how === "pair" ? ", pairwise" : S.how === "kahan" ? ", with Kahan's correction" : ", into a float32 accumulator"), 14, 22, F.name + ", " + big(n) + " × 0.1, " + (S.how === "seq" ? "one by one" : S.how === "pair" ? "pairwise" : S.how === "kahan" ? "Kahan" : "float32 acc."));
      var pw = wide ? W * 0.58 : W - 24, px = 56, py = 44, ph = wide ? H0 - 178 : 220;
      ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "right"; var top = Math.max(exact, r.sum) * 1.04, mag = Math.pow(10, Math.floor(Math.log10(top))), ymax = Math.ceil(top / (mag / 2)) * (mag / 2);
      function X(k) { return px + k / n * (pw - px - 8); } function Y(v) { return py + ph - v / ymax * ph; }
      [0, 0.5, 1].forEach(function (q) { var v = q * ymax; ctx.beginPath(); ctx.moveTo(px, Y(v)); ctx.lineTo(px + pw - px - 8, Y(v)); ctx.stroke(); ctx.fillText(v >= 1000 ? big(v) : String(Number(v.toPrecision(3))), px - 6, Y(v) + 4); });
      ctx.textAlign = "center"; ctx.fillText("0", X(0), py + ph + 14); ctx.fillText(big(n), X(n), py + ph + 14); ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText("number of additions", px + (pw - px - 8) / 2, py + ph + 32);
      ctx.setLineDash([6, 4]); ctx.strokeStyle = C.muted; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(n), Y(exact)); ctx.stroke(); ctx.setLineDash([]);
      if (r.pts) { ctx.strokeStyle = C.accent2; ctx.lineWidth = 2.8; ctx.beginPath(); ctx.moveTo(X(0), Y(0)); r.pts.forEach(function (p) { ctx.lineTo(X(p[0]), Y(p[1])); }); ctx.stroke(); }
      else { ctx.fillStyle = C.accent2; ctx.beginPath(); ctx.arc(X(n), Y(r.sum), 7, 0, 7); ctx.fill(); }
      ctx.lineWidth = 1;
      // right panel: errors of the four ways
      var ways = [["seq", "one at a time"], ["pair", "pairwise"], ["kahan", "Kahan"], ["wide", "float32 accumulator"]], qx = wide ? pw + 24 : 14, qy = wide ? py + 10 : py + ph + 74, qw = wide ? W - qx - 18 : W - 28, rows = ways.map(function (w) { var rr = run(F, n, w[0]); return [w[1], Math.abs(rr.sum - exact) / exact, rr.sum, w[0]]; });
      ctx.fillStyle = C.text2; ctx.font = "600 12.5px " + C.head; ctx.textAlign = "left"; ctx.fillText("relative error of the sum, four ways", qx, qy - 6);
      rows.forEach(function (rw, j) { var yy = qy + 12 + j * 34, v = rw[1], lg = v > 0 ? Math.log10(v) : -9, wd = Math.max(2, (Math.min(0, Math.max(-9, lg)) + 9) / 9 * (qw - 8)); ctx.fillStyle = rw[3] === S.how ? Fig.alpha(C.accent2, 0.85) : Fig.alpha(C.accent3, 0.5); ctx.fillRect(qx, yy, wd, 14); ctx.fillStyle = C.text; ctx.font = "11.5px " + C.mono; ctx.textAlign = "left"; ctx.fillText(rw[0] + ":  " + (v === 0 ? "exact" : sci(v, 1)), qx, yy + 28); });
      ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.fillText("bar length: 1e−9 on the left to 1 (100%) on the right", qx, qy + 12 + 4 * 34 + 14);
      var ty = wide ? H0 - 76 : qy + 12 + 4 * 34 + 34; ctx.textAlign = "left";
      lines(ctx, [[wide ? "stored 0.1 = " + num(r.inc) + "     exact sum of the stored numbers = " + num(Number(exact.toPrecision(10))) : "exact sum of the stored 0.1s: " + num(Number(exact.toPrecision(10))), C.text2, "12px " + C.mono], ["result " + num(Number(r.sum.toPrecision(10))) + "    relative error " + sci(Math.abs(r.sum - exact) / exact, 2) + (r.sum !== exact && S.how === "seq" ? "" : ""), r.sum === exact || Math.abs(r.sum - exact) / exact < 1e-5 ? C.accent : C.danger, "600 12px " + C.mono]], 14, ty, 19);
      ro.textContent = F.name + ", " + big(n) + " additions, " + S.how + ": result " + num(Number(r.sum.toPrecision(10))) + " · exact sum of the stored numbers " + num(Number(exact.toPrecision(10))) + " · relative error " + sci(Math.abs(r.sum - exact) / exact, 2);
    }
    sync(); draw();
    return { redraw: draw };
  });

  /* ================================================================== 4. softmax in half precision */
  Fig.register("fp-softmax", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, memo = {};
    var S = { fmt: "fp16", m: 12, stable: 0, view: "row" };
    var ctl = Fig.bind(root, function (n) { if (quiet) return; if (n === "fmt") { S.fmt = ctl.get("fmt"); draw(); } else if (n === "m") { S.m = ctl.get("m"); S.view = "row"; draw(); } else if (n === "stable") { S.stable = ctl.get("stable") === "yes" ? 1 : 0; draw(); } });
    function sync() { quiet = true; setSeg(root, "fmt", S.fmt, ctl); setSeg(root, "stable", S.stable ? "yes" : "no", ctl); setRange(root, ctl, "m", Math.round(S.m * 10) / 10); quiet = false; }
    function go(t, ms) { S.fmt = t.fmt; S.stable = t.stable; S.view = t.view; tw = moveState(S, t.m === undefined ? {} : { m: t.m }, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); sync(); }
    function rows(F, dk, scaled) {
      var key = F.key + dk + scaled; if (memo[key] !== undefined) return memo[key]; var r = rng(555 + dk * 3 + (scaled ? 1 : 0)), bad = 0, tot = 600, t, j, i;
      for (t = 0; t < tot; t++) { var q = new Float64Array(dk), s = [], ok = true; for (i = 0; i < dk; i++) q[i] = r.normal(); for (j = 0; j < 10; j++) { var a = 0; for (i = 0; i < dk; i++) a += q[i] * r.normal(); s.push(scaled ? a / Math.sqrt(dk) : a); } var e = s.map(function (v) { return R(Math.exp(R(v, F)), F); }), sum = 0; e.forEach(function (v) { sum = R(sum + v, F); }); e.forEach(function (v) { var p = R(v / sum, F); if (!isFinite(p)) ok = false; }); if (!ok) bad++; }
      memo[key] = bad / tot; return memo[key];
    }
    Fig.stepper(root, [
      "Softmax exponentiates the scores. Take two scores, 12 and 11, which would give probabilities 0.731 and 0.269. In float16, \\(e^{12} = 162{,}755\\) is above the largest float16, 65,504, so it becomes <b>infinity</b>. \\(e^{11}\\) = 59,872 fits. The sum is infinite, and the division gives \\(\\infty/\\infty\\) = <b>NaN</b> for the first and 0 for the second. The right answer was never in doubt, and the arithmetic cannot find it.",
      "The fix uses the fact from the softmax post that only differences between scores matter. Subtract the largest score before exponentiating: the scores become 0 and \\(-1\\), the exponentials 1 and 0.368, and nothing can exceed 1. The probabilities come out as 0.731 and 0.269. Every serious softmax does this.",
      "In bfloat16, which has the range of float32, the naive version does not overflow (\\(e^{12}\\) is only 162,755 against \\(3.4 \\times 10^{38}\\)). It does have 7 mantissa bits, so each exponential is stored to about 0.4%. Overflow can be avoided by range, and precision cannot be recovered by range.",
      "How often does this happen for real? Take the attention scores of the last posts: one random query against 10 random keys, with the scores unscaled so that their standard deviation is \\(\\sqrt{d_k}\\) (22.6 for \\(d_k = 512\\)). A score above \\(\\ln 65{,}504 = 11.09\\) overflows float16. With \\(d_k = 512\\) the naive float16 softmax fails in about 97% of rows: almost every one has some score above 11. Dividing by \\(\\sqrt{d_k}\\) brings the scores down to a spread of 1 and none fail."
    ], function (i) { if (i === 0) go({ fmt: "fp16", m: 12, stable: 0, view: "row" }, 600); else if (i === 1) go({ fmt: "fp16", m: 12, stable: 1, view: "row" }, 600); else if (i === 2) go({ fmt: "bf16", m: 12, stable: 0, view: "row" }, 600); else go({ fmt: "fp16", m: 12, stable: 0, view: "attn" }, 0); }, { hold: 9000 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 520 : 380; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, F = FM[S.fmt];
      ctx.clearRect(0, 0, W, H0);
      if (S.view === "attn") {
        title(ctx, C, "attention rows (10 random keys) whose naive softmax gives inf or NaN, in " + F.name, 14, 22, "rows where softmax breaks, " + F.name);
        var dks = [16, 64, 256, 512], bw = Math.min(110, (W - 100) / 8), px = 50, py = 56, ph = H0 - 170, x0 = (W - 8 * bw - 70) / 2 + 30, res = [];
        ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "right"; [0, 50, 100].forEach(function (v) { var yy = py + ph - v / 100 * ph; ctx.beginPath(); ctx.moveTo(x0 - 10, yy); ctx.lineTo(x0 + 8 * bw + 70, yy); ctx.stroke(); ctx.fillText(v + "%", x0 - 14, yy + 4); });
        dks.forEach(function (dk, g) { [false, true].forEach(function (sc, h) { var v = rows(F, dk, sc) * 100, xx = x0 + g * (2 * bw + 18) + h * bw, hh = v / 100 * ph; ctx.fillStyle = sc ? Fig.alpha(C.accent, 0.8) : Fig.alpha(C.danger, 0.8); ctx.fillRect(xx, py + ph - hh, bw - 4, Math.max(1.5, hh)); ctx.fillStyle = C.text; ctx.font = "600 11.5px " + C.mono; ctx.textAlign = "center"; ctx.fillText(v.toFixed(1) + "%", xx + (bw - 4) / 2, py + ph - hh - 5); res.push(dk + (sc ? " scaled " : " unscaled ") + v.toFixed(1) + "%"); }); ctx.fillStyle = C.muted; ctx.font = "11.5px " + C.mono; ctx.fillText("d_k = " + dk, x0 + g * (2 * bw + 18) + bw, py + ph + 16); });
        ctx.textAlign = "left"; ctx.fillStyle = C.danger; ctx.font = "12px " + C.mono; ctx.fillText("■ scores as they come (spread √d_k)", 20, H0 - 44); ctx.fillStyle = C.accent; ctx.fillText("■ scores divided by √d_k (spread 1)", 20, H0 - 24);
        ro.textContent = F.name + ": rows with inf or NaN from a naive softmax · " + res.join(", "); return;
      }
      title(ctx, C, "softmax of the scores (m, m − 1), " + (S.stable ? "after subtracting the largest" : "naive") + ", in " + F.name, 14, 22, "softmax of (m, m − 1), " + (S.stable ? "stable" : "naive") + ", " + F.name);
      var m = S.m, sc = [m, m - 1], z = S.stable ? sc.map(function (v) { return v - m; }) : sc, e = z.map(function (v) { return R(Math.exp(R(v, F)), F); }), sum = R(e[0] + e[1], F), p = e.map(function (v) { return R(v / sum, F); }), tp = [1 / (1 + Math.exp(-1)), 1 / (1 + Math.exp(1))];
      var bwid = wide ? 150 : 110, gx = wide ? 60 : 20, gy = 70, hh = 160;
      lines(ctx, [["scores            " + sc.map(function (v) { return v.toFixed(1); }).join("   "), C.text2, "12.5px " + C.mono], ["fed to exp()      " + z.map(function (v) { return v.toFixed(1); }).join("   "), C.text2, "12.5px " + C.mono], ["exp() in " + F.name + "   " + e.map(function (v) { return num(Number(v.toPrecision(6))); }).join("   "), e.some(function (v) { return !isFinite(v); }) ? C.danger : C.text, "600 12.5px " + C.mono], ["their sum         " + num(Number(sum.toPrecision(6))), !isFinite(sum) ? C.danger : C.text2, "12.5px " + C.mono]], 14, 54, 20);
      var by = 170; p.forEach(function (v, k) { var x = gx + k * (bwid + 40), ok = isFinite(v) && v === v, h2 = ok ? v * hh : 0; ctx.fillStyle = ok ? Fig.alpha(C.accent3, 0.8) : Fig.alpha(C.danger, 0.25); ctx.fillRect(x, by + hh - (ok ? h2 : hh), bwid, ok ? Math.max(1, h2) : hh); ctx.strokeStyle = C.accent; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 6, by + hh - tp[k] * hh); ctx.lineTo(x + bwid + 6, by + hh - tp[k] * hh); ctx.stroke(); ctx.lineWidth = 1; ctx.fillStyle = ok ? C.text : C.danger; ctx.font = "700 14px " + C.mono; ctx.textAlign = "center"; ctx.fillText(ok ? num(Number(v.toPrecision(5))) : (v !== v ? "NaN" : "inf"), x + bwid / 2, by + hh / 2 + (ok && h2 < 40 ? -4 : 6)); ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText("p" + (k + 1) + "  (true " + tp[k].toFixed(4) + ")", x + bwid / 2, by + hh + 16); });
      ctx.fillStyle = C.accent; ctx.font = "11px " + C.mono; ctx.textAlign = "left"; ctx.fillText("green line: the true probability", 14, H0 - 12);
      ro.textContent = F.name + " · scores (" + m.toFixed(1) + ", " + (m - 1).toFixed(1) + ") · " + (S.stable ? "stable" : "naive") + " · probabilities " + p.map(function (v) { return num(Number(v.toPrecision(5))); }).join(", ");
    }
    sync(); draw();
    return { redraw: draw };
  });

  /* ================================================================== 5. products of probabilities */
  function loadWords() {
    if (!cache.w) cache.w = Promise.all([
      fetch("/assets/data/names.txt").then(function (r) { if (!r.ok) throw new Error("names.txt " + r.status); return r.text(); }),
      fetch("/assets/data/kannada-words.txt").then(function (r) { if (!r.ok) throw new Error("kannada-words.txt " + r.status); return r.text(); }),
      fetch("/assets/data/svd-bigram.json").then(function (r) { if (!r.ok) throw new Error("svd-bigram.json " + r.status); return r.json(); })
    ]).then(function (a) {
      function build(text, D) { var words = text.split(/\s+/).filter(Boolean), idx = {}, N = D.N, rowsum = [], i, j; D.chars.forEach(function (c, k) { idx[c] = k; }); for (i = 0; i < N.length; i++) { var s = 0; for (j = 0; j < N.length; j++) s += N[i][j]; rowsum.push(s); } return { words: words, idx: idx, N: N, rowsum: rowsum, chars: D.chars }; }
      return { names: build(a[0], a[2].names), kannada: build(a[1], a[2].kannada) };
    });
    return cache.w;
  }
  function probsOf(T, w) { var seq = [0], k, out = []; for (k = 0; k < w.length; k++) { var ix = T.idx[w[k]]; if (ix === undefined) return null; seq.push(ix); } seq.push(0); for (k = 0; k + 1 < seq.length; k++) out.push(T.N[seq[k]][seq[k + 1]] / T.rowsum[seq[k]]); return out; }
  Fig.register("fp-prob", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, quiet = false, D = null, memo = {}, inW = root.querySelector("input.wd");
    var S = { corpus: "names", fmt: "fp16", word: "emma", view: "word" };
    var ctl = Fig.bind(root, function (n) { if (quiet) return; if (n === "corpus") { S.corpus = ctl.get("corpus"); if (D) { S.word = S.corpus === "names" ? "emma" : D.kannada.words[0]; } draw(); } else if (n === "fmt") { S.fmt = ctl.get("fmt"); draw(); } });
    inW.addEventListener("input", function () { var w = inW.value.trim().toLowerCase(); if (w && D && probsOf(D[S.corpus], w)) { S.word = w; S.view = "word"; draw(); } });
    function sync() { quiet = true; setSeg(root, "corpus", S.corpus, ctl); setSeg(root, "fmt", S.fmt, ctl); inW.value = S.word; quiet = false; }
    function go(t) { for (var k in t) S[k] = t[k]; if (D && t.corpus === "kannada" && !t.word) S.word = D.kannada.words[0]; sync(); draw(); }
    function share(corpus, F) { var key = corpus + F.key; if (memo[key] === undefined) { var T = D[corpus], z = 0, i, ps, a, k; for (i = 0; i < T.words.length; i++) { ps = probsOf(T, T.words[i]); if (!ps) continue; a = 1; for (k = 0; k < ps.length; k++) a = R(a * R(ps[k], F), F); if (a === 0) z++; } memo[key] = z / T.words.length; } return memo[key]; }
    function logs(corpus) { var key = "L" + corpus; if (!memo[key]) { var T = D[corpus], out = [], i; for (i = 0; i < T.words.length; i++) { var ps = probsOf(T, T.words[i]); if (!ps) continue; var s = 0; ps.forEach(function (p) { s += Math.log10(p); }); out.push(s); } memo[key] = out; } return memo[key]; }
    Fig.stepper(root, [
      "The probability of a whole name, as in the first posts, is the product of the probabilities of its letters, each given the one before it. For <i>emma</i> there are five factors (including the end of the name). Multiplied in float16 the product is \\(3.46 \\times 10^{-6}\\), where the exact value is \\(3.48 \\times 10^{-6}\\): it fits, because float16 reaches down to \\(6 \\times 10^{-8}\\), though down there each number keeps only a few significant bits.",
      "A longer or rarer name is another matter. The product of its letter probabilities falls below \\(10^{-8}\\) after a few more factors, and float16 cannot go lower: the running product rounds to <b>exactly 0</b> and stays there. The log of the probability, the sum of the logs of the letter probabilities, is an ordinary number. Try other names, or change the format.",
      "For all 32,033 names: the median probability of a name is \\(10^{-7.4}\\), already near the edge, and 46% of the names have a float16 product that underflows to exactly 0. In float32 or bfloat16, none do: their smallest numbers are \\(10^{-45}\\) and \\(10^{-41}\\). Nothing is wrong with the probabilities. The format cannot hold them.",
      "For the Kannada words the median is \\(10^{-8.7}\\), the smallest \\(10^{-31}\\), and 61% underflow to 0 in float16. A word of 10 characters with typical probabilities has no float16 probability at all. This is why every language model computes with <b>log probabilities</b>: the sum of 100 logs of size 3 is 300, a perfectly ordinary number, where the product, \\(10^{-300}\\), would be zero in float32, float16 and bfloat16."
    ], function (i) { if (i === 0) go({ corpus: "names", fmt: "fp16", word: "emma", view: "word" }); else if (i === 1) go({ corpus: "names", fmt: "fp16", word: "maximilian", view: "word" }); else if (i === 2) go({ corpus: "names", fmt: "fp16", view: "all" }); else go({ corpus: "kannada", fmt: "fp16", view: "all" }); }, { hold: 9500 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 560 : 400; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return; if (!D) { loadWords().then(function (d) { D = d; draw(); }).catch(function (e) { failed(root, e); }); return; }
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, F = FM[S.fmt], T = D[S.corpus], px = 20, pw = W - 40, py = 54, ph = H0 - 190;
      ctx.clearRect(0, 0, W, H0);
      if (S.view === "all") {
        var L = logs(S.corpus), lo = S.corpus === "names" ? -22 : -33, hi = -1, bins = 60, cnt = new Array(bins).fill(0), mx;
        L.forEach(function (v) { var k = Math.floor((v - lo) / (hi - lo) * bins); if (k >= 0 && k < bins) cnt[k]++; }); mx = Math.max.apply(null, cnt);
        title(ctx, C, "log10 of the probability of each of the " + big(T.words.length) + " " + (S.corpus === "names" ? "names" : "Kannada words"), 14, 22, "log10 probability, " + big(T.words.length) + " " + (S.corpus === "names" ? "names" : "words"));
        var bw = pw / bins; ctx.fillStyle = Fig.alpha(C.accent3, 0.75); cnt.forEach(function (v, k) { var hh = v / mx * ph; ctx.fillRect(px + k * bw + 0.5, py + ph - hh, Math.max(1, bw - 1), hh); });
        ctx.strokeStyle = C.line2; ctx.beginPath(); ctx.moveTo(px, py + ph); ctx.lineTo(px + pw, py + ph); ctx.stroke(); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "center"; for (i = Math.ceil(lo / 5) * 5; i <= hi; i += 5) ctx.fillText(String(i), px + (i - lo) / (hi - lo) * pw, py + ph + 14);
        ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText("log10 of the probability of the word", px + pw / 2, py + ph + 32);
        [["fp16", Math.log10(Math.pow(2, -25)), "below this a float16 product is 0"], ["fp16", Math.log10(6.103515625e-5), "float16 normal numbers start"]].forEach(function (q, k) { var xx = px + (q[1] - lo) / (hi - lo) * pw; vline(ctx, xx, py, py + ph, k ? Fig.alpha(C.accent, 0.5) : C.accent, k ? [3, 3] : null, 2.2); if (!wide && k) return; ctx.fillStyle = C.accent; ctx.font = "11px " + C.mono; ctx.textAlign = k ? "left" : "right"; ctx.fillText(k ? "float16 normal range →" : (wide ? "← float16 underflows (product = 0)" : "← product = 0"), xx + (k ? 5 : -5), py + 14 + k * 16); });
        var x32 = px + (Math.log10(Math.pow(2, -150)) - lo) / (hi - lo) * pw; if (x32 > px) { vline(ctx, x32, py, py + ph, C.accent2, null, 2.2); ctx.fillStyle = C.accent2; ctx.textAlign = "left"; ctx.fillText("float32 underflows: 1e−45", x32 + 5, py + 46); }
        var ty = py + ph + 52; ctx.textAlign = "left"; var hl = [["median " + (Math.round(L.slice().sort(function (a, b) { return a - b; })[Math.floor(L.length / 2)] * 100) / 100) + (wide ? "    smallest " : " · smallest ") + (Math.round(Math.min.apply(null, L) * 100) / 100) + (wide ? "    (log10 of the probability)" : ""), C.text2, "12px " + C.mono], [wide ? "product underflows to exactly 0 in " + F.name + ": " + (share(S.corpus, F) * 100).toFixed(1) + "% of the " + (S.corpus === "names" ? "names" : "words") : F.name + " product = 0 for " + (share(S.corpus, F) * 100).toFixed(1) + "% of " + (S.corpus === "names" ? "names" : "words"), share(S.corpus, F) > 0 ? C.danger : C.accent, "600 12.5px " + C.mono]];
        if (!wide) hl.push(["dashed line: float16 normal range starts", Fig.alpha(C.accent, 0.8), "11.5px " + C.mono]);
        lines(ctx, hl, 14, ty, 20);
        ro.textContent = (S.corpus === "names" ? "names" : "Kannada words") + " · " + F.name + " product underflows to 0 for " + (share(S.corpus, F) * 100).toFixed(1) + "% of the words";
        return;
      }
      var ps = probsOf(T, S.word) || probsOf(T, "emma") || [1], w = S.word, run = 1, lsum = 0, rs = [], ls = [], k, total = 1;
      for (k = 0; k < ps.length; k++) { run = R(run * R(ps[k], F), F); lsum += Math.log10(ps[k]); total *= ps[k]; rs.push(run); ls.push(lsum); }
      title(ctx, C, "the probability of \"" + w + "\": the running product in " + F.name + " against the running sum of logs", 14, 22, "\"" + w + "\": product vs sum of logs");
      var n = ps.length, cw = Math.min(70, (pw - 20) / n), gx = px + 10, labs = ["."].concat(w.split(""));
      var lx = Math.min(0, Math.floor(Math.min(ls[n - 1], -1) / 5) * 5), ymin = lx - 1, ymax = 0.5;
      function Y(v) { return py + ph - (v - ymin) / (ymax - ymin) * ph; }
      ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "right"; for (var tv = 0; tv >= ymin; tv -= 5) { ctx.beginPath(); ctx.moveTo(px + 30, Y(tv)); ctx.lineTo(px + pw, Y(tv)); ctx.stroke(); ctx.fillText("1e" + (tv < 0 ? "−" + (-tv) : tv), px + 26, Y(tv) + 4); }
      var u16 = Math.log10(Math.pow(2, -25)); if (S.fmt === "fp16" && u16 > ymin) { ctx.setLineDash([4, 4]); ctx.strokeStyle = C.danger; ctx.beginPath(); ctx.moveTo(px + 30, Y(u16)); ctx.lineTo(px + pw, Y(u16)); ctx.stroke(); ctx.setLineDash([]); var tl = wide ? "float16 rounds below this to 0" : "0 in float16 below", tw = ctx.measureText(tl).width; ctx.fillStyle = Fig.alpha(C.bg, 0.9); ctx.fillRect(px + 32, Y(u16) - 19, tw + 8, 16); ctx.fillStyle = C.danger; ctx.textAlign = "left"; ctx.fillText(tl, px + 36, Y(u16) - 6); }
      var bx = px + 40, step = (pw - 60) / Math.max(1, n); ctx.fillStyle = C.accent3; ctx.strokeStyle = C.accent3; ctx.lineWidth = 2.4; ctx.beginPath(); for (k = 0; k < n; k++) { var yy = Y(ls[k]); if (k) ctx.lineTo(bx + k * step + step / 2, yy); else ctx.moveTo(bx + step / 2, yy); } ctx.stroke(); for (k = 0; k < n; k++) { ctx.beginPath(); ctx.arc(bx + k * step + step / 2, Y(ls[k]), 4.5, 0, 7); ctx.fill(); }
      ctx.strokeStyle = C.accent2; ctx.fillStyle = C.accent2; ctx.beginPath(); var started = false; for (k = 0; k < n; k++) { var ly = rs[k] > 0 ? Math.log10(rs[k]) : ymin; if (!started) { ctx.moveTo(bx + step / 2, Y(ly)); started = true; } else ctx.lineTo(bx + k * step + step / 2, Y(ly)); } ctx.stroke(); for (k = 0; k < n; k++) { ctx.beginPath(); ctx.arc(bx + k * step + step / 2, Y(rs[k] > 0 ? Math.log10(rs[k]) : ymin), 3.5, 0, 7); ctx.fill(); }
      ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.textAlign = "center"; for (k = 0; k < n; k++) ctx.fillText(wide ? (labs[k] || "?") + "→" + (labs[k + 1] || ".") : (labs[k + 1] || "."), bx + k * step + step / 2, py + ph + 14);
      var ty = py + ph + 36; ctx.textAlign = "left";
      lines(ctx, [[wide ? "blue: running sum of log10 of the letter probabilities (ends at " + ls[n - 1].toFixed(2) + ")" : "blue: sum of log10 (ends at " + ls[n - 1].toFixed(2) + ")", C.accent3, "12px " + C.mono], [(wide ? "orange: running product in " + F.name : "orange: product in " + F.name) + " (" + (rs[n - 1] === 0 ? "0 after " + (rs.findIndex(function (v) { return v === 0; }) + 1) + " factors" : "ends at " + sci(rs[n - 1], 3)) + ")", C.accent2, "12px " + C.mono], [wide ? "true probability " + sci(total, 3) + "    letter probabilities: " + ps.slice(0, 9).map(function (p) { return p.toFixed(2); }).join(" ") + (ps.length > 9 ? " …" : "") : "true probability " + sci(total, 3), C.text2, "11.5px " + C.mono]], 14, ty, 19);
      ro.textContent = "\"" + w + "\" · true probability " + sci(total, 3) + " · product in " + F.name + " = " + (rs[n - 1] === 0 ? "0 (underflow)" : sci(rs[n - 1], 3)) + " · sum of log10 = " + ls[n - 1].toFixed(2);
    }
    sync(); draw();
    return { redraw: draw };
  });
})();
