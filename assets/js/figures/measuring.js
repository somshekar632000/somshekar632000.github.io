/* Figures for "Basics: Measuring Honestly".
 * All six figures use the real data of the series: the 32,033 English names (Karpathy's makemore, MIT licence) and their
 * letter-pair counts (assets/data/svd-bigram.json). Models are tables of letter pairs counted from names; "problems" in
 * Figure 4 are the two-letter beginnings of names, and the candidates of Figure 5 are tables counted from 1,000 names each:
 * toys, and labelled as toys in the text. All random numbers come from a local generator (xorshift32 with a scrambled seed,
 * converted exactly to (0, 1)), not from Fig.rng. */
(function () {
  "use strict";
  var Fig = window.Fig, cache = {};
  /* ---------------------------------------------------------------- helpers */
  function rng(seed) {                                  // xorshift32 with a scrambled seed and a warm-up, converted exactly to (0, 1); Box-Muller normals
    var s = (seed >>> 0) || 1, i; s = Math.imul(s ^ 0x9E3779B9, 2654435761) >>> 0; s ^= s >>> 15; s = Math.imul(s, 2246822519) >>> 0; s ^= s >>> 13; s = (s || 1) >>> 0;
    var r = function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) + 0.5) / 4294967296; };
    for (i = 0; i < 24; i++) r();
    return r;
  }
  function setRange(root, ctl, name, v) { var el = root.querySelector('input[data-param="' + name + '"]'); if (!el) return; el.value = v; ctl.values[name] = parseFloat(el.value); var o = el.parentElement.querySelector("output"), fm = el.getAttribute("data-format"); if (o) o.textContent = Fig.fmt(ctl.values[name], fm); }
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
  function sg3(x) { return (x >= 0 ? "+" : "−") + f3(Math.abs(x)); }
  function sg4(x) { return (x >= 0 ? "+" : "−") + f4(Math.abs(x)); }
  function pc(x, d) { return (x * 100).toFixed(d === undefined ? 1 : d) + "%"; }
  function big(x) { return Math.round(x).toLocaleString("en-US"); }
  function moveState(S, tgt, ms, draw, prev) {
    if (prev) prev.cancel();
    var from = {}, keys = Object.keys(tgt); keys.forEach(function (k) { from[k] = S[k]; });
    if (!ms || !keys.length) { keys.forEach(function (k) { S[k] = tgt[k]; }); draw(); return null; }
    return Fig.tween(ms, function (t) { var e = Fig.ease(t); keys.forEach(function (k) { S[k] = t >= 1 ? tgt[k] : Fig.lerp(from[k], tgt[k], e); }); draw(); });
  }
  function lines(ctx, arr, x, y, step) { arr.forEach(function (l, i) { if (!l) return; ctx.fillStyle = l[1]; ctx.font = l[2]; ctx.fillText(l[0], x, y + i * step); }); }
  function vline(ctx, x, y0, y1, col, dash, lw) { ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw || 1.6; if (dash) ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); ctx.restore(); }
  function mean(a) { var s = 0, i; for (i = 0; i < a.length; i++) s += a[i]; return s / a.length; }
  function sd(a) { var m = mean(a), s = 0, i; for (i = 0; i < a.length; i++) s += (a[i] - m) * (a[i] - m); return Math.sqrt(s / a.length); }
  function quantile(sorted, q) { var pos = q * (sorted.length - 1), lo = Math.floor(pos), hi = Math.ceil(pos); return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo); }
  function sortedCopy(a) { var b = Float64Array.from(a); b.sort(); return b; }
  function wrapText(ctx, txt, mw) { var ws = txt.split(" "), out = [], cur = ""; ws.forEach(function (w) { var t = cur ? cur + " " + w : w; if (ctx.measureText(t).width > mw && cur) { out.push(cur); cur = w; } else cur = t; }); if (cur) out.push(cur); return out; }
  function niceStep(x) { var p = Math.pow(10, Math.floor(Math.log10(x))), f = x / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }
  function ticks(lo, hi, want) { var st = niceStep((hi - lo) / want), out = [], v = Math.ceil(lo / st - 1e-9) * st; for (; v <= hi + 1e-9; v += st) out.push(Math.abs(v) < 1e-12 ? 0 : v); return { v: out, step: st }; }
  function tickLabel(v, step) { var d = step >= 1 ? 0 : Math.min(4, Math.max(0, Math.ceil(-Math.log10(step) - 1e-9))); return v.toFixed(d).replace("-", "−"); }
  /* ---------------------------------------------------------------- the data of the series */
  function loadAll() {
    if (!cache.all) cache.all = Promise.all([
      fetch("/assets/data/names.txt").then(function (r) { if (!r.ok) throw new Error("names.txt " + r.status); return r.text(); }),
      fetch("/assets/data/svd-bigram.json").then(function (r) { if (!r.ok) throw new Error("svd-bigram.json " + r.status); return r.json(); })
    ]).then(function (a) {
      var words = a[0].split(/\s+/).filter(Boolean), D = a[1].names, chars = D.chars, N = D.N, idx = {}, V = 27, i, j, k, rows = new Float64Array(V), cols = new Float64Array(V), tot = 0;
      chars.forEach(function (c, q) { idx[c] = q; });
      for (i = 0; i < V; i++) for (j = 0; j < V; j++) { rows[i] += N[i][j]; cols[j] += N[i][j]; tot += N[i][j]; }
      var P = new Float64Array(V * V), U = new Float64Array(V * V); for (i = 0; i < V; i++) for (j = 0; j < V; j++) { P[i * V + j] = N[i][j] / rows[i]; U[i * V + j] = cols[j] / tot; }
      var ta = [], tb = [], own = [], cnt = new Int32Array(words.length), starts = new Int32Array(words.length + 1), seq, w;
      for (i = 0; i < words.length; i++) { w = words[i]; seq = [0]; for (k = 0; k < w.length; k++) seq.push(idx[w[k]]); seq.push(0); starts[i] = ta.length; for (k = 0; k + 1 < seq.length; k++) { ta.push(seq[k]); tb.push(seq[k + 1]); own.push(i); } cnt[i] = seq.length - 1; }
      starts[words.length] = ta.length;
      var all = { n: words.length, tA: Uint8Array.from(ta), tB: Uint8Array.from(tb), own: Int32Array.from(own), cnt: cnt }, d = { words: words, idx: idx, V: V, P: P, U: U, starts: starts, all: all, tot: tot };
      d.nm = lossesOn(P, all);
      d.isA = new Float64Array(words.length); for (i = 0; i < words.length; i++) d.isA[i] = words[i][0] === "a" ? 1 : 0;
      d.uniq = []; var seen = {}; for (i = 0; i < words.length; i++) if (!seen[words[i]]) { seen[words[i]] = 1; d.uniq.push(i); }   // index of the first entry of every distinct name
      return d;
    });
    return cache.all;
  }
  function getData(root, fn) { loadAll().then(fn).catch(function (e) { failed(root, e); }); }
  function lossesOn(T, st) { var out = new Float64Array(st.n), i, m = st.tA.length; for (i = 0; i < m; i++) out[st.own[i]] -= Math.log2(T[st.tA[i] * 27 + st.tB[i]]); for (i = 0; i < st.n; i++) out[i] /= st.cnt[i]; return out; }
  function subset(D, list) {                            // the letter pairs of a list of names, as flat arrays
    var ta = [], tb = [], own = [], cnt = new Int32Array(list.length), i, t, A = D.all;
    for (i = 0; i < list.length; i++) { for (t = D.starts[list[i]]; t < D.starts[list[i] + 1]; t++) { ta.push(A.tA[t]); tb.push(A.tB[t]); own.push(i); } cnt[i] = D.starts[list[i] + 1] - D.starts[list[i]]; }
    return { n: list.length, tA: Uint8Array.from(ta), tB: Uint8Array.from(tb), own: Int32Array.from(own), cnt: cnt };
  }
  function tableOf(D, list, alpha) {                    // letter-pair probabilities counted from a list of names, add-alpha smoothed
    var C = new Float64Array(729).fill(alpha), i, t, r, c, s, A = D.all;
    for (i = 0; i < list.length; i++) for (t = D.starts[list[i]]; t < D.starts[list[i] + 1]; t++) C[A.tA[t] * 27 + A.tB[t]]++;
    for (r = 0; r < 27; r++) { s = 0; for (c = 0; c < 27; c++) s += C[r * 27 + c]; for (c = 0; c < 27; c++) C[r * 27 + c] /= s; }
    return C;
  }
  function tempered(P, T) { var Q = new Float64Array(729), r, c, s; for (r = 0; r < 27; r++) { s = 0; for (c = 0; c < 27; c++) { Q[r * 27 + c] = P[r * 27 + c] > 0 ? Math.pow(P[r * 27 + c], 1 / T) : 0; s += Q[r * 27 + c]; } for (c = 0; c < 27; c++) Q[r * 27 + c] /= s; } return Q; }
  function shuffle(n, r) { var a = new Int32Array(n), i, j, t; for (i = 0; i < n; i++) a[i] = i; for (i = n - 1; i > 0; i--) { j = Math.floor(r() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function statOf(arr, stat) {                          // the four statistics of Figure 2, for any array of numbers
    var n = arr.length, i, s;
    if (stat === "mean") { s = 0; for (i = 0; i < n; i++) s += arr[i]; return s / n; }
    if (stat === "max") { s = -Infinity; for (i = 0; i < n; i++) if (arr[i] > s) s = arr[i]; return s; }
    var b = sortedCopy(arr); return stat === "median" ? quantile(b, 0.5) : quantile(b, 0.9);
  }
  /* ================================================================== 1. an interval, and what 95% means */
  Fig.register("ms-ci", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, D = null, memo = {};
    var S = { mode: "loss", lg: 1.477, seed: 75, show: 1 };
    var ctl = Fig.bind(root, function (n) { if (quiet) return; if (n === "lg") { S.lg = ctl.get("lg"); draw(); } else if (n === "mode") { S.mode = ctl.get("mode"); draw(); } else if (n === "action:again") { S.seed += 1; draw(); } });
    function sync() { quiet = true; setRange(root, ctl, "lg", Math.round(S.lg * 100) / 100); setSeg(root, "mode", S.mode, ctl); quiet = false; }
    function go(t, ms) { if (t.mode) { S.mode = t.mode; delete t.mode; } tw = moveState(S, t, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); }
    function nOf() { return Math.max(3, Math.round(Math.pow(10, S.lg))); }
    function truthOf(mode) { return mode === "loss" ? mean(D.nm) : mean(D.isA); }
    function sim(mode, n) {
      var key = mode + ":" + n + ":" + S.seed;
      if (!memo[key]) {
        var r = rng(31 * n + S.seed * 7919 + (mode === "loss" ? 0 : mode === "wald" ? 5 : 5)), reps = 2000, lo = new Float64Array(reps), hi = new Float64Array(reps), mid = new Float64Array(reps), cov = new Uint8Array(reps),
          pop = mode === "loss" ? D.nm : D.isA, M = pop.length, truth = truthOf(mode), i, j, s, s2, v, m, se, z = 1.96, ncov = 0, wsum = 0, zero = 0, outside = 0, den, cen, half;
        for (i = 0; i < reps; i++) {
          s = 0; s2 = 0; for (j = 0; j < n; j++) { v = pop[Math.floor(r() * M)]; s += v; s2 += v * v; } m = s / n;
          if (mode === "loss") { se = Math.sqrt(Math.max(0, (s2 - n * m * m) / (n - 1))) / Math.sqrt(n); lo[i] = m - z * se; hi[i] = m + z * se; }
          else if (mode === "wald") { se = Math.sqrt(m * (1 - m) / n); lo[i] = m - z * se; hi[i] = m + z * se; }
          else { den = 1 + z * z / n; cen = (m + z * z / (2 * n)) / den; half = z / (2 * n) / den * Math.sqrt(4 * n * m * (1 - m) + z * z); lo[i] = cen - half; hi[i] = cen + half; }
          mid[i] = m; cov[i] = lo[i] <= truth && truth <= hi[i] ? 1 : 0; ncov += cov[i]; wsum += hi[i] - lo[i]; if (hi[i] - lo[i] < 1e-12) zero++; if (mode !== "loss" && (lo[i] < -1e-9 || hi[i] > 1 + 1e-9)) outside++;
        }
        memo[key] = { lo: lo, hi: hi, mid: mid, cov: cov, share: ncov / reps, width: wsum / reps, zero: zero / reps, outside: outside / reps, reps: reps };
      }
      return memo[key];
    }
    Fig.stepper(root, [
      "The number to know is the average loss per letter of <b>all</b> 32,033 names under the letter-pair table: 3.549 bits (green line). In practice only a sample is scored. Take 30 names at random. Their average is one number, and \\(\\bar{x} \\pm 1.96\\,s/\\sqrt{n}\\) is an interval around it, with \\(s\\) the spread of the 30 losses and \\(s/\\sqrt{n}\\) the standard error of the last post. This sample's interval is the top line, and it contains 3.549.",
      "Now draw 100 samples of 30 names, each with its interval. In this draw 94 contain the green line and 6 (red) do not; over 2,000 draws it is 93%. That is what \"95%\" means. It is not that this interval holds the truth with probability 95%, since each one either does or does not. It is that the recipe gives intervals that hold it in about 95% of samples. A little under 95% at \\(n = 30\\): \\(s\\) is itself estimated.",
      "With 5 names per sample the intervals are wider (0.79 against 0.34) and cover the truth in only 88% of draws, not 95%. The standard error uses \\(s\\) computed from 5 numbers, which is often too small. Multiplying by 2.78, the \\(t\\) multiplier for 5 numbers, in place of 1.96 raises the coverage to 93.5% (the code below checks it).",
      "With 300 names the intervals narrow to 0.11 and 96 of 100 cover (95.7% over 2,000 draws). Ten times the names make them \\(\\sqrt{10} = 3.2\\) times narrower, and the 95% is accurate.",
      "A yes/no measurement: does the name start with <i>a</i>? 13.77% of names do. With 10 names per sample and the same recipe (standard error \\(\\sqrt{\\hat{p}(1-\\hat{p})/n}\\)), only 75 of 100 intervals contain the true share (77% over 2,000 draws). 22% of samples contain no such name at all and get an interval of zero width (the red dots at 0: certainty from 10 names), and 62% of the intervals reach outside the possible range from 0 to 1 (the shaded part is below 0).",
      "The Wilson interval keeps the shares that a bell-curve test would not reject, with the spread computed at the share being tested. With the same 10 names it covers 96 of 100 (96% over 2,000 draws), is never zero-width and stays between 0 and 1. It is wider (0.40 against 0.35) exactly where the plain recipe overclaims."
    ], function (i) {
      if (i === 0) go({ mode: "loss", lg: Math.log10(30), show: 1 }, 500); else if (i === 1) go({ mode: "loss", lg: Math.log10(30), show: 100 }, 900); else if (i === 2) go({ mode: "loss", lg: Math.log10(5), show: 100 }, 700);
      else if (i === 3) go({ mode: "loss", lg: Math.log10(300), show: 100 }, 700); else if (i === 4) go({ mode: "wald", lg: 1, show: 100 }, 700); else go({ mode: "wilson", lg: 1, show: 100 }, 700);
    }, { hold: 9000 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 600 : 470; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return; if (!D) { getData(root, function (d) { D = d; draw(); }); return; }
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, n = nOf(), R = sim(S.mode, n), truth = truthOf(S.mode), show = Math.max(1, Math.min(100, Math.round(S.show))), isLoss = S.mode === "loss";
      var px = 16, pw = W - 32, py = 52, ph = wide ? H0 - 168 : H0 - 190, rowH = ph / 100, xmin = truth, xmax = truth;
      ctx.clearRect(0, 0, W, H0);
      title(ctx, C, isLoss ? "100 samples of " + big(n) + " names: the average loss ± 1.96 standard errors" : "100 samples of " + big(n) + " names: the share that start with “a”, " + (S.mode === "wald" ? "± 1.96 SE" : "Wilson interval"), 14, 22, isLoss ? "100 intervals from samples of " + big(n) + " names" : "100 samples of " + big(n) + ", start with “a”");
      for (i = 0; i < 100; i++) { if (R.lo[i] < xmin) xmin = R.lo[i]; if (R.hi[i] > xmax) xmax = R.hi[i]; }
      var padv = (xmax - xmin) * 0.04; xmin -= padv; xmax += padv; if (!isLoss && xmin > -0.02 && R.outside > 0.05) xmin = Math.min(xmin, -0.02);
      function X(v) { return px + (v - xmin) / (xmax - xmin) * pw; }
      if (!isLoss && xmin < 0) { ctx.fillStyle = Fig.alpha(C.danger, 0.09); ctx.fillRect(px, py, X(0) - px, ph); ctx.font = "10.5px " + C.mono; var bl = wide ? "below 0: not a possible share" : "impossible", bwid = ctx.measureText(bl).width; ctx.fillStyle = Fig.alpha(C.bg, 0.92); ctx.fillRect(px + 2, py + ph - 20, bwid + 8, 16); ctx.fillStyle = C.danger; ctx.textAlign = "left"; ctx.fillText(bl, px + 6, py + ph - 8); }
      var tk = ticks(xmin, xmax, wide ? 8 : 5); ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "center";
      tk.v.forEach(function (v) { ctx.beginPath(); ctx.moveTo(X(v), py); ctx.lineTo(X(v), py + ph); ctx.stroke(); ctx.fillText(tickLabel(v, tk.step), X(v), py + ph + 14); });
      var ncv = 0, lw = Math.max(1.2, Math.min(3, rowH * 0.62));
      for (i = 0; i < show; i++) {
        var yy = py + (i + 0.5) * rowH, ok = R.cov[i] === 1, col = ok ? Fig.alpha(C.accent3, 0.85) : C.danger; if (ok) ncv++;
        ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(X(R.lo[i]), yy); ctx.lineTo(X(R.hi[i]), yy); ctx.stroke();
        if (R.hi[i] - R.lo[i] < 1e-12) { ctx.beginPath(); ctx.arc(X(R.mid[i]), yy, Math.max(2.4, rowH), 0, 7); ctx.fill(); }
        else { ctx.fillStyle = ok ? C.text2 : C.danger; ctx.beginPath(); ctx.arc(X(R.mid[i]), yy, Math.max(1.2, lw * 0.75), 0, 7); ctx.fill(); }
      }
      ctx.lineWidth = 1; vline(ctx, X(truth), py - 4, py + ph, C.accent, null, 2.6);
      ctx.fillStyle = C.accent; ctx.font = "600 11.5px " + C.mono; ctx.textAlign = X(truth) > W * 0.62 ? "right" : "left"; ctx.fillText((isLoss ? "true average loss " + f3(truth) : "true share " + f4(truth)), X(truth) + (X(truth) > W * 0.62 ? -6 : 6), py - 8 + 0);
      ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.textAlign = "center"; ctx.fillText(isLoss ? "bits per letter, average of the names in the sample" : "share of the names in the sample that start with “a”", px + pw / 2, py + ph + 32);
      var ty = py + ph + 56; ctx.textAlign = "left";
      var l1 = [wide ? "this draw: " + ncv + " of " + show + " intervals contain the true value" + (show < 100 ? "" : "  (red: they do not)") : "this draw: " + ncv + " of " + show + " contain the true value", C.text, "600 12px " + C.mono],
        l2 = [wide ? "over " + big(R.reps) + " draws: " + pc(R.share) + " contain it   ·   mean width " + (isLoss ? f3(R.width) : f4(R.width)) : pc(R.share) + " of " + big(R.reps) + " draws contain it", C.text2, "12px " + C.mono],
        l3 = isLoss ? [wide ? "n = " + big(n) + "   standard error of one sample ≈ " + f3(R.width / 3.92) : "n = " + big(n) + "  width " + f3(R.width), C.muted, "11.5px " + C.mono] : [wide ? "zero-width intervals: " + pc(R.zero) + "   ·   intervals reaching outside [0, 1]: " + pc(R.outside) : "width 0: " + pc(R.zero) + " · outside [0,1]: " + pc(R.outside), R.zero > 0.01 || R.outside > 0.05 ? C.danger : C.muted, "11.5px " + C.mono];
      lines(ctx, [l1, l2, l3], 14, ty, 19);
      ro.textContent = (isLoss ? "mean ± 1.96 SE" : S.mode === "wald" ? "yes/no, mean ± 1.96 SE" : "yes/no, Wilson") + " · n = " + n + " · this draw: " + ncv + " of " + show + " contain the true value · over " + R.reps + " draws: " + pc(R.share) + " · mean width " + (isLoss ? f3(R.width) : f4(R.width)) + (isLoss ? "" : " · zero width " + pc(R.zero) + " · outside [0, 1] " + pc(R.outside));
    }
    draw();
    return { redraw: draw };
  });
  /* ================================================================== 2. the bootstrap */
  Fig.register("ms-boot", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, D = null, memo = {};
    var S = { stat: "mean", lg: 1.477, seed: 22, nres: 0 };
    var ctl = Fig.bind(root, function (n) { if (quiet) return; if (n === "lg") { S.lg = ctl.get("lg"); draw(); } else if (n === "stat") { S.stat = ctl.get("stat"); draw(); } else if (n === "action:again") { S.seed += 1; if (S.nres < 1000) S.nres = 1000; draw(); } });
    function sync() { quiet = true; setRange(root, ctl, "lg", Math.round(S.lg * 100) / 100); setSeg(root, "stat", S.stat, ctl); quiet = false; }
    function go(t, ms) { if (t.stat) { S.stat = t.stat; delete t.stat; } tw = moveState(S, t, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); }
    function nOf() { return Math.max(5, Math.round(Math.pow(10, S.lg))); }
    function sample(n) { var key = "s" + n + ":" + S.seed; if (!memo[key]) { var r = rng(977 * S.seed + n), x = new Float64Array(n), i, M = D.nm.length; for (i = 0; i < n; i++) x[i] = D.nm[Math.floor(r() * M)]; memo[key] = x; } return memo[key]; }
    function resamples(n) { var key = "r" + n + ":" + S.seed; if (!memo[key]) { var r = rng(131 * S.seed + 7 * n + 1), x = sample(n), picks = new Int32Array(1000 * n), i, b, y = new Float64Array(n); for (b = 0; b < 1000; b++) for (i = 0; i < n; i++) picks[b * n + i] = Math.floor(r() * n); memo[key] = { picks: picks, stat: {} }; } return memo[key]; }
    function bootStat(n, stat) { var R = resamples(n); if (!R.stat[stat]) { var x = sample(n), out = new Float64Array(1000), y = new Float64Array(n), b, i; for (b = 0; b < 1000; b++) { for (i = 0; i < n; i++) y[i] = x[R.picks[b * n + i]]; out[b] = statOf(y, stat); } R.stat[stat] = out; } return R.stat[stat]; }
    function trueDist(n, stat) { var key = "t" + n + stat; if (!memo[key]) { var r = rng(4441 + n), reps = n > 80 ? 2500 : 4000, out = new Float64Array(reps), y = new Float64Array(n), b, i, M = D.nm.length; for (b = 0; b < reps; b++) { for (i = 0; i < n; i++) y[i] = D.nm[Math.floor(r() * M)]; out[b] = statOf(y, stat); } memo[key] = out; } return memo[key]; }
    function popStat(stat) { var key = "p" + stat; if (memo[key] === undefined) memo[key] = statOf(D.nm, stat); return memo[key]; }
    Fig.stepper(root, [
      "One sample of 30 names, each a dot at its loss in bits per letter. Its mean is 3.550. For a mean there is a formula for the error bar. For a median, a percentile or a maximum there is none to hand. The bootstrap uses the sample as a stand-in for all names: it asks how the statistic would vary if the 30 names were the population and new samples were drawn from them.",
      "A resample takes 30 names from the 30, one at a time, <b>with replacement</b>. In this one 10 of the 30 names (33%) were never picked (red rings above) and 10 were picked more than once (orange). Its mean is 3.530, a little different from the sample's 3.550. The expected share left out is \\((1 - 1/30)^{30} = 36\\%\\).",
      "Repeat 1,000 times and histogram the means. The middle 95% of the resample means, [3.389, 3.722], is the bootstrap interval, and the spread of the resample means is 0.086 against 0.090 for the true spread (red outline: samples of 30 names drawn from all names). No formula for the standard error was used. The histogram is centred on the sample's mean (dashed), here close to the truth (green).",
      "The median needs no new idea. The sample median is 3.417, the interval [3.248, 3.662], and the spread 0.112 against a true 0.106. In the code below, the intervals for the mean and the median cover the true value in 94% of samples of 30, and the 90th percentile in 87%.",
      "The maximum is where it fails. A resample's maximum can only be one of the 30 values, and 63% of resamples contain the sample's largest name, so the histogram is a few spikes at or below the sample maximum, 4.877. The true distribution (red) has a long tail to the right, up to the largest name of all, 6.962. The spread is 0.215 against 0.422, and the interval covers the truth in 0.3% of samples."
    ], function (i) {
      if (i === 0) go({ stat: "mean", lg: Math.log10(30), nres: 0 }, 500); else if (i === 1) go({ stat: "mean", lg: Math.log10(30), nres: 1 }, 600); else if (i === 2) go({ stat: "mean", lg: Math.log10(30), nres: 1000 }, 1800);
      else if (i === 3) go({ stat: "median", lg: Math.log10(30), nres: 1000 }, 700); else go({ stat: "max", lg: Math.log10(30), nres: 1000 }, 700);
    }, { hold: 9000 });
    function hOf(w) { var tall = S.nres >= 2; return w < 700 ? (tall ? 760 : 440) : (tall ? 580 : 400); }
    cv = Fig.canvas(canvas, hOf, function () { draw(); });
    var NAMES = { mean: "the mean", median: "the median", p90: "the 90th percentile", max: "the maximum" };
    function draw() {
      if (!cv || cv.w < 50) return; if (!D) { getData(root, function (d) { D = d; draw(); }); return; }
      if (Math.abs(cv.h - hOf(cv.w)) > 1) { cv.resize(); return; }
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, n = nOf(), x = sample(n), R = resamples(n), stat = S.stat, nres = Math.max(0, Math.round(S.nres)), xs = statOf(x, stat);
      var px = 16, pw = W - 32, py = 50, lo = 2, hi = 7.2;
      ctx.clearRect(0, 0, W, H0);
      title(ctx, C, "one sample of " + n + " names, its resamples, and the interval for " + NAMES[stat], 14, 22, "bootstrap for " + NAMES[stat] + ", n = " + n);
      function X(v) { return px + (v - lo) / (hi - lo) * pw; }
      // strip 1: the sample (rings: names a resample leaves out); strip 2: one resample (orange: a name drawn more than once)
      var h1 = wide ? 60 : 84, h2 = wide ? 64 : 92, r0 = Math.min(3.4, Math.max(1.3, pw / n / 2.4)), cnt = new Int32Array(n), j, q, left = 0, dup = 0;
      if (nres >= 1) for (j = 0; j < n; j++) cnt[R.picks[j]]++;
      for (j = 0; j < n; j++) { if (cnt[j] === 0) left++; if (cnt[j] > 1) dup++; }
      var order = Array.from({ length: n }, function (_, t) { return t; }).sort(function (u, v) { return x[u] - x[v]; }), stack = new Int32Array(n), prevx = -1e9, hcur = 0, mx1 = 0, mx2 = 0;
      for (j = 0; j < n; j++) { q = order[j]; var xx = X(x[q]); hcur = xx - prevx < 2 * r0 ? hcur + 1 : 0; prevx = xx; stack[q] = hcur; if (hcur > mx1) mx1 = hcur; if (nres >= 1 && hcur + Math.max(0, cnt[q] - 1) > mx2) mx2 = hcur + Math.max(0, cnt[q] - 1); }
      var sp1 = Math.min(2 * r0 + 1, (h1 - 2 * r0 - 2) / Math.max(1, mx1)), sp2 = Math.min(2 * r0 + 1, (h2 - 2 * r0 - 2) / Math.max(1, mx2)), s1Bot = py + 6 + h1, resLab = s1Bot + 22, s2Bot = resLab + 6 + h2;
      ctx.fillStyle = C.text2; ctx.font = "600 12px " + C.head; ctx.textAlign = "left"; ctx.fillText("the sample: " + n + " names" + (wide ? " (each dot is the loss of one name, bits per letter)" : ""), px, py - 2);
      for (j = 0; j < n; j++) { var yy = s1Bot - r0 - 1 - stack[j] * sp1; ctx.beginPath(); ctx.arc(X(x[j]), yy, r0, 0, 7); if (nres >= 1 && cnt[j] === 0) { ctx.strokeStyle = C.danger; ctx.lineWidth = 1.5; ctx.stroke(); } else { ctx.fillStyle = Fig.alpha(C.muted, 0.85); ctx.fill(); } }
      ctx.lineWidth = 1; ctx.strokeStyle = C.line2; ctx.beginPath(); ctx.moveTo(px, s1Bot); ctx.lineTo(px + pw, s1Bot); ctx.stroke();
      var hy;
      if (nres >= 1) {
        ctx.fillStyle = C.text2; ctx.font = "600 12px " + C.head; ctx.fillText(wide ? "one resample: " + n + " names drawn from the sample, with replacement" : "one resample (with replacement)", px, resLab);
        for (j = 0; j < n; j++) for (var c = 0; c < cnt[j]; c++) { ctx.beginPath(); ctx.arc(X(x[j]), s2Bot - r0 - 1 - (stack[j] + c) * sp2, r0, 0, 7); ctx.fillStyle = Fig.alpha(c === 0 ? C.accent3 : C.accent2, 0.92); ctx.fill(); }
        ctx.strokeStyle = C.line2; ctx.beginPath(); ctx.moveTo(px, s2Bot); ctx.lineTo(px + pw, s2Bot); ctx.stroke();
        ctx.font = "11.5px " + C.mono; ctx.fillStyle = C.danger; ctx.fillText((wide ? "red rings above: " : "red rings: ") + left + " of " + n + " names (" + pc(left / n, 0) + ") left out", px, s2Bot + 18);
        ctx.fillStyle = C.accent2; ctx.fillText((wide ? "orange dots: " : "orange: ") + dup + " names drawn more than once", px + (wide ? 340 : 0), s2Bot + (wide ? 18 : 36));
        hy = s2Bot + (wide ? 44 : 62);
      } else hy = s1Bot + 28;
      var hh = H0 - hy - (wide ? 124 : 150);
      if (nres <= 1) {
        ctx.fillStyle = C.text; ctx.font = "12.5px " + C.mono; ctx.textAlign = "left";
        var rs1 = nres >= 1 ? statOf(Float64Array.from({ length: n }, function (_, t) { return x[R.picks[t]]; }), stat) : 0, y0 = hy + 20;
        if (nres === 0) ctx.fillText("sample " + stat + " = " + f3(xs), px, y0);
        else if (wide) ctx.fillText("this resample: " + stat + " = " + f3(rs1) + "   (sample: " + f3(xs) + ")", px, y0);
        else { ctx.fillText("this resample: " + stat + " = " + f3(rs1), px, y0); y0 += 18; ctx.fillStyle = C.muted; ctx.fillText("the sample's " + stat + ": " + f3(xs), px, y0); }
        ctx.fillStyle = C.muted; ctx.font = "11.5px " + C.body; wrapText(ctx, nres === 0 ? "How far can the " + stat + " of " + n + " names be from the same quantity in all 32,033?" : "Each resample gives a slightly different " + stat + ". Repeat it 1,000 times.", pw).forEach(function (l, q) { ctx.fillText(l, px, y0 + 22 + q * 16); });
        ro.textContent = "sample of " + n + " names · " + stat + " " + f3(xs) + (nres >= 1 ? " · this resample: " + stat + " " + f3(rs1) + " · it leaves out " + left + " names (" + pc(left / n, 0) + "), " + dup + " names appear more than once" : "");
        return;
      }
      // histogram of the statistic over the first nres resamples, with the true sampling distribution
      var bs = bootStat(n, stat), td = trueDist(n, stat), pv = popStat(stat), use = bs.subarray(0, Math.min(1000, nres)), bsort = sortedCopy(use), tsort = sortedCopy(td);
      var a = Math.min(bsort[0], tsort[Math.floor(td.length * 0.002)], xs), b = Math.max(bsort[bsort.length - 1], tsort[Math.floor(td.length * 0.998)], xs); if (stat !== "max") { a = Math.min(a, pv); b = Math.max(b, pv); }
      var pad = (b - a) * 0.06; a -= pad; b += pad; var bins = 56, bw = (b - a) / bins, cu = new Float64Array(bins), ct = new Float64Array(bins), k;
      for (i = 0; i < use.length; i++) { k = Math.floor((use[i] - a) / bw); if (k >= 0 && k < bins) cu[k]++; }
      for (i = 0; i < td.length; i++) { k = Math.floor((td[i] - a) / bw); if (k >= 0 && k < bins) ct[k]++; }
      var gm = 0; for (k = 0; k < bins; k++) { cu[k] /= use.length; ct[k] /= td.length; gm = Math.max(gm, cu[k], ct[k]); } gm *= 1.08;
      function XH(v) { return px + (v - a) / (b - a) * pw; }
      var ilo = quantile(bsort, 0.025), ihi = quantile(bsort, 0.975);
      if (nres >= 50) { ctx.fillStyle = Fig.alpha(C.accent3, 0.14); ctx.fillRect(XH(ilo), hy, XH(ihi) - XH(ilo), hh); }
      ctx.fillStyle = Fig.alpha(C.accent3, 0.75); for (k = 0; k < bins; k++) { var bh = cu[k] / gm * hh; ctx.fillRect(px + k * pw / bins + 0.5, hy + hh - bh, Math.max(1, pw / bins - 1), bh); }
      ctx.strokeStyle = C.danger; ctx.lineWidth = 2; ctx.beginPath(); for (k = 0; k < bins; k++) { var yh = hy + hh - ct[k] / gm * hh, x0 = px + k * pw / bins, x1 = x0 + pw / bins; if (k === 0) ctx.moveTo(x0, yh); else ctx.lineTo(x0, yh); ctx.lineTo(x1, yh); } ctx.stroke(); ctx.lineWidth = 1;
      ctx.strokeStyle = C.line2; ctx.beginPath(); ctx.moveTo(px, hy + hh); ctx.lineTo(px + pw, hy + hh); ctx.stroke();
      var tk = ticks(a, b, wide ? 8 : 5); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "center"; tk.v.forEach(function (v) { ctx.fillText(tickLabel(v, tk.step), XH(v), hy + hh + 14); });
      ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText(stat + " of the resample (bits per letter)", px + pw / 2, hy + hh + 30);
      vline(ctx, XH(xs), hy, hy + hh, C.accent2, [4, 3], 2); if (stat !== "max") vline(ctx, XH(pv), hy, hy + hh, C.accent, null, 2.4);
      var ty = hy + hh + 54; ctx.textAlign = "left"; var sdb = sd(use), sdt = sd(td);
      lines(ctx, [
        [wide ? "bootstrap interval from " + big(use.length) + " resamples: [" + f3(ilo) + ", " + f3(ihi) + "]   sample " + stat + " " + f3(xs) : "bootstrap interval [" + f3(ilo) + ", " + f3(ihi) + "]", C.text, "600 12px " + C.mono],
        [wide ? "spread of the statistic: bootstrap " + f3(sdb) + "   true (red outline) " + f3(sdt) : "spread: bootstrap " + f3(sdb) + " · true " + f3(sdt), C.text2, "12px " + C.mono],
        [wide ? (stat === "max" ? "population maximum " + f3(pv) + " (off the chart): " + (ilo <= pv && pv <= ihi ? "inside" : "outside") + " the interval" : "all 32,033 names: " + stat + " " + f3(pv) + " (green): " + (ilo <= pv && pv <= ihi ? "inside" : "outside") + " the interval") : (stat === "max" ? "population max " + f3(pv) + ": " : "all names " + f3(pv) + ": ") + (ilo <= pv && pv <= ihi ? "inside" : "outside") + " the interval", ilo <= pv && pv <= ihi ? C.accent : C.danger, "11.5px " + C.mono],
        !wide ? ["blue: bootstrap · red outline: the truth", C.muted, "11.5px " + C.mono] : null
      ], 14, ty, 19);
      var shareSame = 0; if (stat === "max") { for (i = 0; i < use.length; i++) if (use[i] === xs) shareSame++; shareSame /= use.length; }
      ro.textContent = "n = " + n + " · " + stat + " of the sample " + f3(xs) + " · bootstrap interval [" + f3(ilo) + ", " + f3(ihi) + "] from " + use.length + " resamples · spread: bootstrap " + f3(sdb) + ", true " + f3(sdt) + (stat === "max" ? " · resamples with the sample maximum as their maximum: " + pc(shareSame, 0) : "");
    }
    draw();
    return { redraw: draw };
  });
  /* ================================================================== 3. two models on the same names */
  Fig.register("ms-pair", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, D = null, memo = {};
    var S = { T: 1.1, lg: 2, view: "scatter", model: "temp", seed: 44 };
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "lg") { S.lg = ctl.get("lg"); draw(); } else if (n === "T") { S.T = ctl.get("T"); draw(); } else if (n === "view") { S.view = ctl.get("view"); draw(); } else if (n === "model") { S.model = ctl.get("model"); draw(); } else if (n === "action:again") { S.seed += 1; draw(); }
    });
    function sync() { quiet = true; setRange(root, ctl, "lg", Math.round(S.lg * 100) / 100); setRange(root, ctl, "T", Math.round(S.T * 100) / 100); setSeg(root, "view", S.view, ctl); setSeg(root, "model", S.model, ctl); quiet = false; }
    function go(t, ms) { ["view", "model"].forEach(function (k) { if (t[k] !== undefined) { S[k] = t[k]; delete t[k]; } }); tw = moveState(S, t, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); }
    function nOf() { return Math.max(3, Math.round(Math.pow(10, S.lg))); }
    function lossB() { var key = S.model === "uni" ? "u" : "t" + Math.round(S.T * 100); if (!memo[key]) memo[key] = lossesOn(S.model === "uni" ? D.U : tempered(D.P, Math.round(S.T * 100) / 100), D.all); return memo[key]; }
    function popDiff(B) { var A = D.nm, s = 0, s2 = 0, i, n = A.length, d, sa = 0, sa2 = 0, sb2 = 0, sb = 0; for (i = 0; i < n; i++) { d = B[i] - A[i]; s += d; s2 += d * d; sa += A[i]; sa2 += A[i] * A[i]; sb += B[i]; sb2 += B[i] * B[i]; } var m = s / n; return { mean: m, varD: s2 / n - m * m, varA: sa2 / n - (sa / n) * (sa / n), varB: sb2 / n - (sb / n) * (sb / n) }; }
    function sampleStats(B, n) {
      var r = rng(555 * S.seed + n + (S.model === "uni" ? 17 : 0)), A = D.nm, M = A.length, i, k, a, b, d, sa = 0, sb = 0, sd_ = 0, sa2 = 0, sb2 = 0, sd2 = 0, ia = new Int32Array(n);
      for (i = 0; i < n; i++) { k = Math.floor(r() * M); ia[i] = k; a = A[k]; b = B[k]; d = b - a; sa += a; sb += b; sd_ += d; sa2 += a * a; sb2 += b * b; sd2 += d * d; }
      var ma = sa / n, mb = sb / n, md = sd_ / n, va = (sa2 - n * ma * ma) / (n - 1), vb = (sb2 - n * mb * mb) / (n - 1), vd = (sd2 - n * md * md) / (n - 1), cab = 0;
      for (i = 0; i < n; i++) cab += (A[ia[i]] - ma) * (B[ia[i]] - mb); var corr = cab / (n - 1) / Math.sqrt(va * vb);
      return { idx: ia, ma: ma, mb: mb, md: md, seA: Math.sqrt(va / n), seB: Math.sqrt(vb / n), seU: Math.sqrt((va + vb) / n), seP: Math.sqrt(vd / n), corr: corr, n: n };
    }
    function power(B) {
      var key = "pw" + (S.model === "uni" ? "u" : Math.round(S.T * 100));
      if (!memo[key]) {
        var A = D.nm, M = A.length, r = rng(9001), grid = [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 3000], out = [];
        grid.forEach(function (n) {
          var reps = n > 700 ? 300 : 500, zp = 0, zu = 0, q, j, i, a, b, d, sa, sb, sd_, sa2, sb2, sd2, md, va, vb, vd, seP, seU;
          for (q = 0; q < reps; q++) {
            sa = sb = sd_ = sa2 = sb2 = sd2 = 0; for (j = 0; j < n; j++) { i = Math.floor(r() * M); a = A[i]; b = B[i]; d = b - a; sa += a; sb += b; sd_ += d; sa2 += a * a; sb2 += b * b; sd2 += d * d; }
            md = sd_ / n; va = (sa2 - sa * sa / n) / (n - 1); vb = (sb2 - sb * sb / n) / (n - 1); vd = (sd2 - sd_ * sd_ / n) / (n - 1); seP = Math.sqrt(Math.max(0, vd) / n); seU = Math.sqrt((va + vb) / n);
            if (seP > 0 && Math.abs(md) / seP > 1.96) zp++; if (seU > 0 && Math.abs(md) / seU > 1.96) zu++;
          }
          out.push([n, zp / reps, zu / reps]);
        });
        memo[key] = out;
      }
      return memo[key];
    }
    Fig.stepper(root, [
      "Model A is the table of letter pairs. Model B is the same table at temperature 1.1: a slightly flatter model, a little worse on every kind of name. Each dot is one name, with its loss under A across and under B up. The dots sit on the dashed line, since the two models agree on which names are hard (correlation 0.9997). On these 100 names B averages 3.558 and A 3.552; over all names the gap is 0.0055 bits per letter.",
      "The error bar for the gap, from 100 names. Unpaired, each model gets its own error bar and they are combined, \\(\\sqrt{\\mathrm{SE}_A^2 + \\mathrm{SE}_B^2}\\): [−0.117, +0.128], hopelessly wide next to a gap of 0.0055. Paired, every name was scored by both, so take the difference name by name and average those. Their spread is 0.045, ten times smaller than the 0.484 of the losses, and the interval is [−0.003, +0.014], about 14 times narrower. It still contains 0: 100 names cannot settle a gap of 0.0055.",
      "With 1,000 names the paired interval is [+0.0027, +0.0083]. It excludes 0, and the gap is found. The unpaired interval, [−0.035, +0.046], is centred on the right value and still contains 0 by a wide margin.",
      "How many names does it take? The curve is the share of samples whose 95% interval excludes 0. The paired interval reaches 80% at about 526 names and 96% at 1,000. The unpaired interval stays at 0%: it would need about 110,000. (At the smallest \\(n\\) the paired curve starts near 15%, not 5%: from 5 numbers the bell-curve interval is too narrow, as in Figure 1.)",
      "A larger gap needs far fewer names. B is now a model that ignores the previous letter, and the gap is 0.52 bits per letter. The paired interval excludes 0 in 96% of samples of just 10 names, and the unpaired in 81%. Both recipes find a large gap; the pairing matters for the small differences that papers argue about."
    ], function (i) {
      if (i === 0) go({ view: "scatter", model: "temp", T: 1.1, lg: 2 }, 500); else if (i === 1) go({ view: "interval", model: "temp", T: 1.1, lg: 2 }, 600); else if (i === 2) go({ view: "interval", model: "temp", T: 1.1, lg: 3 }, 800);
      else if (i === 3) go({ view: "power", model: "temp", T: 1.1, lg: 3 }, 700); else go({ view: "power", model: "uni", T: 1.1, lg: 1 }, 700);
    }, { hold: 9500 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 600 : 460; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return; if (!D) { getData(root, function (d) { D = d; draw(); }); return; }
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, n = nOf(), B = lossB(), st = sampleStats(B, n), pd = popDiff(B), px = 16, pw = W - 32, py = 54, ph = wide ? H0 - 160 : H0 - 190, isUni = S.model === "uni";
      var bName = isUni ? "B: letters without context" : "B: the table at temperature " + f2(S.T);
      ctx.clearRect(0, 0, W, H0);
      if (S.view === "scatter") {
        title(ctx, C, "the loss of each of " + big(Math.min(n, 400)) + " names under A (the table) and B (" + (isUni ? "no context" : "temperature " + f2(S.T)) + ")", 14, 22, "each dot is one name, loss under A and B");
        var lo = 1.5, hi = 7, X = function (v) { return px + 34 + (v - lo) / (hi - lo) * (pw - 44); }, Y = function (v) { return py + ph - (v - lo) / (hi - lo) * ph; }, q, tt;
        ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono;
        for (tt = 2; tt <= 7; tt++) { ctx.textAlign = "center"; ctx.beginPath(); ctx.moveTo(X(tt), py); ctx.lineTo(X(tt), py + ph); ctx.stroke(); ctx.fillText(String(tt), X(tt), py + ph + 14); ctx.textAlign = "right"; ctx.beginPath(); ctx.moveTo(px + 34, Y(tt)); ctx.lineTo(px + pw - 10, Y(tt)); ctx.stroke(); ctx.fillText(String(tt), px + 28, Y(tt) + 4); }
        ctx.strokeStyle = C.muted; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(X(lo), Y(lo)); ctx.lineTo(X(hi), Y(hi)); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
        ctx.fillStyle = Fig.alpha(C.accent3, 0.6); for (q = 0; q < Math.min(n, 400); q++) { var k = st.idx[q]; ctx.beginPath(); ctx.arc(X(D.nm[k]), Y(B[k]), 2.7, 0, 7); ctx.fill(); }
        ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.textAlign = "center"; ctx.fillText("loss of the name under A (bits per letter)", px + 34 + (pw - 44) / 2, py + ph + 32);
        ctx.save(); ctx.translate(px + 8, py + ph / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = "center"; ctx.fillText(wide ? "loss under B (bits per letter)" : "loss under B", 0, 0); ctx.restore();
        ctx.textAlign = "left"; lines(ctx, [
          [wide ? "average loss: A " + f3(st.ma) + "   B " + f3(st.mb) + "   (B − A = " + sg4(st.md) + ")" : "A " + f3(st.ma) + " · B " + f3(st.mb) + " · B − A " + sg4(st.md), C.text, "600 12px " + C.mono],
          [wide ? "correlation of the two losses across names: " + f4(st.corr) : "correlation: " + f4(st.corr), C.text2, "12px " + C.mono],
          [wide ? "dashed line: both models give the name the same loss" : "dashed: same loss under both", C.muted, "11.5px " + C.mono]
        ], 14, py + ph + 56, 19);
        ro.textContent = "n = " + n + " names · " + bName + " · average loss A " + f3(st.ma) + ", B " + f3(st.mb) + " · correlation across names " + f4(st.corr);
        return;
      }
      if (S.view === "interval") {
        title(ctx, C, "the difference in average loss (B − A), n = " + big(n) + " names: two ways to give its error bar", 14, 22, "difference B − A, n = " + big(n));
        var d0 = st.md, hu = 1.96 * st.seU, hp = 1.96 * st.seP, r = Math.max(hu + Math.abs(d0), Math.abs(pd.mean) + 0.002, hp + Math.abs(d0)) * 1.12, XX = function (v) { return px + (v + r) / (2 * r) * pw; };
        var tk = ticks(-r, r, wide ? 8 : 4); ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "center";
        tk.v.forEach(function (v) { ctx.beginPath(); ctx.moveTo(XX(v), py); ctx.lineTo(XX(v), py + ph); ctx.stroke(); ctx.fillText(tickLabel(v, tk.step), XX(v), py + ph + 14); });
        ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText("B − A: average difference in loss (bits per letter)", px + pw / 2, py + ph + 32);
        vline(ctx, XX(0), py, py + ph, C.muted, [5, 4], 1.8); vline(ctx, XX(pd.mean), py, py + ph, C.accent, null, 2.6);
        ctx.fillStyle = C.accent; ctx.font = "600 11px " + C.mono; var tl2 = (wide ? "true B − A, all names: " : "true B − A: ") + sg4(pd.mean), rs2 = XX(pd.mean) + 8 + ctx.measureText(tl2).width > W - 6; ctx.textAlign = rs2 ? "right" : "left"; ctx.fillText(tl2, XX(pd.mean) + (rs2 ? -6 : 6), py + 10);
                var rowsY = [py + ph * 0.34, py + ph * 0.72], hs = [hu, hp], labs = [wide ? "unpaired: ± 1.96 √(SE_A² + SE_B²)" : "unpaired", wide ? "paired: ± 1.96 × SE of the per-name differences" : "paired"], seS = [st.seU, st.seP], j;
        for (j = 0; j < 2; j++) {
          var lo2 = d0 - hs[j], hi2 = d0 + hs[j], ex = lo2 > 0 || hi2 < 0, col = ex ? C.accent : C.accent2;
          ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(XX(lo2), rowsY[j]); ctx.lineTo(XX(hi2), rowsY[j]); ctx.stroke(); ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(XX(lo2), rowsY[j] - 9); ctx.lineTo(XX(lo2), rowsY[j] + 9); ctx.moveTo(XX(hi2), rowsY[j] - 9); ctx.lineTo(XX(hi2), rowsY[j] + 9); ctx.stroke(); ctx.beginPath(); ctx.arc(XX(d0), rowsY[j], 5, 0, 7); ctx.fill();
          ctx.textAlign = "left"; ctx.font = "600 12px " + C.head; ctx.fillStyle = C.text2; ctx.fillText(labs[j], px + 4, rowsY[j] - 20);
          ctx.font = "11.5px " + C.mono; ctx.fillStyle = col; ctx.fillText("[" + sg4(lo2) + ", " + sg4(hi2) + "]  " + (ex ? "excludes 0" : "contains 0"), px + 4, rowsY[j] + 28);
        }
        ctx.textAlign = "left"; lines(ctx, [
          [wide ? "SE of A " + f4(st.seA) + "   SE of B " + f4(st.seB) + "   unpaired SE " + f4(st.seU) + "   paired SE " + f4(st.seP) : "SE unpaired " + f4(st.seU) + " · paired " + f4(st.seP), C.text, "600 12px " + C.mono],
          [wide ? "average difference in this sample " + sg4(d0) + "   ·   correlation of the two losses " + f4(st.corr) : "difference " + sg4(d0) + " · corr " + f4(st.corr), C.text2, "12px " + C.mono],
          [wide ? "the paired error bar is " + nf(st.seU / st.seP) + " times narrower" : "paired is " + nf(st.seU / st.seP) + "× narrower", C.muted, "11.5px " + C.mono]
        ], 14, py + ph + 56, 19);
        ro.textContent = "n = " + n + " · " + bName + " · difference " + sg4(d0) + " · unpaired interval [" + sg4(d0 - hu) + ", " + sg4(d0 + hu) + "] · paired interval [" + sg4(d0 - hp) + ", " + sg4(d0 + hp) + "] · true difference " + sg4(pd.mean);
        return;
      }
      // view: power
      var PW = power(B), z = 1.96 + 0.8416, nP = pd.mean !== 0 ? z * z * pd.varD / (pd.mean * pd.mean) : Infinity, nU = pd.mean !== 0 ? z * z * (pd.varA + pd.varB) / (pd.mean * pd.mean) : Infinity;
      title(ctx, C, "how often the 95% interval for B − A excludes 0, as the number of names grows", 14, 22, "chance the interval excludes 0, by n");
      var XP = function (v) { return px + 38 + (Math.log10(v) - Math.log10(5)) / (Math.log10(3200) - Math.log10(5)) * (pw - 50); }, YP = function (v) { return py + ph - v * ph; };
      ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "right"; [0, 0.25, 0.5, 0.75, 1].forEach(function (v) { ctx.beginPath(); ctx.moveTo(px + 38, YP(v)); ctx.lineTo(px + pw - 6, YP(v)); ctx.stroke(); ctx.fillText(Math.round(v * 100) + "%", px + 32, YP(v) + 4); });
      ctx.textAlign = "center"; [10, 100, 1000].forEach(function (v) { ctx.fillText(big(v), XP(v), py + ph + 14); }); ctx.fillText("n", XP(3000) + 4, py + ph + 14);
      ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText("number of names n (logarithmic axis)", px + 38 + (pw - 50) / 2, py + ph + 32);
      ctx.setLineDash([4, 4]); ctx.strokeStyle = C.muted; ctx.beginPath(); ctx.moveTo(px + 38, YP(0.8)); ctx.lineTo(px + pw - 6, YP(0.8)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "left"; ctx.fillText("80%", px + 42, YP(0.8) - 4);
      [[1, C.accent, "paired"], [2, C.accent2, "unpaired"]].forEach(function (g) { ctx.strokeStyle = g[1]; ctx.fillStyle = g[1]; ctx.lineWidth = 2.6; ctx.beginPath(); PW.forEach(function (p, q) { if (q) ctx.lineTo(XP(p[0]), YP(p[g[0]])); else ctx.moveTo(XP(p[0]), YP(p[g[0]])); }); ctx.stroke(); ctx.lineWidth = 1; PW.forEach(function (p) { ctx.beginPath(); ctx.arc(XP(p[0]), YP(p[g[0]]), 3.6, 0, 7); ctx.fill(); }); });
      vline(ctx, XP(n), py, py + ph, C.danger, [3, 3], 1.8);
      ctx.fillStyle = C.accent; ctx.font = "600 11.5px " + C.mono; ctx.textAlign = "left"; ctx.fillText("paired", XP(PW[PW.length - 3][0]) - 40, YP(PW[PW.length - 3][1]) - 12); ctx.fillStyle = C.accent2; ctx.fillText("unpaired", XP(PW[PW.length - 3][0]) - 40, YP(PW[PW.length - 3][2]) - 10);
      var cur = 0, cu = 0, bestIdx = 0; PW.forEach(function (p, q) { if (Math.abs(Math.log(p[0] / n)) < Math.abs(Math.log(PW[bestIdx][0] / n))) bestIdx = q; }); cur = PW[bestIdx][1]; cu = PW[bestIdx][2];
      ctx.textAlign = "left"; lines(ctx, [
        [wide ? "true difference " + sg4(pd.mean) + "   ·   spread of one name's loss " + f3(Math.sqrt(pd.varA)) + "   ·   spread of the per-name difference " + f4(Math.sqrt(pd.varD)) : "true B − A " + sg4(pd.mean) + " · sd of difference " + f4(Math.sqrt(pd.varD)), C.text, "600 12px " + C.mono],
        [wide ? "names needed for 80%: paired " + (isFinite(nP) ? big(nP) : "∞") + ",  unpaired " + (isFinite(nU) ? big(nU) : "∞") : "for 80%: paired " + (isFinite(nP) ? big(nP) : "∞") + " · unpaired " + (isFinite(nU) ? big(nU) : "∞"), C.text2, "12px " + C.mono],
        [wide ? "near n = " + big(PW[bestIdx][0]) + " (red line): paired " + pc(cur, 0) + ", unpaired " + pc(cu, 0) : "n ≈ " + big(PW[bestIdx][0]) + ": paired " + pc(cur, 0) + ", unpaired " + pc(cu, 0), C.muted, "11.5px " + C.mono]
      ], 14, py + ph + 56, 19);
      ro.textContent = bName + " · true difference " + sg4(pd.mean) + " · names needed for 80% power: paired " + (isFinite(nP) ? big(nP) : "n/a") + ", unpaired " + (isFinite(nU) ? big(nU) : "n/a") + " · near n = " + PW[bestIdx][0] + ": paired " + pc(cur, 0) + ", unpaired " + pc(cu, 0);
    }
    draw();
    return { redraw: draw };
  });
  /* ================================================================== 4. pass@k */
  Fig.register("ms-passk", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, D = null, memo = {};
    var S = { lk: 1, ln: 1, view: "problems", seed: 1 };
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "lk") { S.lk = ctl.get("lk"); draw(); } else if (n === "ln") { S.ln = ctl.get("ln"); draw(); } else if (n === "view") { S.view = ctl.get("view"); draw(); } else if (n === "action:again") { S.seed += 1; draw(); }
    });
    function sync() { quiet = true; setRange(root, ctl, "lk", Math.round(S.lk * 100) / 100); setRange(root, ctl, "ln", Math.round(S.ln * 100) / 100); setSeg(root, "view", S.view, ctl); quiet = false; }
    function go(t, ms) { if (t.view !== undefined) { S.view = t.view; delete t.view; } tw = moveState(S, t, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); }
    function kOf() { return Math.max(1, Math.round(Math.pow(10, S.lk))); }
    function nOf() { return Math.max(kOf(), Math.round(Math.pow(10, S.ln))); }
    function problems() {
      if (!memo.pr) {
        var cnt = {}, i, w, q, t, p, out = [], names = [], map = {};
        for (i = 0; i < D.words.length; i++) { w = D.words[i]; if (w.length >= 2) { q = w.slice(0, 2); cnt[q] = (cnt[q] || 0) + 1; } }
        Object.keys(cnt).sort().forEach(function (k) { if (cnt[k] >= 10) { map[k] = out.length; out.push(0); names.push(k); } });
        for (var u = 0; u < D.uniq.length; u++) { i = D.uniq[u]; w = D.words[i]; if (w.length < 2) continue; q = w.slice(0, 2); if (map[q] === undefined) continue; p = 1; for (t = D.starts[i] + 2; t < D.starts[i + 1]; t++) p *= D.P[D.all.tA[t] * 27 + D.all.tB[t]]; out[map[q]] += p; }
        memo.pr = { p: Float64Array.from(out), names: names };
      }
      return memo.pr;
    }
    function exact(k) { var P = problems().p, s = 0, i; for (i = 0; i < P.length; i++) s += 1 - Math.pow(1 - P[i], k); return s / P.length; }
    function unbiasedTable(n, k) { var key = "u" + n + ":" + k; if (!memo[key]) { var t = new Float64Array(n + 1), c, j, prod; for (c = 0; c <= n; c++) { if (n - c < k) { t[c] = 1; continue; } prod = 1; for (j = n - c + 1; j <= n; j++) prod *= 1 - k / j; t[c] = 1 - prod; } memo[key] = t; } return memo[key]; }
    function runs(n, k) {
      var key = "run" + n + ":" + k + ":" + S.seed;
      if (!memo[key]) {
        var P = problems().p, r = rng(7001 * S.seed + n * 13 + k), reps = 150, U = unbiasedTable(n, k), un = new Float64Array(reps), pl = new Float64Array(reps), q, i, j, c, su, sp, m = P.length;
        for (q = 0; q < reps; q++) { su = 0; sp = 0; for (i = 0; i < m; i++) { c = 0; for (j = 0; j < n; j++) if (r() < P[i]) c++; su += U[c]; sp += 1 - Math.pow(1 - c / n, k); } un[q] = su / m; pl[q] = sp / m; }
        memo[key] = { un: un, pl: pl };
      }
      return memo[key];
    }
    Fig.stepper(root, [
      "A toy for a code benchmark. A problem is the first two letters of a name (<i>an</i>, <i>ry</i>, <i>ma</i>, ...). The model completes it letter by letter with the table of the earlier posts, and the attempt <b>passes</b> if the result is a name that occurs in the data set. There are 214 problems. The bars are the chance \\(p\\) that one attempt passes, from 0.51 for <i>an</i> to 0.000045 for <i>sp</i>. Their average, 0.0865, is the pass@1 of the model. Notice how unequal they are: 25 problems (12%, red) have a chance below 0.005.",
      "pass@k gives each problem \\(k\\) attempts and counts it as solved if any passes. A problem with chance \\(p\\) is solved with probability \\(1 - (1 - p)^k\\), and pass@k is the average of that over the problems: 0.453 for \\(k = 10\\), against 0.0865 for \\(k = 1\\).",
      "The shortcut is to take the average pass@1, 0.0865, and compute \\(1 - (1 - 0.0865)^{10} = 0.595\\), which is 0.142 too high. At \\(k = 100\\) it says 99.99% where the true value is 83.5%. The shortcut treats every problem as average. The easy problems are solved in a few attempts, and then the curve is carried by the hard ones, which 100 attempts still do not solve.",
      "In an experiment \\(p\\) is not known: draw \\(n\\) samples per problem and count the \\(c\\) that pass. The obvious estimate \\(1 - (1 - c/n)^k\\) is biased low: with \\(n = 10\\) it averages 0.359 where the truth is 0.453 (orange dots). A problem with \\(c = 0\\) of 10 is scored 0%, though its chance may be 5%, which makes pass@10 40%. The estimator of Chen et al. (blue), explained below, averages 0.451 with a spread of 0.026.",
      "With \\(n = 200\\), the sample size of the Codex paper, the spread of the unbiased estimate falls to 0.005 and the plug-in's bias to 0.005, as large as its spread. Precision is then limited by something the figure does not show: which 214 problems were chosen. The chance of solving a problem varies from problem to problem with a spread of 0.32, so the average over 214 has a standard error of 0.022, four times the 0.005 from sampling."
    ], function (i) {
      if (i === 0) go({ view: "problems", lk: 1, ln: 1.7 }, 500); else if (i === 1) go({ view: "curve", lk: 1, ln: 1.7 }, 700); else if (i === 2) go({ view: "curve", lk: 2, ln: 2.3 }, 800);
      else if (i === 3) go({ view: "estimates", lk: 1, ln: 1 }, 700); else go({ view: "estimates", lk: 1, ln: 2.3 }, 800);
    }, { hold: 9500 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 580 : 450; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return; if (!D) { getData(root, function (d) { D = d; draw(); }); return; }
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, k = kOf(), n = nOf(), PR = problems(), P = PR.p, m = P.length, pm = mean(P), px = 16, pw = W - 32, py = 54, ph = wide ? H0 - 160 : H0 - 190;
      ctx.clearRect(0, 0, W, H0);
      if (S.view === "problems") {
        title(ctx, C, m + " problems: the chance that one sample solves each one (pass@1 of the problem)", 14, 22, "chance one attempt passes, " + m + " problems");
        var lo = -5, hi = 0, Y = function (v) { return py + ph - (Math.log10(v) - lo) / (hi - lo) * ph; }, sorted = Float64Array.from(P).sort().reverse(), bw = (pw - 44) / m;
        ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "right"; for (i = -5; i <= 0; i++) { ctx.beginPath(); ctx.moveTo(px + 38, Y(Math.pow(10, i))); ctx.lineTo(px + pw - 6, Y(Math.pow(10, i))); ctx.stroke(); ctx.fillText(i === 0 ? "1" : "1e" + String(i).replace("-", "−"), px + 32, Y(Math.pow(10, i)) + 4); }
        var easy = 0; for (i = 0; i < m; i++) { var hh = py + ph - Y(sorted[i]); ctx.fillStyle = Fig.alpha(sorted[i] < 0.005 ? C.danger : C.accent3, 0.85); ctx.fillRect(px + 40 + i * bw, Y(sorted[i]), Math.max(1, bw - 0.6), hh); if (sorted[i] < 0.005) easy++; }
        ctx.setLineDash([6, 4]); ctx.strokeStyle = C.accent2; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px + 38, Y(pm)); ctx.lineTo(px + pw - 6, Y(pm)); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
        ctx.fillStyle = C.accent2; ctx.font = "600 11.5px " + C.mono; ctx.textAlign = "right"; ctx.fillText("average: pass@1 = " + f4(pm), px + pw - 10, Y(pm) - 6);
        ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.textAlign = "center"; ctx.fillText("the " + m + " problems, from the easiest to the hardest", px + 38 + (pw - 44) / 2, py + ph + 32);
        var ia = P.indexOf(sorted[0]), ib = P.indexOf(sorted[m - 1]);
        ctx.textAlign = "left"; lines(ctx, [
          [wide ? "easiest: “" + PR.names[ia] + "” completes to a name with probability " + f3(sorted[0]) + "   ·   hardest: “" + PR.names[ib] + "” " + sorted[m - 1].toExponential(1).replace("e-", "e−") : "easiest “" + PR.names[ia] + "” " + f3(sorted[0]) + " · hardest “" + PR.names[ib] + "” " + sorted[m - 1].toExponential(1).replace("e-", "e−"), C.text, "600 12px " + C.mono],
          [wide ? "red: " + easy + " problems (" + pc(easy / m, 0) + ") with probability below 0.005" : "red: below 0.005: " + easy + " (" + pc(easy / m, 0) + ")", C.danger, "12px " + C.mono],
          [wide ? "a problem here: a two-letter start; solved if the sample completes it into a name of the data set" : "solved: the start becomes a real name", C.muted, "11.5px " + C.mono]
        ], 14, py + ph + 56, 19);
        ro.textContent = m + " problems · pass@1 " + f4(pm) + " · easiest " + PR.names[ia] + " " + f3(sorted[0]) + " · hardest " + PR.names[ib] + " " + sorted[m - 1].toExponential(1) + " · " + easy + " problems below 0.005";
        return;
      }
      if (S.view === "curve") {
        title(ctx, C, "pass@k: the share of problems solved when each gets k attempts", 14, 22, "pass@k against k");
        var X = function (v) { return px + 38 + Math.log10(v) / 2 * (pw - 50); }, YY = function (v) { return py + ph - v * ph; };
        ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "right"; [0, 0.25, 0.5, 0.75, 1].forEach(function (v) { ctx.beginPath(); ctx.moveTo(px + 38, YY(v)); ctx.lineTo(px + pw - 6, YY(v)); ctx.stroke(); ctx.fillText(Math.round(v * 100) + "%", px + 32, YY(v) + 4); });
        ctx.textAlign = "center"; [1, 10, 100].forEach(function (v) { ctx.fillText(String(v), X(v), py + ph + 14); }); ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText("k, the number of attempts per problem", px + 38 + (pw - 50) / 2, py + ph + 32);
        var ks = [], q; for (q = 0; q <= 60; q++) ks.push(Math.pow(10, q / 30));
        ctx.setLineDash([6, 4]); ctx.strokeStyle = C.muted; ctx.lineWidth = 2; ctx.beginPath(); ks.forEach(function (v, j) { var yv = 1 - Math.pow(1 - pm, v); if (j) ctx.lineTo(X(v), YY(yv)); else ctx.moveTo(X(v), YY(yv)); }); ctx.stroke(); ctx.setLineDash([]);
        ctx.strokeStyle = C.accent; ctx.lineWidth = 3; ctx.beginPath(); ks.forEach(function (v, j) { var yv = exact(v); if (j) ctx.lineTo(X(v), YY(yv)); else ctx.moveTo(X(v), YY(yv)); }); ctx.stroke(); ctx.lineWidth = 1;
        vline(ctx, X(k), py, py + ph, C.danger, [3, 3], 1.6); var ex = exact(k), nv = 1 - Math.pow(1 - pm, k);
        ctx.fillStyle = C.accent; ctx.beginPath(); ctx.arc(X(k), YY(ex), 6, 0, 7); ctx.fill(); ctx.fillStyle = C.muted; ctx.beginPath(); ctx.arc(X(k), YY(nv), 5, 0, 7); ctx.fill();
        var lgx = px + 38 + (pw - 50) * (wide ? 0.55 : 0.42); ctx.font = "600 11.5px " + C.mono; ctx.textAlign = "left"; ctx.fillStyle = C.accent; ctx.fillRect(lgx, YY(0.22) - 4, 22, 3.4); ctx.fillText(wide ? "exact pass@k" : "exact", lgx + 30, YY(0.22)); ctx.strokeStyle = C.muted; ctx.lineWidth = 2; ctx.setLineDash([5, 3]); ctx.beginPath(); ctx.moveTo(lgx, YY(0.13) - 2); ctx.lineTo(lgx + 22, YY(0.13) - 2); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1; ctx.fillStyle = C.muted; ctx.fillText(wide ? "1 − (1 − pass@1)^k" : "from the average", lgx + 30, YY(0.13));
        ctx.textAlign = "left"; lines(ctx, [
          [wide ? "k = " + k + ":  exact pass@k = " + f4(ex) + "   (the average of 1 − (1 − p)^k over the problems)" : "k = " + k + ": exact " + f4(ex), C.text, "600 12px " + C.mono],
          [wide ? "from the average pass@1 = " + f4(pm) + ":  1 − (1 − " + f4(pm) + ")^" + k + " = " + f4(nv) + "   (too high by " + f4(nv - ex) + ")" : "from the average: " + f4(nv) + " (+" + f4(nv - ex) + ")", C.text2, "12px " + C.mono],
          [wide ? "solid: exact · dashed: computed from the average pass@1 · red line: current k" : "solid exact · dashed from the average", C.muted, "11.5px " + C.mono]
        ], 14, py + ph + 56, 19);
        ro.textContent = "k = " + k + " · exact pass@k " + f4(ex) + " · 1 − (1 − pass@1)^k " + f4(nv) + " · pass@1 " + f4(pm);
        return;
      }
      title(ctx, C, "estimating pass@" + k + " from n = " + n + " samples per problem: 150 repetitions", 14, 22, "estimating pass@" + k + " from n = " + n + " samples");
      var R = runs(n, k), tr = exact(k), a = Math.min(tr, mean(R.pl), mean(R.un)) - 4.2 * Math.max(sd(R.un), sd(R.pl)), b = Math.max(tr, mean(R.pl), mean(R.un)) + 4.2 * Math.max(sd(R.un), sd(R.pl)), XE = function (v) { return px + 8 + (v - a) / (b - a) * (pw - 16); }, rowsY = [py + ph * 0.3, py + ph * 0.74], arrs = [R.un, R.pl], cols = [C.accent3, C.accent2], names = [wide ? "estimator of Chen et al.: 1 − C(n−c, k) / C(n, k)" : "unbiased estimator", wide ? "plug-in: 1 − (1 − c/n)^k" : "plug-in 1 − (1 − c/n)^k"], j, rr = rng(31 + S.seed);
      var tk = ticks(a, b, wide ? 8 : 4); ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "center"; tk.v.forEach(function (v) { ctx.beginPath(); ctx.moveTo(XE(v), py); ctx.lineTo(XE(v), py + ph); ctx.stroke(); ctx.fillText(tickLabel(v, tk.step), XE(v), py + ph + 14); });
      ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText("estimated pass@" + k, px + pw / 2, py + ph + 32);
      vline(ctx, XE(tr), py, py + ph, C.accent, null, 2.6); ctx.fillStyle = C.accent; ctx.font = "600 11px " + C.mono; ctx.textAlign = XE(tr) > W * 0.6 ? "right" : "left"; ctx.fillText("true value " + f4(tr), XE(tr) + (XE(tr) > W * 0.6 ? -6 : 6), py + 10);
      for (j = 0; j < 2; j++) {
        ctx.fillStyle = Fig.alpha(cols[j], 0.6); for (i = 0; i < arrs[j].length; i++) { ctx.beginPath(); ctx.arc(XE(arrs[j][i]), rowsY[j] + (rr() - 0.5) * ph * 0.26, 2.8, 0, 7); ctx.fill(); }
        var mj = mean(arrs[j]); ctx.strokeStyle = cols[j]; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(XE(mj), rowsY[j] - ph * 0.19); ctx.lineTo(XE(mj), rowsY[j] + ph * 0.19); ctx.stroke(); ctx.lineWidth = 1;
        ctx.textAlign = "left"; ctx.font = "600 12px " + C.head; ctx.fillStyle = C.text2; ctx.fillText(names[j], px + 4, rowsY[j] - ph * 0.2 - 6);
      }
      var mu_ = mean(R.un), mp_ = mean(R.pl); ctx.textAlign = "left"; lines(ctx, [
        [wide ? "estimator of Chen et al.: average " + f4(mu_) + " (off by " + sg4(mu_ - tr) + "), spread " + f4(sd(R.un)) : "Chen et al.: " + f4(mu_) + " (" + sg4(mu_ - tr) + ") sd " + f4(sd(R.un)), C.accent3, "600 12px " + C.mono],
        [wide ? "plug-in 1 − (1 − c/n)^k: average " + f4(mp_) + " (off by " + sg4(mp_ - tr) + "), spread " + f4(sd(R.pl)) : "plug-in: " + f4(mp_) + " (" + sg4(mp_ - tr) + ") sd " + f4(sd(R.pl)), C.accent2, "600 12px " + C.mono],
        [wide ? "each dot: one repetition of the whole experiment (n samples for each of " + m + " problems)" : "dot: one repetition of the experiment", C.muted, "11.5px " + C.mono]
      ], 14, py + ph + 56, 19);
      ro.textContent = "k = " + k + ", n = " + n + " · true pass@k " + f4(tr) + " · estimator of Chen et al.: " + f4(mu_) + " ± " + f4(sd(R.un)) + " · plug-in 1 − (1 − c/n)^k: " + f4(mp_) + " ± " + f4(sd(R.pl));
    }
    draw();
    return { redraw: draw };
  });
  /* ================================================================== 5. the best of many */
  Fig.register("ms-best", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, D = null, memo = {};
    var S = { lm: 0.699, ln: 2, view: "one", seed: 13, fresh: 0 };
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "lm") { S.lm = ctl.get("lm"); draw(); } else if (n === "ln") { S.ln = ctl.get("ln"); draw(); } else if (n === "view") { S.view = ctl.get("view"); draw(); } else if (n === "action:again") { S.seed += 1; draw(); }
    });
    function sync() { quiet = true; setRange(root, ctl, "lm", Math.round(S.lm * 100) / 100); setRange(root, ctl, "ln", Math.round(S.ln * 100) / 100); setSeg(root, "view", S.view, ctl); quiet = false; }
    function go(t, ms) { ["view"].forEach(function (k) { if (t[k] !== undefined) { S[k] = t[k]; delete t[k]; } }); tw = moveState(S, t, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); }
    function mOf() { return Math.max(1, Math.min(100, Math.round(Math.pow(10, S.lm)))); }
    function nOf() { return Math.max(10, Math.round(Math.pow(10, S.ln))); }
    function setup() {
      if (!memo.cand) {
        var r = rng(2024), perm = shuffle(D.uniq.length, r), half = Math.floor(D.uniq.length / 2), A = [], Bn = [], i, j, c, cands = [], L = [], tr = new Float64Array(100);
        for (i = 0; i < D.uniq.length; i++) (i < half ? A : Bn).push(D.uniq[perm[i]]);
        var stB = subset(D, Bn);
        for (c = 0; c < 100; c++) { var pick = shuffle(A.length, r), list = []; for (j = 0; j < 1000; j++) list.push(A[pick[j]]); var T = tableOf(D, list, 0.5), Lc = lossesOn(T, stB); L.push(Lc); tr[c] = mean(Lc); }
        memo.cand = { L: L, tr: tr, nB: Bn.length, trMean: mean(tr) };
      }
      return memo.cand;
    }
    function draw1(M, n, seed) {                       // one test set of n names: scores of the first M candidates
      var K = setup(), r = rng(8191 * seed + n * 3 + 11), idx = new Int32Array(n), j, i, sc = new Float64Array(M), s;
      for (i = 0; i < n; i++) idx[i] = Math.floor(r() * K.nB);
      for (j = 0; j < M; j++) { s = 0; for (i = 0; i < n; i++) s += K.L[j][idx[i]]; sc[j] = s / n; }
      return sc;
    }
    function summary(M, n, seed) {
      var K = setup(), sc = draw1(M, n, seed), fr = draw1(M, n, seed + 7777), j, w = 0, ms = mean(sc), mf = mean(fr), mt = 0;
      for (j = 0; j < M; j++) { mt += K.tr[j]; if (sc[j] < sc[w]) w = j; } mt /= M;
      return { sc: sc, fr: fr, w: w, ms: ms, mf: mf, mt: mt, apparent: ms - sc[w], fresh: mf - fr[w], real: mt - K.tr[w] };
    }
    function growth(n) {
      var key = "g" + n + ":" + S.seed;
      if (!memo[key]) {
        var K = setup(), Ms = [1, 2, 3, 5, 7, 10, 15, 20, 30, 50, 70, 100], reps = 200, out = Ms.map(function () { return [0, 0, 0]; }), q, j, a, e, idx, i, sc, fr, s, r = rng(5051 + n * 5 + S.seed), idx2;
        for (q = 0; q < reps; q++) {
          idx = new Int32Array(n); idx2 = new Int32Array(n); for (i = 0; i < n; i++) { idx[i] = Math.floor(r() * K.nB); idx2[i] = Math.floor(r() * K.nB); }
          sc = new Float64Array(100); fr = new Float64Array(100);
          for (j = 0; j < 100; j++) { s = 0; var s2 = 0; for (i = 0; i < n; i++) { s += K.L[j][idx[i]]; s2 += K.L[j][idx2[i]]; } sc[j] = s / n; fr[j] = s2 / n; }
          var cs = 0, cf = 0, ct = 0, w = 0; Ms.forEach(function (M, mi) { for (var jj = (mi ? Ms[mi - 1] : 0); jj < M; jj++) { cs += sc[jj]; cf += fr[jj]; ct += K.tr[jj]; if (sc[jj] < sc[w]) w = jj; } out[mi][0] += cs / M - sc[w]; out[mi][1] += cf / M - fr[w]; out[mi][2] += ct / M - K.tr[w]; });
        }
        memo[key] = { Ms: Ms, v: out.map(function (o) { return [o[0] / reps, o[1] / reps, o[2] / reps]; }) };
      }
      return memo[key];
    }
    Fig.stepper(root, [
      "Five candidates, each a table counted from a different 1,000 names, so a little different in quality (the true losses have a spread of 0.0035 bits per letter). Each dot is a candidate: across, its true loss on all 14,747 test names; up, its loss on a sample of 100 names; both minus the average candidate. The differences in quality are tiny, the sampling noise is not, and the dots scatter vertically around the dashed line of a perfect measurement. The lowest dot, the winner, looks better than the average candidate by 0.019 and is better by 0.002.",
      "With 100 candidates and the same 100 names, the lowest dot is lower still: it looks better than the average candidate by 0.030. In true quality it is better by 0.0003 and ranked 47th of 100. The lowest of many noisy numbers is, mostly, the one that noise helped most.",
      "Score the winner again on 100 fresh names (hollow dot). Its edge is now −0.0015: slightly worse than the average candidate. The 0.030 was noise. The score that was used to pick a candidate is not a fair estimate of its quality, and a score on names that took no part in the choice is.",
      "The second view repeats this 200 times for each number of candidates. The apparent edge of the winner (orange) grows with the number of candidates, to 0.033 for 100, while its edge on fresh names (blue) and its real edge (green) stay at about 0.001. Roughly: the apparent edge is the spread of the candidates' scores, 0.014, times the typical largest of \\(M\\) bell-curve numbers (1.5 for 10, 2.5 for 100).",
      "With 1,000 test names the apparent edge shrinks to 0.013, since the spread of the scores falls like \\(1/\\sqrt{n}\\). Now the candidates differ by more than the noise: the winner really is better by 0.005, and by 0.0045 on fresh names. A larger test set separates the candidates, and what is left of the winner's curse is small next to what is real."
    ], function (i) {
      if (i === 0) go({ view: "one", lm: 0.699, ln: 2, fresh: 0 }, 500); else if (i === 1) go({ view: "one", lm: 2, ln: 2, fresh: 0 }, 800); else if (i === 2) go({ view: "one", lm: 2, ln: 2, fresh: 1 }, 900);
      else if (i === 3) go({ view: "growth", lm: 2, ln: 2, fresh: 1 }, 700); else go({ view: "growth", lm: 2, ln: 3, fresh: 1 }, 800);
    }, { hold: 9500 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 600 : 470; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return; if (!D) { getData(root, function (d) { D = d; draw(); }); return; }
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, M = mOf(), n = nOf(), K = setup(), px = 16, pw = W - 32, py = 54, ph = wide ? H0 - 168 : H0 - 190;
      ctx.clearRect(0, 0, W, H0);
      if (S.view === "one") {
        var R = summary(M, n, S.seed), rel = new Float64Array(M), xr = new Float64Array(M), j, yr = 0.0001, xr_ = 0.0001;
        for (j = 0; j < M; j++) { rel[j] = R.sc[j] - R.ms; xr[j] = K.tr[j] - R.mt; yr = Math.max(yr, Math.abs(rel[j])); xr_ = Math.max(xr_, Math.abs(xr[j])); if (S.fresh) yr = Math.max(yr, Math.abs(R.fr[j] - R.mf)); }
        yr *= 1.15; xr_ *= 1.25; var X = function (v) { return px + 58 + (v + xr_) / (2 * xr_) * (pw - 70); }, Y = function (v) { return py + ph / 2 - v / yr * ph / 2; };
        title(ctx, C, M + " candidates scored on " + big(n) + " names: how good each looks, against how good it is", 14, 22, M + " candidates, " + big(n) + " test names");
        var tk = ticks(-yr, yr, 5); ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "right"; tk.v.forEach(function (v) { ctx.beginPath(); ctx.moveTo(px + 58, Y(v)); ctx.lineTo(px + pw - 6, Y(v)); ctx.stroke(); ctx.fillText(tickLabel(v, tk.step), px + 52, Y(v) + 4); });
        var tx = ticks(-xr_, xr_, wide ? 6 : 3); ctx.textAlign = "center"; tx.v.forEach(function (v) { ctx.fillText(tickLabel(v, tx.step), X(v), py + ph + 14); });
        ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText(wide ? "how good the candidate really is: its loss on all test names, minus the average candidate's (lower is better)" : "true loss, minus the average candidate's", px + 58 + (pw - 70) / 2, py + ph + 32);
        ctx.save(); ctx.translate(px + 6, py + ph / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = "center"; ctx.fillText(wide ? "loss on these n names, minus the average" : "measured, minus average", 0, 0); ctx.restore();
        ctx.strokeStyle = C.muted; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(X(-xr_), Y(-xr_)); ctx.lineTo(X(xr_), Y(xr_)); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
        for (j = 0; j < M; j++) { ctx.fillStyle = Fig.alpha(C.accent3, j === R.w ? 1 : 0.6); ctx.beginPath(); ctx.arc(X(xr[j]), Y(rel[j]), j === R.w ? 6.5 : 3.6, 0, 7); ctx.fill(); }
        var wx = X(xr[R.w]), wy = Y(rel[R.w]); ctx.strokeStyle = C.accent2; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(wx, wy, 9, 0, 7); ctx.stroke(); ctx.lineWidth = 1;
        if (S.fresh) { var fy = Y(R.fr[R.w] - R.mf); ctx.strokeStyle = C.accent2; ctx.setLineDash([3, 3]); ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(wx, wy + 10); ctx.lineTo(wx, fy - 7); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(wx, fy, 6.5, 0, 7); ctx.stroke(); ctx.lineWidth = 1; ctx.font = "600 11px " + C.mono; var fl = wide ? "the same candidate on fresh names" : "on fresh names", fw2 = ctx.measureText(fl).width, fr2 = wx > W * 0.6, fx2 = wx + (fr2 ? -14 - fw2 : 14); ctx.fillStyle = Fig.alpha(C.bg, 0.9); ctx.fillRect(fx2 - 3, fy - 8, fw2 + 6, 16); ctx.fillStyle = C.accent2; ctx.textAlign = "left"; ctx.fillText(fl, fx2, fy + 4); }
        ctx.fillStyle = C.accent2; ctx.font = "600 11px " + C.mono; ctx.textAlign = wx > W * 0.6 ? "right" : "left"; ctx.fillText("the winner", wx + (wx > W * 0.6 ? -14 : 14), wy - 8);
        ctx.textAlign = "left"; var rank = 0; for (j = 0; j < M; j++) if (K.tr[j] < K.tr[R.w]) rank++;
        lines(ctx, [
          [wide ? "winner looks better than the average candidate by " + f4(R.apparent) + " bits per letter" : "winner looks better by " + f4(R.apparent), C.text, "600 12px " + C.mono],
          [wide ? "it really is better by " + f4(R.real) + (S.fresh ? "   ·   on fresh names it is better by " + sg4(R.fresh) : "") + "   ·   its true rank: " + (rank + 1) + " of " + M : "really better by " + f4(R.real) + " · rank " + (rank + 1) + " of " + M, C.text2, "12px " + C.mono],
          !wide && S.fresh ? ["on fresh names: " + sg4(R.fresh) + " (hollow dot)", C.text2, "12px " + C.mono] : null,
          [wide ? "dashed: where a perfect measurement would put each candidate (measured = true)" : "dashed: perfect measurement", C.muted, "11.5px " + C.mono]
        ], 14, py + ph + 56, 19);
        ro.textContent = M + " candidates, " + n + " test names · winner looks better by " + f4(R.apparent) + " · really better by " + f4(R.real) + " · on fresh names " + sg4(R.fresh) + " · true rank " + (rank + 1) + " of " + M;
        return;
      }
      var G = growth(n); title(ctx, C, "the winner's apparent edge over the average candidate, by the number of candidates, n = " + big(n), 14, 22, "apparent edge of the winner, n = " + big(n));
      var ymax = 0; G.v.forEach(function (v) { ymax = Math.max(ymax, v[0], v[1], v[2]); }); ymax *= 1.15; var XG = function (v) { return px + 58 + Math.log10(v) / 2 * (pw - 70); }, YG = function (v) { return py + ph - v / ymax * ph; };
      var tk2 = ticks(0, ymax, 5); ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "right"; tk2.v.forEach(function (v) { ctx.beginPath(); ctx.moveTo(px + 58, YG(v)); ctx.lineTo(px + pw - 6, YG(v)); ctx.stroke(); ctx.fillText(tickLabel(v, tk2.step), px + 52, YG(v) + 4); });
      ctx.textAlign = "center"; [1, 10, 100].forEach(function (v) { ctx.fillText(String(v), XG(v), py + ph + 14); }); ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText("number of candidates compared", px + 58 + (pw - 70) / 2, py + ph + 32);
      [[0, C.accent2, "measured on the same names"], [1, C.accent3, "on fresh names"], [2, C.accent, "really"]].forEach(function (g) { ctx.strokeStyle = g[1]; ctx.fillStyle = g[1]; ctx.lineWidth = 2.8; ctx.beginPath(); G.Ms.forEach(function (m, q) { if (q) ctx.lineTo(XG(m), YG(G.v[q][g[0]])); else ctx.moveTo(XG(m), YG(G.v[q][g[0]])); }); ctx.stroke(); ctx.lineWidth = 1; G.Ms.forEach(function (m, q) { ctx.beginPath(); ctx.arc(XG(m), YG(G.v[q][g[0]]), 3.4, 0, 7); ctx.fill(); }); });
      vline(ctx, XG(M), py, py + ph, C.danger, [3, 3], 1.6);
      var last = G.v.length - 1, mi = 0; G.Ms.forEach(function (m, q) { if (Math.abs(Math.log(m / M)) < Math.abs(Math.log(G.Ms[mi] / M))) mi = q; });
      ctx.font = "600 11px " + C.mono; ctx.textAlign = "left"; [[C.accent2, wide ? "measured on the names that picked the winner" : "measured on the same names"], [C.accent3, "measured on fresh names"], [C.accent, "the real edge (all test names)"]].forEach(function (g, q) { ctx.fillStyle = g[0]; ctx.beginPath(); ctx.arc(px + 66, py + 14 + q * 17, 4.5, 0, 7); ctx.fill(); ctx.fillText(g[1], px + 78, py + 18 + q * 17); });
      ctx.textAlign = "left"; lines(ctx, [
        [wide ? "with " + G.Ms[mi] + " candidates: looks better by " + f4(G.v[mi][0]) + ", on fresh names " + f4(G.v[mi][1]) + ", really " + f4(G.v[mi][2]) : G.Ms[mi] + " candidates: looks better by " + f4(G.v[mi][0]), C.text, "600 12px " + C.mono],
        wide ? null : ["on fresh names " + f4(G.v[mi][1]) + " · really " + f4(G.v[mi][2]), C.text, "600 12px " + C.mono],
        [wide ? "each point: the average over 200 test sets of " + big(n) + " names, each picking a winner from the first M candidates" : "mean of 200 test sets of " + big(n) + " names", C.muted, "11.5px " + C.mono]
      ], 14, py + ph + 56, 19);
      ro.textContent = "n = " + n + " test names · with " + G.Ms[mi] + " candidates the winner looks better by " + f4(G.v[mi][0]) + ", is better on fresh names by " + f4(G.v[mi][1]) + ", and really better by " + f4(G.v[mi][2]) + " (means over 200 test sets)";
    }
    draw();
    return { redraw: draw };
  });
  /* ================================================================== 6. a test set that was seen */
  Fig.register("ms-leak", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, D = null, memo = {};
    var S = { mix: 0, fr: 0.8, split: "entries", seed: 20 };
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "mix") { S.mix = ctl.get("mix"); draw(); } else if (n === "fr") { S.fr = ctl.get("fr"); draw(); } else if (n === "split") { S.split = ctl.get("split"); draw(); } else if (n === "action:again") { S.seed += 1; draw(); }
    });
    function sync() { quiet = true; setRange(root, ctl, "mix", Math.round(S.mix * 100) / 100); setRange(root, ctl, "fr", Math.round(S.fr * 100) / 100); setSeg(root, "split", S.split, ctl); quiet = false; }
    function go(t, ms) { if (t.split !== undefined) { S.split = t.split; delete t.split; } tw = moveState(S, t, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); }
    function split() {
      var fr = Math.round(S.fr * 100) / 100, key = S.split + fr + ":" + S.seed;
      if (!memo[key]) {
        var r = rng(6007 * S.seed + Math.round(fr * 100) + (S.split === "entries" ? 0 : 1)), n = D.words.length, train = [], test = [], i, byName = {}, names = [];
        if (S.split === "entries") { var perm = shuffle(n, r), ntr = Math.round(fr * n); for (i = 0; i < n; i++) (i < ntr ? train : test).push(perm[i]); }
        else { for (i = 0; i < n; i++) { var w = D.words[i]; if (!byName[w]) { byName[w] = []; names.push(w); } byName[w].push(i); } var pm = shuffle(names.length, r), cut = Math.round(fr * names.length); for (i = 0; i < names.length; i++) { var ents = byName[names[pm[i]]]; for (var q = 0; q < ents.length; q++) (i < cut ? train : test).push(ents[q]); } }
        var inTrain = {}, ct = {}; train.forEach(function (e) { var w2 = D.words[e]; inTrain[w2] = true; ct[w2] = (ct[w2] || 0) + 1; });
        var T = tableOf(D, train, 0.01), st = subset(D, test), ls = lossesOn(T, st), bits = new Float64Array(test.length), cnt = st.cnt, cc = new Float64Array(test.length), leaked = new Uint8Array(test.length), nl = 0, len = new Float64Array(test.length);
        for (i = 0; i < test.length; i++) { bits[i] = ls[i] * cnt[i]; var w3 = D.words[test[i]]; cc[i] = ct[w3] || 0; leaked[i] = inTrain[w3] ? 1 : 0; nl += leaked[i]; len[i] = w3.length; }
        memo[key] = { bits: bits, cnt: cnt, cc: cc, leaked: leaked, share: nl / test.length, ntrain: train.length, ntest: test.length, len: len };
      }
      return memo[key];
    }
    function losses(Sp, mix) { var out = new Float64Array(Sp.ntest), i, p; for (i = 0; i < Sp.ntest; i++) { p = mix * Sp.cc[i] / Sp.ntrain + (1 - mix) * Math.pow(2, -Sp.bits[i]); out[i] = -Math.log2(p) / Sp.cnt[i]; } return out; }
    Fig.stepper(root, [
      "The names file has 32,033 entries but only 29,494 distinct names: 2,539 occur twice (<i>emma</i> and <i>olivia</i> among them). A random 80/20 split puts 12.7% of the test entries in the training part too (red). The model here counts letter pairs and cannot memorise a name: its loss on the red names, 3.560, equals that on the blue ones, 3.562.",
      "Give the model a memory: with probability 0.5 it repeats a training name, otherwise it spells a name with the table. On the red names its loss falls to 2.43 bits per letter; on the blue ones it rises to 3.71, since half its probability is reserved for names that are not there. The average a benchmark with this overlap reports, 3.545, is <b>better</b> than the plain table's 3.561, though the model is worse on every name it has not seen. The clean-only average, 3.707, shows it.",
      "More training data means more overlap. With 95% of the names for training, 15.3% of the test entries are seen, and the reported average (3.515) moves further from the clean one (3.708).",
      "Splitting by distinct name, so that all copies of a name go to the same side, removes the overlap: no test name is in training, and the reported and clean averages coincide at 3.701. That is the repair when the data is yours. For a web-scale corpus, finding the overlap is the harder part, and a shared run of consecutive words (up to 13, as in the GPT-3 paper) is one way to flag it."
    ], function (i) {
      if (i === 0) go({ split: "entries", mix: 0, fr: 0.8 }, 500); else if (i === 1) go({ split: "entries", mix: 0.5, fr: 0.8 }, 800); else if (i === 2) go({ split: "entries", mix: 0.5, fr: 0.95 }, 800); else go({ split: "distinct", mix: 0.5, fr: 0.8 }, 800);
    }, { hold: 9500 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 580 : 450; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return; if (!D) { getData(root, function (d) { D = d; draw(); }); return; }
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, Sp = split(), L = losses(Sp, S.mix), px = 16, pw = W - 32, py = 54, ph = wide ? H0 - 168 : H0 - 200, lo = 1, hi = 8, bins = 70, cl = new Float64Array(bins), cd = new Float64Array(bins), nCl = 0, nLk = 0, sCl = 0, sLk = 0, k;
      ctx.clearRect(0, 0, W, H0);
      title(ctx, C, "loss of each test name (bits per letter): names also in training (red), names not in training (blue)", 14, 22, "seen (red) and clean (blue) test names");
      for (i = 0; i < Sp.ntest; i++) { k = Math.floor((L[i] - lo) / (hi - lo) * bins); if (k < 0) k = 0; if (k >= bins) k = bins - 1; if (Sp.leaked[i]) { cd[k]++; nLk++; sLk += L[i]; } else { cl[k]++; nCl++; sCl += L[i]; } }
      var all = (sCl + sLk) / Sp.ntest, clean = nCl ? sCl / nCl : NaN, lk = nLk ? sLk / nLk : NaN, gm = 0, X = function (v) { return px + (v - lo) / (hi - lo) * pw; };
      var dn = new Float64Array(bins), tn = new Float64Array(bins); for (k = 0; k < bins; k++) { dn[k] = cd[k]; tn[k] = cl[k] + cd[k]; gm = Math.max(gm, tn[k]); } gm *= 1.05; var bw = pw / bins;
      for (k = 0; k < bins; k++) { var hc = cl[k] / gm * ph, hd = cd[k] / gm * ph; ctx.fillStyle = Fig.alpha(C.accent3, 0.78); ctx.fillRect(px + k * bw + 0.5, py + ph - hc, Math.max(1, bw - 1), hc); ctx.fillStyle = Fig.alpha(C.danger, 0.85); ctx.fillRect(px + k * bw + 0.5, py + ph - hc - hd, Math.max(1, bw - 1), hd); }
      ctx.strokeStyle = C.line2; ctx.beginPath(); ctx.moveTo(px, py + ph); ctx.lineTo(px + pw, py + ph); ctx.stroke(); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "center"; for (i = 1; i <= 8; i++) ctx.fillText(String(i), X(i), py + ph + 14);
      ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText("bits per letter of the name under the model", px + pw / 2, py + ph + 32);
      vline(ctx, X(all), py, py + ph, C.accent2, [5, 3], 2.4); if (nCl) vline(ctx, X(clean), py, py + ph, C.accent, null, 2.4);
      ctx.font = "600 11px " + C.mono; ctx.textAlign = X(all) > X(clean) || !nCl ? "left" : "right"; ctx.fillStyle = C.accent2; ctx.fillText("all test names", X(all) + (X(all) > X(clean) || !nCl ? 6 : -6), py + 12); ctx.textAlign = X(clean) >= X(all) ? "left" : "right"; ctx.fillStyle = C.accent; if (nCl && Math.abs(X(clean) - X(all)) > 70) ctx.fillText("clean names only", X(clean) + (X(clean) >= X(all) ? 6 : -6), py + 28);
      ctx.textAlign = "left"; lines(ctx, [
        [wide ? "test names also in the training part: " + pc(Sp.share) + "   (" + big(Sp.ntest) + " test, " + big(Sp.ntrain) + " training)" : "also in training: " + pc(Sp.share) + " of " + big(Sp.ntest), C.text, "600 12px " + C.mono],
        [wide ? "reported (all test names) " + f3(all) + "   ·   clean names only " + (nCl ? f3(clean) : "n/a") + "   ·   seen names only " + (nLk ? f3(lk) : "n/a") : "all " + f3(all) + " · clean " + (nCl ? f3(clean) : "n/a") + " · seen " + (nLk ? f3(lk) : "n/a"), C.text2, "12px " + C.mono],
        [wide ? "the reported number is " + (nCl && nLk ? (clean - all >= 0 ? f3(clean - all) + " bits better than the clean one" : f3(all - clean) + " bits worse than the clean one") : "equal to the clean one") : (nCl && nLk ? "reported − clean: " + sg3(all - clean) : "no overlap"), Math.abs(clean - all) > 0.05 ? C.danger : C.muted, "11.5px " + C.mono],
        !wide ? ["model: " + pc(S.mix, 0) + " memorised names", C.muted, "11.5px " + C.mono] : null
      ], 14, py + ph + 56, 19);
      ro.textContent = (S.split === "entries" ? "random split of the 32,033 entries" : "split by distinct name") + " · " + pc(S.fr, 0) + " for training · model memorises " + pc(S.mix, 0) + " · test names also in training " + pc(Sp.share) + " · loss on all test names " + f3(all) + ", clean names " + (nCl ? f3(clean) : "n/a") + ", seen names " + (nLk ? f3(lk) : "n/a");
    }
    draw();
    return { redraw: draw };
  });
})();
