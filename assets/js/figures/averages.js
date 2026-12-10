/* Figures for "Basics: Averages, Noise and Batches".
 * Figures 1 to 4 use the real data of the series: the 32,033 English names (Karpathy's makemore, MIT licence) and their
 * letter-pair counts (assets/data/svd-bigram.json). Figure 5 is a simulation of correlated numbers. All random numbers come
 * from a local generator (xorshift32 converted exactly to (0, 1)), not from Fig.rng. */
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
  function f4(x) { var r = Math.round(x * 10000) / 10000; return (Object.is(r, -0) ? 0 : r).toFixed(4); }
  function big(x) { return Math.round(x).toLocaleString("en-US"); }
  function moveState(S, tgt, ms, draw, prev) {
    if (prev) prev.cancel();
    var from = {}, keys = Object.keys(tgt); keys.forEach(function (k) { from[k] = S[k]; });
    if (!ms || !keys.length) { keys.forEach(function (k) { S[k] = tgt[k]; }); draw(); return null; }
    return Fig.tween(ms, function (t) { var e = Fig.ease(t); keys.forEach(function (k) { S[k] = t >= 1 ? tgt[k] : Fig.lerp(from[k], tgt[k], e); }); draw(); });
  }
  function lines(ctx, arr, x, y, step) { arr.forEach(function (l, i) { if (!l) return; ctx.fillStyle = l[1]; ctx.font = l[2]; ctx.fillText(l[0], x, y + i * step); }); }
  function vline(ctx, x, y0, y1, col, dash, lw) { ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw || 1.6; if (dash) ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); ctx.restore(); }
  function bars(ctx, x0, y0, w, h, counts, col, xmax, binsPerUnit) { var i, m = 0; for (i = 0; i < counts.length; i++) m = Math.max(m, counts[i]); var bw = w / counts.length; ctx.fillStyle = col; for (i = 0; i < counts.length; i++) { var hh = m ? counts[i] / (xmax || m) * h : 0; ctx.fillRect(x0 + i * bw + 0.5, y0 - hh, Math.max(1, bw - 1), hh); } }
  function mean(a) { var s = 0, i; for (i = 0; i < a.length; i++) s += a[i]; return s / a.length; }
  function sd(a) { var m = mean(a), s = 0, i; for (i = 0; i < a.length; i++) s += (a[i] - m) * (a[i] - m); return Math.sqrt(s / a.length); }

  /* the data of the series: names, and the table of letter-pair counts */
  function loadAll() {
    if (!cache.all) cache.all = Promise.all([
      fetch("/assets/data/names.txt").then(function (r) { if (!r.ok) throw new Error("names.txt " + r.status); return r.text(); }),
      fetch("/assets/data/svd-bigram.json").then(function (r) { if (!r.ok) throw new Error("svd-bigram.json " + r.status); return r.json(); })
    ]).then(function (a) {
      var words = a[0].split(/\s+/).filter(Boolean), D = a[1].names, chars = D.chars, N = D.N, idx = {}, rows = [], i, j, cols = new Array(27).fill(0), tot = 0;
      chars.forEach(function (c, k) { idx[c] = k; });
      for (i = 0; i < 27; i++) { var s = 0; for (j = 0; j < 27; j++) { s += N[i][j]; cols[j] += N[i][j]; tot += N[i][j]; } rows.push(s); }
      var lens = [], ntot = [], ncnt = [], nmean = [];
      words.forEach(function (w) { var seq = [0], k, sum = 0; for (k = 0; k < w.length; k++) seq.push(idx[w[k]]); seq.push(0); for (k = 0; k + 1 < seq.length; k++) sum += -Math.log2(N[seq[k]][seq[k + 1]] / rows[seq[k]]); lens.push(w.length); ntot.push(sum); ncnt.push(seq.length - 1); nmean.push(sum / (seq.length - 1)); });
      var f = cols.map(function (c) { return c / tot; }), cum = [], c0 = 0; f.forEach(function (v) { c0 += v; cum.push(c0); });
      return { words: words, chars: chars, idx: idx, lens: lens, ntot: ntot, ncnt: ncnt, nmean: nmean, f: f, cum: cum, tokenMean: ntot.reduce(function (p, q) { return p + q; }, 0) / ncnt.reduce(function (p, q) { return p + q; }, 0) };
    });
    return cache.all;
  }
  function getData(root, fn) { loadAll().then(fn).catch(function (e) { failed(root, e); }); }

  /* ================================================================== 1. the average of n numbers */
  Fig.register("av-mean", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, D = null, memo = {}, pts = null;
    var S = { lg: 0, seed: 1 };
    var ctl = Fig.bind(root, function (n) { if (quiet) return; if (n === "lg") { S.lg = ctl.get("lg"); draw(); } else if (n === "action:again") { S.seed += 1; memo = {}; pts = null; draw(); } });
    function sync() { quiet = true; setRange(root, ctl, "lg", Math.round(S.lg * 100) / 100); quiet = false; }
    function go(t, ms) { tw = moveState(S, t, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); }
    function nOf() { return Math.max(1, Math.round(Math.pow(10, S.lg))); }
    function means(n) { var key = n + ":" + S.seed; if (!memo[key]) { var r = rng(77 * n + S.seed * 10007), reps = 1500, out = new Float64Array(reps), i, j, s, L = D.lens, M = L.length; for (i = 0; i < reps; i++) { s = 0; for (j = 0; j < n; j++) s += L[Math.floor(r() * M)]; out[i] = s / n; } memo[key] = out; } return memo[key]; }
    function points() { if (!pts) { pts = []; for (var k = 0; k <= 10; k++) pts.push([Math.pow(2, k), sd(means(Math.pow(2, k)))]); } return pts; }
    Fig.stepper(root, [
      "The first number to average is one you can count: the length of a name. The 32,033 names in the table of the first posts have lengths from 2 to 15 letters, with mean 6.12 and standard deviation \\(\\sigma = 1.44\\). With \\(n = 1\\), the \"average\" is one name picked at random: the bars are the lengths themselves, and the red curve is the bell curve with the same mean and standard deviation.",
      "Now average \\(n = 4\\) names picked at random, and repeat that 1,500 times. The averages are centred on the same 6.12 and are more tightly packed: their standard deviation is 0.72, <b>half</b> of 1.44. Four times as many names gave half the spread.",
      "With \\(n = 16\\) the spread is 0.36, a quarter of the original. With \\(n = 64\\) it is 0.18, an eighth. Each factor of 4 in the number of names halves the spread, which is the rule \\(\\sigma / \\sqrt{n}\\) of the first post: \\(1.44/\\sqrt{64} = 0.18\\).",
      "By \\(n = 1{,}024\\) the standard deviation of the average is 0.045 and the bars are a spike, 32 times narrower than with one name. Notice the shape: the lengths of single names are lopsided (a long tail towards long names), but the averages are already symmetric and bell-shaped. That is the <b>central limit theorem</b>.",
      "The right-hand chart collects the spreads for \\(n = 1, 2, 4, \\ldots, 1{,}024\\) on logarithmic axes. They fall on a straight line of slope \\(-\\tfrac12\\), exactly \\(\\sigma/\\sqrt{n}\\) (dashed). Every tenfold increase in data buys a factor \\(\\sqrt{10} = 3.2\\) in precision, and no more."
    ], function (i) { if (i === 0) go({ lg: 0 }, 500); else if (i === 1) go({ lg: Math.log10(4) }, 600); else if (i === 2) go({ lg: Math.log10(64) }, 700); else if (i === 3) go({ lg: Math.log10(1024) }, 900); else go({ lg: Math.log10(256) }, 600); }, { hold: 8000 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 640 : 380; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return; if (!D) { getData(root, function (d) { D = d; draw(); }); return; }
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, n = nOf(), L = D.lens, mu = mean(L), sg = sd(L), m = means(n), sm = sd(m);
      ctx.clearRect(0, 0, W, H0);
      var pw = wide ? W * 0.56 : W - 24, px = 14, py = 56, ph = wide ? H0 - 168 : 220, lo = 2, hi = 11, bins = n === 1 ? 9 : 90, cnt = new Array(bins).fill(0), dens, x0 = px + 8, w = pw - 16;
      title(ctx, C, "the average of n names picked at random: n = " + big(n), 14, 22, "average of n random names, n = " + big(n));
      if (n === 1) { for (i = 0; i < L.length; i++) { var b = Math.floor((L[i] - lo)); if (b >= 0 && b < bins) cnt[b]++; } for (i = 0; i < bins; i++) cnt[i] /= L.length; }
      else { for (i = 0; i < m.length; i++) { var b2 = Math.floor((m[i] - lo) / (hi - lo) * bins); if (b2 >= 0 && b2 < bins) cnt[b2]++; } var bwid = (hi - lo) / bins; for (i = 0; i < bins; i++) cnt[i] /= (m.length * bwid); }
      var gmax = 0; for (i = 0; i < bins; i++) gmax = Math.max(gmax, cnt[i]); var cmax = n === 1 ? 1 / (sg * 2.5066) : Math.sqrt(n) / (sg * 2.5066); gmax = Math.max(gmax, cmax) * 1.12;
      var bw0 = w / bins; ctx.fillStyle = Fig.alpha(C.accent3, 0.75); for (i = 0; i < bins; i++) { var hh = cnt[i] / gmax * ph; ctx.fillRect(x0 + i * bw0 + 0.5, py + ph - hh, Math.max(1, bw0 - 1), hh); }
      ctx.strokeStyle = C.danger; ctx.lineWidth = 2.2; ctx.beginPath(); for (i = 0; i <= 160; i++) { var xv = lo + (hi - lo) * i / 160, sdv = sg / Math.sqrt(n), yv = Math.exp(-0.5 * Math.pow((xv - mu) / sdv, 2)) / (sdv * 2.5066), xx = x0 + (xv - lo) / (hi - lo) * w, yy = py + ph - yv / gmax * ph; if (i) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy); } ctx.stroke(); ctx.lineWidth = 1;
      ctx.strokeStyle = C.line2; ctx.beginPath(); ctx.moveTo(x0, py + ph); ctx.lineTo(x0 + w, py + ph); ctx.stroke(); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "center"; for (i = 2; i <= 11; i += 1) ctx.fillText(String(i), x0 + (i - lo) / (hi - lo) * w, py + ph + 14);
      ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText("average length of the names in the sample (letters)", x0 + w / 2, py + ph + 32);
      vline(ctx, x0 + (mu - lo) / (hi - lo) * w, py, py + ph, C.muted, [4, 4], 1.2);
      // right panel: sd against n
      var P = points(), qx = wide ? pw + 40 : 14, qy = wide ? 56 : py + ph + 70, qw = wide ? W - qx - 22 : W - 28, qh = wide ? H0 - 168 : 200;
      function XL(v) { return qx + 36 + (Math.log2(v) / 10) * (qw - 46); } function YL(v) { return qy + qh - (Math.log10(v) - Math.log10(0.03)) / (Math.log10(2) - Math.log10(0.03)) * qh; }
      ctx.fillStyle = C.text2; ctx.font = "600 12.5px " + C.head; ctx.textAlign = "left"; ctx.fillText("spread of the average against n", qx, qy - 14);
      ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "right"; [0.03, 0.1, 0.3, 1].forEach(function (v) { ctx.beginPath(); ctx.moveTo(qx + 36, YL(v)); ctx.lineTo(qx + qw - 10, YL(v)); ctx.stroke(); ctx.fillText(String(v), qx + 30, YL(v) + 4); });
      ctx.textAlign = "center"; [1, 4, 16, 64, 256, 1024].forEach(function (v) { ctx.fillText(String(v), XL(v), qy + qh + 14); }); ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText("n", qx + 36 + (qw - 46) / 2, qy + qh + 32);
      ctx.setLineDash([6, 4]); ctx.strokeStyle = C.muted; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(XL(1), YL(sg)); ctx.lineTo(XL(1024), YL(sg / 32)); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
      ctx.fillStyle = C.accent3; P.forEach(function (p) { ctx.beginPath(); ctx.arc(XL(p[0]), YL(p[1]), 4, 0, 7); ctx.fill(); });
      ctx.fillStyle = C.danger; ctx.beginPath(); ctx.arc(XL(n), YL(sm), 7, 0, 7); ctx.fill();
      ctx.textAlign = "left"; ctx.font = "12px " + C.mono; ctx.fillStyle = C.text; var ty = wide ? H0 - 48 : qy + qh + 52;
      ctx.fillText("mean of the averages " + f3(mean(m)) + "   spread (sd) " + f3(sm), 14, ty); ctx.fillStyle = C.muted; ctx.fillText("σ / √n = " + f3(sg) + " / " + nf(Math.sqrt(n)) + " = " + f3(sg / Math.sqrt(n)) + "    (σ = " + f3(sg) + ", all names: mean " + f3(mu) + ")", 14, ty + 19);
      ro.textContent = "n = " + n + " · mean of 1,500 averages " + f3(mean(m)) + " · spread " + f3(sm) + " · σ/√n = " + f3(sg / Math.sqrt(n));
    }
    draw();
    return { redraw: draw };
  });

  /* ================================================================== 2. noise in a batch gradient */
  Fig.register("av-noise", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, D = null, memo = {}, inL = root.querySelector("input.lt");
    var S = { lb: 0, pm: 0.1485, letter: "a", seed: 1, init: false };
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "lb") { S.lb = ctl.get("lb"); draw(); } else if (n === "pm") { S.pm = ctl.get("pm"); draw(); } else if (n === "action:opt") { if (D) { S.pm = D.f[D.idx[S.letter]]; sync(); draw(); } } else if (n === "action:again") { S.seed += 1; memo = {}; draw(); }
    });
    inL.addEventListener("input", function () { var c = inL.value.slice(-1).toLowerCase(); if (D && c && D.idx[c] !== undefined) { S.letter = c; S.pm = D.f[D.idx[c]]; memo = {}; sync(); draw(); } });
    function sync() { quiet = true; setRange(root, ctl, "lb", Math.round(S.lb * 100) / 100); setRange(root, ctl, "pm", Math.round(S.pm * 1000) / 1000); inL.value = S.letter; quiet = false; }
    function go(t, ms) { tw = moveState(S, t, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); }
    function fA() { return D.f[D.idx[S.letter]]; }
    function batches(B) { var key = S.letter + ":" + B + ":" + S.seed; if (!memo[key]) { var r = rng(991 * B + S.seed * 31 + 7), reps = 2000, out = new Float64Array(reps), pa = fA(), i, j, c; for (i = 0; i < reps; i++) { c = 0; for (j = 0; j < B; j++) if (r() < pa) c++; out[i] = c / B; } memo[key] = out; } return memo[key]; }
    Fig.stepper(root, [
      "The simplest model of the next letter ignores the previous one: a softmax over 27 scores, one per letter, with the loss of the earlier posts. By the last post, the gradient of one example's loss on the score of a letter is \\(p - y\\): the model's probability minus 1 if that letter came next, 0 if not. Take the letter <i>a</i>, which really is the next letter 14.85% of the time. A model whose probability for <i>a</i> is exactly 0.1485 is at the optimum, and <b>the true gradient is 0</b>. With a batch of one example, the gradient is either \\(0.1485 - 1 = -0.85\\) or \\(0.1485\\): all noise. (Bars: 2,000 batches.)",
      "A batch of 64 examples averages 64 of those. The average of the gradients is the gradient of the average, so the batch gradient is \\(p - (\\text{share of } a \\text{ in the batch})\\). It is centred on the true value, 0, and its spread is \\(\\sqrt{f(1-f)/B} = 0.045\\), where \\(\\sqrt{f(1-f)} = 0.356\\) is the spread of a single example. Same rule as for the names: \\(\\sigma/\\sqrt{B}\\).",
      "Now move the model away from the optimum: it gives <i>a</i> a probability of 0.05, but the data say 0.1485. The true gradient is \\(0.05 - 0.1485 = -0.0985\\): negative, meaning \"raise the score of <i>a</i>\". With a batch of one example, the batch gradient is \\(-0.95\\) (an <i>a</i> came) or \\(+0.05\\) (not): it has the <b>wrong sign in 85% of batches</b>.",
      "With a batch of 8 the wrong-sign share falls to about 28%. The signal is the same \\(-0.0985\\), and the noise has shrunk to 0.12, still larger than the signal.",
      "With a batch of 64 the noise is 0.045, about half the signal, and the wrong-sign share is 1%. The batch is large enough for this letter that nearly every batch points the right way.",
      "At 512 the spread is 0.016 against a signal of 0.0985, six times smaller, and no batch in 2,000 has the wrong sign. More examples would still shrink the noise, but there is little left to gain for this letter. How large a batch is worth using depends on the size of the signal against the noise, which the last figures turn into a number."
    ], function (i) { var f0 = D ? fA() : 0.1485;
      if (i === 0) go({ lb: 0, pm: f0 }, 500); else if (i === 1) go({ lb: Math.log10(64), pm: f0 }, 700); else if (i === 2) go({ lb: 0, pm: 0.05 }, 700); else if (i === 3) go({ lb: Math.log10(8), pm: 0.05 }, 700); else if (i === 4) go({ lb: Math.log10(64), pm: 0.05 }, 700); else go({ lb: Math.log10(512), pm: 0.05 }, 700); }, { hold: 9000 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 520 : 400; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return; if (!D) { getData(root, function (d) { D = d; if (!S.init) { S.init = true; S.pm = d.f[d.idx.a]; sync(); } draw(); }); return; }
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, B = Math.max(1, Math.round(Math.pow(10, S.lb))), f = fA(), pm = S.pm, sg1 = Math.sqrt(f * (1 - f)), b = batches(B), g = new Float64Array(b.length), signal = pm - f;
      for (i = 0; i < b.length; i++) g[i] = pm - b[i];
      var Rr = Math.max(0.03, 3.4 * sg1 / Math.sqrt(B) + Math.abs(signal) * 1.15), bins = 60, cnt = new Array(bins).fill(0), px = 20, pw = W - 40, py = 54, ph = H0 - (wide ? 150 : 190), wrong = 0;
      ctx.clearRect(0, 0, W, H0); title(ctx, C, "the gradient on the score of \"" + S.letter + "\" in 2,000 batches of " + (B === 1 ? "1 example" : big(B) + " examples"), 14, 22, "gradient of \"" + S.letter + "\", batches of " + big(B));
      for (i = 0; i < g.length; i++) { var k = Math.floor((g[i] + Rr) / (2 * Rr) * bins); if (k >= 0 && k < bins) cnt[k]++; if (signal !== 0 && g[i] * signal < 0) wrong++; }
      var cm = Math.max.apply(null, cnt), bw = pw / bins;
      if (signal < 0) { ctx.fillStyle = Fig.alpha(C.danger, 0.09); ctx.fillRect(px + pw / 2, py, pw / 2, ph); } else if (signal > 0) { ctx.fillStyle = Fig.alpha(C.danger, 0.09); ctx.fillRect(px, py, pw / 2, ph); }
      for (i = 0; i < bins; i++) { var hh = cnt[i] / cm * ph; ctx.fillStyle = Fig.alpha(C.accent3, 0.8); ctx.fillRect(px + i * bw + 0.5, py + ph - hh, Math.max(1, bw - 1), hh); }
      ctx.strokeStyle = C.line2; ctx.beginPath(); ctx.moveTo(px, py + ph); ctx.lineTo(px + pw, py + ph); ctx.stroke(); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "center";
      [-1, -0.5, 0, 0.5, 1].forEach(function (q) { var v = q * Rr, xx = px + (v + Rr) / (2 * Rr) * pw; ctx.fillText(f2(v), xx, py + ph + 14); });
      vline(ctx, px + pw / 2, py, py + ph, C.muted, [4, 4], 1.4); var xs = px + (signal + Rr) / (2 * Rr) * pw; vline(ctx, xs, py, py + ph, C.accent, null, 3);
      ctx.fillStyle = C.accent; ctx.font = "600 11.5px " + C.mono; ctx.textAlign = "left"; ctx.fillText("green line: the true gradient, " + f3(signal), px + 6, py + 14);
      ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.textAlign = "center"; ctx.fillText(wide ? "gradient of the batch (0 is the dashed line; the shaded side is the wrong sign)" : "batch gradient (shaded: wrong sign)", px + pw / 2, py + ph + 32);
      var sdm = sd(g), ty = py + ph + 56; ctx.textAlign = "left"; ctx.font = "12px " + C.mono;
      var wr = signal === 0 ? "n/a (true gradient 0)" : Math.round(wrong / g.length * 1000) / 10 + "%"; lines(ctx, [[wide ? "model p = " + f3(pm) + "   true share of \"" + S.letter + "\" f = " + f4(f) + "   true gradient p − f = " + f4(signal) : "p = " + f3(pm) + "  f = " + f4(f) + "  p − f = " + f4(signal), C.text, "600 12px " + C.mono], [wide ? "spread of the batch gradient " + f4(sdm) + "   predicted √(f(1−f)/B) = " + f4(sg1 / Math.sqrt(B)) : "spread " + f4(sdm) + "  predicted " + f4(sg1 / Math.sqrt(B)), C.text2, "12px " + C.mono], [wide ? "batches with the wrong sign: " + wr + (signal !== 0 ? "     signal ÷ spread = " + nf(Math.abs(signal) / sdm) : "") : "wrong sign: " + wr + (signal !== 0 ? "  signal/spread " + nf(Math.abs(signal) / sdm) : ""), signal === 0 ? C.muted : C.danger, "12px " + C.mono]], 14, ty, 19);
      ro.textContent = "letter " + S.letter + " · f = " + f4(f) + " · model p = " + f3(pm) + " · B = " + B + " · true gradient " + f4(signal) + " · spread " + f4(sdm) + " · predicted " + f4(sg1 / Math.sqrt(B)) + (signal !== 0 ? " · wrong sign " + Math.round(wrong / g.length * 1000) / 10 + "%" : "");
    }
    draw();
    return { redraw: draw };
  });

  /* ================================================================== 3. averages of averages */
  Fig.register("av-trap", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, D = null, memo = {};
    var S = { view: "loss", lb: 1.2 };
    var ctl = Fig.bind(root, function (n) { if (quiet) return; if (n === "lb") { S.lb = ctl.get("lb"); S.view = "batch"; setSeg(root, "view", "batch", ctl); draw(); } else if (n === "view") { S.view = ctl.get("view"); draw(); } });
    function sync() { quiet = true; setRange(root, ctl, "lb", Math.round(S.lb * 100) / 100); setSeg(root, "view", S.view, ctl); quiet = false; }
    function go(t, ms) { S.view = t.view; tw = moveState(S, t.lb === undefined ? {} : { lb: t.lb }, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); sync(); }
    function est(B) { var key = String(B); if (!memo[key]) { var r = rng(313 * B + 5), reps = 2000, a = new Float64Array(reps), b = new Float64Array(reps), i, j, M = D.words.length, st, sc, sm; for (i = 0; i < reps; i++) { st = 0; sc = 0; sm = 0; for (j = 0; j < B; j++) { var k = Math.floor(r() * M); st += D.ntot[k]; sc += D.ncnt[k]; sm += D.nmean[k]; } a[i] = st / sc; b[i] = sm / B; } memo[key] = [a, b]; } return memo[key]; }
    Fig.stepper(root, [
      "Every name has a loss under the bigram model: its bits per letter, averaged over the 7.12 letter transitions it has (including the end of the name). Here is the histogram of those 32,033 numbers. Their average is 3.549 bits. But the loss per letter of the whole data set, the \\(3.54\\) of the earlier posts, is the total number of bits divided by the total number of letters: 3.540. The two differ, because the first gives a 2-letter name and a 15-letter name the same weight, and the second gives each name a weight in proportion to its letters.",
      "Draw a batch of 16 names, and estimate the loss in the two ways: <b>token-weighted</b>, total bits over total letters in the batch, and <b>name-weighted</b>, the average of the per-name averages. Repeat 2,000 times. The token-weighted estimates are centred on 3.540. The name-weighted ones are centred on 3.549, the other number.",
      "At a batch of 256 names both spreads are about 0.03, and the gap between the two centres, 0.009, no longer hides behind the noise. This is a <b>bias</b>: it does not shrink as the batch grows, because it is a different quantity being estimated, not a noisy estimate of the same one. Here the gap is small (0.25%) because names are all of similar length. With documents whose lengths differ a hundredfold it is large.",
      "Perplexity is the exponential of the loss, and averaging it the same way goes wrong faster. The histogram shows the perplexity of each name, \\(2^{\\text{bits per letter}}\\): median 11.18, and \\(2^{3.540} = 11.64\\) for the whole data set. The <em>average of the per-name perplexities</em> is 12.46, about 7% higher than the perplexity of the data set, because the exponential is convex, so the long right tail of hard names pulls the average up (Jensen's inequality)."
    ], function (i) { if (i === 0) go({ view: "loss" }, 0); else if (i === 1) go({ view: "batch", lb: Math.log10(16) }, 700); else if (i === 2) go({ view: "batch", lb: Math.log10(256) }, 700); else go({ view: "ppl" }, 0); }, { hold: 9500 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 500 : 400; }, function () { draw(); });
    function hist(arr, lo, hi, bins) { var c = new Array(bins).fill(0), i; for (i = 0; i < arr.length; i++) { var k = Math.floor((arr[i] - lo) / (hi - lo) * bins); if (k >= 0 && k < bins) c[k]++; } return c; }
    function draw() {
      if (!cv || cv.w < 50) return; if (!D) { getData(root, function (d) { D = d; draw(); }); return; }
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, px = 20, pw = W - 40, py = 56, ph = H0 - (wide ? 150 : 170), tokm = D.tokenMean, mom = mean(D.nmean);
      ctx.clearRect(0, 0, W, H0);
      function axis(lo, hi, ticks, label) { ctx.strokeStyle = C.line2; ctx.beginPath(); ctx.moveTo(px, py + ph); ctx.lineTo(px + pw, py + ph); ctx.stroke(); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "center"; ticks.forEach(function (t) { ctx.fillText(String(t), px + (t - lo) / (hi - lo) * pw, py + ph + 14); }); ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText(label, px + pw / 2, py + ph + 32); }
      function draw1(c, lo, hi, col) { var m = Math.max.apply(null, c), bw = pw / c.length; ctx.fillStyle = col; c.forEach(function (v, k) { var hh = v / m * ph; ctx.fillRect(px + k * bw + 0.5, py + ph - hh, Math.max(1, bw - 1), hh); }); }
      var ty = py + ph + 52;
      if (S.view === "loss") {
        var lo = 1, hi = 6.5; title(ctx, C, "the loss of each of the 32,033 names, in bits per letter", 14, 22, "loss of each of the 32,033 names"); draw1(hist(D.nmean, lo, hi, 55), lo, hi, Fig.alpha(C.accent3, 0.75)); axis(lo, hi, [1, 2, 3, 4, 5, 6], "bits per letter of one name");
        var x1 = px + (tokm - lo) / (hi - lo) * pw, x2 = px + (mom - lo) / (hi - lo) * pw; vline(ctx, x1, py, py + ph, C.accent, null, 2.4); vline(ctx, x2, py, py + ph, C.accent2, [5, 3], 2.4);
        ctx.textAlign = "left"; lines(ctx, wide ? [["total bits ÷ total letters (token-weighted) = " + f4(tokm), C.accent, "600 12px " + C.mono], ["average of the per-name averages = " + f4(mom) + "   (sd of the 32,033 values " + f3(sd(D.nmean)) + ")", C.accent2, "600 12px " + C.mono]] : [["token-weighted (bits ÷ letters) " + f4(tokm), C.accent, "600 12px " + C.mono], ["mean of per-name means " + f4(mom), C.accent2, "600 12px " + C.mono], ["sd of the 32,033 values " + f3(sd(D.nmean)), C.text2, "11.5px " + C.mono]], 14, ty, 19);
        ro.textContent = "token-weighted loss " + f4(tokm) + " bits per letter · mean of per-name averages " + f4(mom) + " · difference " + f4(mom - tokm);
      } else if (S.view === "batch") {
        var B = Math.max(1, Math.round(Math.pow(10, S.lb))), e = est(B), a = e[0], bb = e[1], lo2 = tokm - 0.35, hi2 = tokm + 0.35; if (B === 1) { lo2 = 1; hi2 = 6.5; }
        title(ctx, C, "the loss estimated from 2,000 random batches of " + B + " names", 14, 22, "loss from 2,000 batches of " + B + " names"); var ca = hist(a, lo2, hi2, 60), cb = hist(bb, lo2, hi2, 60), mm = Math.max(Math.max.apply(null, ca), Math.max.apply(null, cb)), bw = pw / 60;
        for (i = 0; i < 60; i++) { ctx.fillStyle = Fig.alpha(C.accent, 0.55); ctx.fillRect(px + i * bw + 0.5, py + ph - ca[i] / mm * ph, Math.max(1, bw - 1), ca[i] / mm * ph); ctx.fillStyle = Fig.alpha(C.accent2, 0.5); ctx.fillRect(px + i * bw + 0.5, py + ph - cb[i] / mm * ph, Math.max(1, bw - 1), cb[i] / mm * ph); }
        axis(lo2, hi2, [nf(Math.round(lo2 * 10) / 10), nf(Math.round(tokm * 10) / 10), nf(Math.round(hi2 * 10) / 10)].filter(function (v, k, arr) { return arr.indexOf(v) === k; }), "estimated bits per letter");
        vline(ctx, px + (tokm - lo2) / (hi2 - lo2) * pw, py, py + ph, C.accent, null, 2.4); vline(ctx, px + (mom - lo2) / (hi2 - lo2) * pw, py, py + ph, C.accent2, [5, 3], 2.4);
        ctx.textAlign = "left"; lines(ctx, [[wide ? "token-weighted:  mean " + f4(mean(a)) + "  spread " + f4(sd(a)) + "   (target " + f4(tokm) + ")" : "token-weighted " + f4(mean(a)) + " ± " + f4(sd(a)), C.accent, "600 12px " + C.mono], [wide ? "name-weighted:   mean " + f4(mean(bb)) + "  spread " + f4(sd(bb)) + "   (target of this one " + f4(mom) + ")" : "name-weighted  " + f4(mean(bb)) + " ± " + f4(sd(bb)), C.accent2, "600 12px " + C.mono], [wide ? "distance of each mean from the true " + f4(tokm) + ": " + f4(mean(a) - tokm) + " and " + f4(mean(bb) - tokm) : "true " + f4(tokm) + ", off by " + f4(mean(a) - tokm) + ", " + f4(mean(bb) - tokm), C.muted, "11.5px " + C.mono]], 14, ty, 19);
        ro.textContent = "batches of " + B + " names · token-weighted mean " + f4(mean(a)) + ", spread " + f4(sd(a)) + " · name-weighted mean " + f4(mean(bb)) + ", spread " + f4(sd(bb)) + " · true loss per letter " + f4(tokm);
      } else {
        var pp = D.nmean.map(function (v) { return Math.pow(2, v); }), lo3 = 2, hi3 = 40, sorted = pp.slice().sort(function (p, q) { return p - q; }), med = sorted[Math.floor(sorted.length / 2)], pmean = mean(pp), pall = Math.pow(2, tokm);
        title(ctx, C, "the perplexity of each name, 2 ^ (bits per letter)", 14, 22, "the perplexity of each name"); draw1(hist(pp, lo3, hi3, 76), lo3, hi3, Fig.alpha(C.accent3, 0.75)); axis(lo3, hi3, [2, 5, 10, 15, 20, 30, 40], "perplexity of one name");
        [[med, C.muted, null], [pall, C.accent, null], [pmean, C.accent2, [5, 3]]].forEach(function (q) { vline(ctx, px + (q[0] - lo3) / (hi3 - lo3) * pw, py, py + ph, q[1], q[2], 2.4); });
        ctx.textAlign = "left"; lines(ctx, [["median of the names " + f3(med), C.muted, "12px " + C.mono], ["2 ^ (loss per letter of the data set) = " + f3(pall), C.accent, "600 12px " + C.mono], ["average of the per-name perplexities = " + f3(pmean) + "  (" + f2((pmean / pall - 1) * 100) + "% higher)", C.accent2, "600 12px " + C.mono]], 14, ty, 19);
        ro.textContent = "median per-name perplexity " + f3(med) + " · perplexity of the data set " + f3(pall) + " · average of per-name perplexities " + f3(pmean);
      }
    }
    draw();
    return { redraw: draw };
  });

  /* ================================================================== 4. the noise scale */
  Fig.register("av-scale", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, D = null, curve = null;
    var S = { t: 0, lbb: 1.8 };
    var ctl = Fig.bind(root, function (n) { if (quiet) return; if (n === "t") { S.t = ctl.get("t"); draw(); } else if (n === "lbb") { S.lbb = ctl.get("lbb"); draw(); } });
    function sync() { quiet = true; setRange(root, ctl, "t", Math.round(S.t * 1000) / 1000); setRange(root, ctl, "lbb", Math.round(S.lbb * 100) / 100); quiet = false; }
    function go(t, ms) { tw = moveState(S, t, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); }
    function at(t) { var f = D.f, p = f.map(function (v) { return Math.pow(v, t); }), z = p.reduce(function (a, b) { return a + b; }, 0), g2 = 0, ce = 0, i, tr = 1; p = p.map(function (v) { return v / z; }); for (i = 0; i < 27; i++) { g2 += (p[i] - f[i]) * (p[i] - f[i]); if (f[i] > 0) ce += -f[i] * Math.log2(p[i]); tr -= f[i] * f[i]; } return { ce: ce, g2: g2, tr: tr, b: g2 > 0 ? tr / g2 : Infinity }; }
    Fig.stepper(root, [
      "The size of a useful batch has a number attached to it. Take the same toy as before, a softmax over the 27 next letters, and a model whose probabilities are the real frequencies \\(f\\) raised to a power \\(t\\) and renormalised. At \\(t = 0\\) the model is uniform, with a loss of 4.755 bits; at \\(t = 1\\) it is exactly right, with 4.072 bits, the entropy of the letters.",
      "Per example, the gradient on the scores is \\(p - y\\). Its average over the data is the true gradient \\(G = p - f\\), with squared length \\(\\lVert G \\rVert^2\\) (the signal). Its spread from one example to the next is the same for every \\(p\\): the total variance of the 27 entries is \\(\\mathrm{tr}(\\Sigma) = 1 - \\sum_i f_i^2 = 0.922\\) (the noise). The <b>simple noise scale</b> is their ratio, \\(\\mathcal{B}_{\\text{simple}} = \\mathrm{tr}(\\Sigma)/\\lVert G \\rVert^2\\). For the uniform model it is 22.4.",
      "Half way along (\\(t = 0.5\\)) the loss is 4.22 bits and the noise scale is 87. The gradient has shrunk by a factor of 4, and the noise has not, so more examples are needed to see it.",
      "At \\(t = 0.9\\) the loss is 4.078, within 0.005 bits of the best possible, and the noise scale is 2,200. The right-hand chart shows what that means. Below \\(\\mathcal{B}\\) the blue curve (progress per example) stays near 100% while the orange one (progress per step) climbs: doubling the batch nearly doubles the progress of a step at almost no cost in progress per example. Above \\(\\mathcal{B}\\) the orange curve has flattened near 100% and the blue one falls: more examples for little more progress per step. At \\(\\mathcal{B}\\) itself both are at 50%.",
      "At \\(t = 0.99\\) the noise scale is 221,667. As the model approaches the optimum, the signal \\(\\lVert G \\rVert^2\\) falls towards 0, while the noise stays at 0.922, so the ratio grows without limit. This is the pattern reported for real training runs: the noise scale rises as the loss falls, and so does the batch size that is worth using."
    ], function (i) { if (i === 0) go({ t: 0, lbb: 1.8 }, 600); else if (i === 1) go({ t: 0, lbb: Math.log10(22.4) }, 600); else if (i === 2) go({ t: 0.5, lbb: Math.log10(87) }, 800); else if (i === 3) go({ t: 0.9, lbb: Math.log10(2200) }, 900); else go({ t: 0.99, lbb: Math.log10(221667) }, 900); }, { hold: 9000 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 672 : 400; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return; if (!D) { getData(root, function (d) { D = d; curve = []; for (var k = 0; k <= 200; k++) curve.push(at(Math.min(0.9995, k / 200 * 0.9995))); draw(); }); return; }
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, cur = at(S.t), Bs = cur.b, B = Math.pow(10, S.lbb);
      ctx.clearRect(0, 0, W, H0); title(ctx, C, "a toy: softmax over the 27 next letters, real letter frequencies", 14, 22, "a toy softmax over 27 letters");
      var pw = wide ? W * 0.47 : W - 36, px = 18, py = 58, ph = wide ? H0 - 172 : 200;
      function X1(ce) { return px + 34 + (4.76 - ce) / (4.76 - 4.07) * (pw - 44); } function Y1(b) { return py + ph - (Math.log10(b) - 1) / 6 * ph; }
      ctx.fillStyle = C.text2; ctx.font = "600 12.5px " + C.head; ctx.textAlign = "left"; ctx.fillText("noise scale as the loss falls", px, py - 14);
      ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "right"; [1, 2, 3, 4, 5, 6].forEach(function (v) { ctx.beginPath(); ctx.moveTo(px + 34, Y1(Math.pow(10, v))); ctx.lineTo(px + pw - 10, Y1(Math.pow(10, v))); ctx.stroke(); ctx.fillText("1e" + v, px + 30, Y1(Math.pow(10, v)) + 4); });
      ctx.textAlign = "center"; [4.7, 4.5, 4.3, 4.1].forEach(function (v) { ctx.fillText(String(v), X1(v), py + ph + 14); }); ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText("loss of the model (bits per letter), falling to the right", px + 34 + (pw - 44) / 2, py + ph + 32);
      ctx.strokeStyle = C.accent3; ctx.lineWidth = 2.6; ctx.beginPath(); curve.forEach(function (c, k) { var xx = X1(c.ce), yy = Y1(Math.min(1e6, Math.max(10, c.b))); if (k) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy); }); ctx.stroke(); ctx.lineWidth = 1;
      ctx.fillStyle = C.danger; ctx.beginPath(); ctx.arc(X1(cur.ce), Y1(Math.min(1e6, Math.max(10, Bs))), 7, 0, 7); ctx.fill();
      var qx = wide ? px + pw + 26 : px, qy = wide ? py : py + ph + 86, qw = wide ? W - qx - 22 : pw, qh = wide ? ph : 200;
      function X2(lb) { return qx + 34 + lb / 6 * (qw - 44); } function Y2(e) { return qy + qh - e * qh; }
      ctx.fillStyle = C.text2; ctx.font = "600 12.5px " + C.head; ctx.textAlign = "left"; ctx.fillText("progress against the batch size B (for this model)", qx, qy - 14);
      ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "right"; [0, 0.5, 1].forEach(function (v) { ctx.beginPath(); ctx.moveTo(qx + 34, Y2(v)); ctx.lineTo(qx + qw - 10, Y2(v)); ctx.stroke(); ctx.fillText(Math.round(v * 100) + "%", qx + 30, Y2(v) + 4); });
      ctx.textAlign = "center"; [0, 2, 4, 6].forEach(function (v) { ctx.fillText(v === 0 ? "1" : "1e" + v, X2(v), qy + qh + 14); }); ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText("batch size B (examples)", qx + 34 + (qw - 44) / 2, qy + qh + 32);
      [[function (b) { return 1 / (1 + Bs / b); }, C.accent2], [function (b) { return 1 / (1 + b / Bs); }, C.accent3]].forEach(function (g) { ctx.strokeStyle = g[1]; ctx.lineWidth = 2.6; ctx.beginPath(); for (i = 0; i <= 100; i++) { var lb = i * 6 / 100, yy = Y2(g[0](Math.pow(10, lb))); if (i) ctx.lineTo(X2(lb), yy); else ctx.moveTo(X2(lb), yy); } ctx.stroke(); ctx.lineWidth = 1; });
      var lbs = Math.log10(Math.min(1e6, Bs)); vline(ctx, X2(lbs), qy, qy + qh, C.muted, [4, 4], 1.3); vline(ctx, X2(S.lbb), qy, qy + qh, C.danger, null, 2);
      ctx.font = "11px " + C.mono; ctx.textAlign = "left"; ctx.fillStyle = C.accent2; ctx.textAlign = "left"; ctx.fillText(wide ? "progress per step" : "per step", qx + 40, qy + qh - 8); ctx.fillStyle = C.accent3; ctx.textAlign = "right"; ctx.fillText(wide ? "progress per example" : "per example", qx + qw - 14, qy + qh - 8); ctx.textAlign = "left";
      var e1 = 1 / (1 + Bs / B), e2 = 1 / (1 + B / Bs), ty = wide ? H0 - 60 : qy + qh + 58; ctx.textAlign = "left";
      lines(ctx, [[wide ? "t = " + f3(S.t) + "   loss " + f3(cur.ce) + " bits   |G|² = " + sci(cur.g2) + "   tr(Σ) = " + f3(cur.tr) : "t = " + f3(S.t) + "  loss " + f3(cur.ce) + "  |G|² " + sci(cur.g2), C.text, "600 12px " + C.mono], [wide ? "noise scale B_simple = tr(Σ) / |G|² = " + big(Bs) + "    batch B = " + big(B) : "noise scale " + big(Bs) + "   batch B = " + big(B), C.text2, "12px " + C.mono], [wide ? "at this B: " + Math.round(e1 * 100) + "% of the best progress per step, " + Math.round(e2 * 100) + "% of the best progress per example" : "per step " + Math.round(e1 * 100) + "%, per example " + Math.round(e2 * 100) + "% of the best", C.danger, "12px " + C.mono]], 14, ty, 19);
      ro.textContent = "t = " + f3(S.t) + " · loss " + f3(cur.ce) + " bits per letter · |G|² = " + sci(cur.g2) + " · tr(Σ) = " + f3(cur.tr) + " · noise scale " + big(Bs) + " · B = " + big(B) + " · progress per step " + Math.round(e1 * 100) + "%, per example " + Math.round(e2 * 100) + "%";
    }
    function sci(v) { if (v === 0) return "0"; var e = Math.floor(Math.log10(Math.abs(v))), m = v / Math.pow(10, e); return m.toFixed(2) + "e" + e; }
    draw();
    return { redraw: draw };
  });

  /* ================================================================== 5. correlated numbers */
  Fig.register("av-corr", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, memo = {};
    var S = { rho: 0, ln: 1 };
    var ctl = Fig.bind(root, function (n) { if (quiet) return; if (n === "rho") { S.rho = ctl.get("rho"); draw(); } else if (n === "ln") { S.ln = ctl.get("ln"); draw(); } });
    function sync() { quiet = true; setRange(root, ctl, "rho", Math.round(S.rho * 1000) / 1000); setRange(root, ctl, "ln", Math.round(S.ln * 100) / 100); quiet = false; }
    function go(t, ms) { tw = moveState(S, t, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); }
    function mc(rho) { var key = (Math.round(rho * 1000)) + ""; if (!memo[key]) { var r = rng(4001 + Math.round(rho * 1000)), reps = 400, out = [], k, n, i, j; for (k = 0; k <= 10; k++) { n = Math.pow(2, k); var m = new Float64Array(reps); for (i = 0; i < reps; i++) { var c = r.normal() * Math.sqrt(rho), s = 0; for (j = 0; j < n; j++) s += c + Math.sqrt(1 - rho) * r.normal(); m[i] = s / n; } out.push([n, sd(m)]); } memo[key] = out; } return memo[key]; }
    Fig.stepper(root, [
      "The \\(\\sigma/\\sqrt{n}\\) rule assumes the \\(n\\) numbers are <b>independent</b>. Here is what happens when they are not. Each simulated number is a bell-curve draw with mean 0 and variance 1. At correlation \\(\\rho = 0\\) they are independent: the spread of the average (dots, simulated) falls on the dashed line of slope \\(-\\tfrac12\\).",
      "Now let every number share a common part, so that any two have correlation \\(\\rho = 0.01\\): a 1% overlap, say from drawing numbers out of the same source. For small \\(n\\) nothing changes. Past \\(n \\approx 100\\) the dots leave the dashed line and flatten out at \\(\\sqrt{\\rho} = 0.1\\): averaging a thousand times more numbers no longer helps.",
      "With \\(\\rho = 0.1\\) the floor is \\(\\sqrt{0.1} = 0.32\\), reached by \\(n \\approx 10\\). The variance of the average is \\(\\rho + (1 - \\rho)/n\\): the first term does not depend on \\(n\\). Equivalently, the <b>effective sample size</b> is \\(n_{\\text{eff}} = n/(1 + (n - 1)\\rho)\\), which can never exceed \\(1/\\rho = 10\\) however large \\(n\\) is.",
      "With \\(\\rho = 0.5\\) and \\(n = 10\\) numbers: the spread of their average is 0.74 where independent numbers would give 0.32, and \\(n_{\\text{eff}} = 10/(1 + 9 \\times 0.5) = 1.8\\). Ten numbers carry the information of fewer than two."
    ], function (i) { if (i === 0) go({ rho: 0, ln: 1 }, 500); else if (i === 1) go({ rho: 0.01, ln: 2.5 }, 700); else if (i === 2) go({ rho: 0.1, ln: 2 }, 700); else go({ rho: 0.5, ln: 1 }, 700); }, { hold: 9000 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 480 : 380; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, rho = Math.max(0, S.rho), n = Math.max(1, Math.round(Math.pow(10, S.ln))), P = mc(rho);
      ctx.clearRect(0, 0, W, H0); title(ctx, C, "the spread of the average of n numbers, correlation ρ between any two", 14, 22, "spread of the average, correlation ρ");
      var px = 20, pw = W - 40, py = 54, ph = H0 - 130;
      function X(v) { return px + 38 + Math.log10(v) / 3.1 * (pw - 52); } function Y(v) { return py + ph - (Math.log10(v) - Math.log10(0.02)) / (Math.log10(1.2) - Math.log10(0.02)) * ph; }
      ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "right"; [0.03, 0.1, 0.3, 1].forEach(function (v) { ctx.beginPath(); ctx.moveTo(px + 38, Y(v)); ctx.lineTo(px + pw - 8, Y(v)); ctx.stroke(); ctx.fillText(String(v), px + 32, Y(v) + 4); });
      ctx.textAlign = "center"; [1, 10, 100, 1000].forEach(function (v) { ctx.fillText(String(v), X(v), py + ph + 14); }); ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText("number of numbers averaged, n", px + 38 + (pw - 52) / 2, py + ph + 32);
      ctx.setLineDash([6, 4]); ctx.strokeStyle = C.muted; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(X(1), Y(1)); ctx.lineTo(X(1024), Y(1 / 32)); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = C.accent2; ctx.lineWidth = 2.6; ctx.beginPath(); for (i = 0; i <= 100; i++) { var nn = Math.pow(10, i * 3.01 / 100), yy = Y(Math.sqrt(rho + (1 - rho) / nn)); if (i) ctx.lineTo(X(nn), yy); else ctx.moveTo(X(nn), yy); } ctx.stroke(); ctx.lineWidth = 1;
      if (rho > 0) { ctx.strokeStyle = Fig.alpha(C.danger, 0.7); ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(px + 38, Y(Math.sqrt(rho))); ctx.lineTo(px + pw - 8, Y(Math.sqrt(rho))); ctx.stroke(); ctx.setLineDash([]); ctx.font = "11px " + C.mono; var fl = "floor √ρ = " + f3(Math.sqrt(rho)), fw = ctx.measureText(fl).width, fy = Y(Math.sqrt(rho)); ctx.fillStyle = Fig.alpha(C.bg, 0.88); ctx.fillRect(px + pw - 12 - fw, fy + 4, fw + 8, 16); ctx.fillStyle = C.danger; ctx.textAlign = "right"; ctx.fillText(fl, px + pw - 8, fy + 16); }
      ctx.fillStyle = C.accent3; P.forEach(function (p) { ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), 4, 0, 7); ctx.fill(); });
      var sdn = Math.sqrt(rho + (1 - rho) / n), neff = n / (1 + (n - 1) * rho); ctx.fillStyle = C.danger; ctx.beginPath(); ctx.arc(X(n), Y(sdn), 7, 0, 7); ctx.fill();
      var ty = py + ph + 54; ctx.textAlign = "left"; lines(ctx, wide ? [["ρ = " + f3(rho) + "   n = " + big(n) + "   spread of the average √(ρ + (1−ρ)/n) = " + f3(sdn), C.text, "600 12px " + C.mono], ["independent numbers would give 1/√n = " + f3(1 / Math.sqrt(n)) + "     effective sample size n_eff = " + nf(neff) + " (never above 1/ρ = " + (rho > 0 ? nf(1 / rho) : "∞") + ")", C.text2, "12px " + C.mono]] : [["ρ = " + f3(rho) + "  n = " + big(n) + "  spread " + f3(sdn), C.text, "600 12px " + C.mono], ["independent: " + f3(1 / Math.sqrt(n)) + "   n_eff = " + nf(neff), C.text2, "12px " + C.mono], ["n_eff never exceeds 1/ρ = " + (rho > 0 ? nf(1 / rho) : "∞"), C.muted, "11.5px " + C.mono]], 14, ty, 19);
      ro.textContent = "ρ = " + f3(rho) + " · n = " + n + " · spread " + f3(sdn) + " · independent " + f3(1 / Math.sqrt(n)) + " · effective sample size " + nf(neff);
    }
    draw();
    return { redraw: draw };
  });
})();
