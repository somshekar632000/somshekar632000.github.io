/* Figures for "Basics: Space with Many Dimensions".
 * Figures 1, 2 and 4 are exact mathematics (random vectors drawn in the browser, with the exact formula drawn on top).
 * Figures 3 and 5 also use the real data: 29,494 distinct English names (Karpathy's makemore, MIT licence) as vectors of letter-pair counts. */
(function () {
  "use strict";
  var Fig = window.Fig, cache = {};

  /* ---------------------------------------------------------------- helpers */
  function fetchText(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error(url + " " + r.status); return r.text(); }); }
  function failed(root, e) { var s = root.querySelector(".fig-stage"); if (s) s.innerHTML = '<p style="padding:16px;color:var(--danger)">Could not load data: ' + Fig.esc(e.message) + "</p>"; }
  function setRange(root, ctl, name, v) {
    var el = root.querySelector('input[data-param="' + name + '"]'); if (!el) return;
    el.value = v; ctl.values[name] = parseFloat(el.value);
  }
  function setOut(root, name, txt) { var el = root.querySelector('input[data-param="' + name + '"]'); if (el) { var o = el.parentElement.querySelector("output"); if (o) o.textContent = txt; } }
  function setSeg(root, param, v, ctl) {
    root.querySelectorAll('.seg[data-param="' + param + '"] button').forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-value") === v); });
    if (ctl) ctl.values[param] = v;
  }
  function lgamma(x) {
    if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
    var c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    x -= 1; var a = c[0], t = x + 7.5, i; for (i = 1; i < 9; i++) a += c[i] / (x + i);
    return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
  }
  function dOf(u) { return Math.max(1, Math.round(Math.pow(10, u))); }
  function seedOf(d, k) { return ((d * 2654435761 + (k || 0) * 40503) >>> 0) || 1; }
  function sci(x) { if (x === 0) return "0"; if (x >= 0.001 && x < 1000) return x.toPrecision(3).replace(/\.?0+$/, ""); var e = Math.floor(Math.log(x) / Math.LN10), m = x / Math.pow(10, e); return m.toFixed(1) + "e" + e; }
  function tag(ctx, C, txt, x, y, col, align) {
    var w = ctx.measureText(txt).width, x0 = align === "right" ? x - w : align === "center" ? x - w / 2 : x;
    ctx.fillStyle = Fig.alpha(C.bg, 0.9); ctx.fillRect(x0 - 3, y - 11, w + 6, 15);
    ctx.fillStyle = col; ctx.textAlign = "left"; ctx.fillText(txt, x0, y);
  }
  // bars of a histogram. dens: array of heights; box: {x, y, w, h}; ymax: height that fills the box
  function bars(ctx, box, dens, ymax, col) {
    var n = dens.length, bw = box.w / n, i;
    ctx.fillStyle = col;
    for (i = 0; i < n; i++) { var h = Math.min(1, dens[i] / ymax) * box.h; if (h > 0.4) ctx.fillRect(box.x + i * bw + 0.5, box.y + box.h - h, Math.max(1, bw - 1), h); }
  }
  function axis(ctx, C, box, x0, x1, ticks, label, fmt) {
    ctx.strokeStyle = C.line2; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(box.x, box.y + box.h + 0.5); ctx.lineTo(box.x + box.w, box.y + box.h + 0.5); ctx.stroke();
    ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "center";
    ticks.forEach(function (t) { var x = box.x + (t - x0) / (x1 - x0) * box.w; ctx.beginPath(); ctx.moveTo(x, box.y + box.h); ctx.lineTo(x, box.y + box.h + 4); ctx.stroke(); ctx.fillText(fmt ? fmt(t) : String(t), x, box.y + box.h + 16); });
    if (label) { ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText(label, box.x + box.w / 2, box.y + box.h + 31); }
  }
  function title(ctx, C, txt, x, y) { ctx.fillStyle = C.text; ctx.font = "600 13.5px " + C.head; ctx.textAlign = "left"; ctx.fillText(txt, x, y); }

  /* exact statistics of the length of a standard Gaussian vector in d dimensions (a chi distribution) */
  function lenMean(d) { return Math.exp(0.5 * Math.LN2 + lgamma((d + 1) / 2) - lgamma(d / 2)); }
  function lenSd(d) { var m = lenMean(d); return Math.sqrt(Math.max(d - m * m, 0)); }

  /* ================================================================== 1. the length of a random vector */
  Fig.register("hd-length", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, quiet = false, memo = {};
    var S = { u: 0 };
    var ctl = Fig.bind(root, function (n) { if (quiet) return; if (n === "u") { S.u = ctl.get("u"); setOut(root, "u", String(dOf(S.u))); draw(); } });
    function goD(d) { S.u = Math.log(d) / Math.LN10; quiet = true; setRange(root, ctl, "u", S.u.toFixed(3)); quiet = false; setOut(root, "u", String(d)); draw(); }
    function sample(d) {
      if (!memo[d]) {
        var n = Math.max(300, Math.min(2500, Math.floor(1.5e6 / d))), r = Fig.rng(seedOf(d)), out = new Float32Array(n), i, j, s, z, sd = Math.sqrt(d);
        for (i = 0; i < n; i++) { s = 0; for (j = 0; j < d; j++) { z = r.normal(); s += z * z; } out[i] = Math.sqrt(s) / sd; }
        memo[d] = out;
      }
      return memo[d];
    }
    Fig.stepper(root, [
      "A <b>random vector</b> here means each entry is drawn independently from a bell curve with mean 0 and variance 1 (the <b>Gaussian</b>, defined in the text above). The figure draws many of them and plots each one's length divided by \\(\\sqrt{d}\\). With \\(d = 1\\) the vector is a single number and its length is just its size without the sign: lengths pile up near 0 and spread widely. Exact mean 0.80, standard deviation 0.60.",
      "With \\(d = 2\\) the length is the hypotenuse of a random right triangle. Very short vectors have become rarer, since a plane has little room near its centre. Exact mean 1.25, which is 0.89 of \\(\\sqrt{2}\\).",
      "\\(d = 10\\). The lengths now cluster around \\(\\sqrt{10} = 3.16\\) (the exact mean is 3.08). The spread of 0.70 is still the same size in absolute terms, but on a length of 3, it is 23% of it.",
      "\\(d = 100\\). Mean length 9.98, standard deviation 0.71. The standard deviation has not grown, while the length has: the spread is 7% of the length. Vectors that point in every direction have almost exactly the same length.",
      "\\(d = 1{,}000\\): length \\(31.6 \\pm 0.7\\), a spread of 2.2%. The curve is a spike, and the sampled bars sit on it.",
      "\\(d = 4{,}096\\), the width of a typical language model's vectors: length \\(64.0 \\pm 0.7\\), a spread of 1.1%. Every random vector in this space lies on a thin shell of radius 64 around the origin.",
      "Look at the plot on the right. The spread of the length stays near \\(1/\\sqrt{2} = 0.71\\) however large \\(d\\) gets, while the length itself grows like \\(\\sqrt{d}\\). Their ratio, the relative spread, therefore shrinks like \\(0.71/\\sqrt{d}\\). The dashed line is that formula."
    ], function (i) { goD([1, 2, 10, 100, 1000, 4096, 4096][i]); }, { hold: 6500 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 660 : 380; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, d = dOf(S.u), i;
      ctx.clearRect(0, 0, W, H0);
      var sd = Math.sqrt(d), m = lenMean(d), s = lenSd(d);
      var hb = wide ? { x: 40, y: 78, w: W * 0.56 - 50, h: H0 - 142 } : { x: 34, y: 78, w: W - 52, h: 220 };
      title(ctx, C, "length of a random vector ÷ √d, for d = " + d.toLocaleString(), 16, 24);
      var L = sample(d), nb = 50, cnt = new Array(nb).fill(0), bw = 2 / nb;
      for (i = 0; i < L.length; i++) { var b = Math.floor(L[i] / bw); if (b >= 0 && b < nb) cnt[b]++; }
      var dens = cnt.map(function (c) { return c / (L.length * bw); });
      function curve(rho) { var r = rho * sd; if (r <= 0) return 0; return sd * Math.exp((1 - d / 2) * Math.LN2 + (d - 1) * Math.log(r) - r * r / 2 - lgamma(d / 2)); }
      var cvals = [], cmax = 0; for (i = 0; i <= 400; i++) { var v = curve(i / 200); cvals.push(v); if (v > cmax) cmax = v; }
      var ymax = Math.max(cmax, Math.max.apply(null, dens)) * 1.12;
      bars(ctx, hb, dens, ymax, Fig.alpha(C.accent3, 0.55));
      ctx.strokeStyle = C.danger; ctx.lineWidth = 2; ctx.beginPath();
      for (i = 0; i <= 400; i++) { var x = hb.x + i / 400 * hb.w, y = hb.y + hb.h - Math.min(1, cvals[i] / ymax) * hb.h; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke(); ctx.lineWidth = 1;
      axis(ctx, C, hb, 0, 2, [0, 0.5, 1, 1.5, 2], "length of the vector ÷ √d  (1 means exactly √d)", function (t) { return t.toFixed(1); });
      ctx.setLineDash([4, 4]); ctx.strokeStyle = C.muted; ctx.beginPath(); ctx.moveTo(hb.x + hb.w / 2, hb.y); ctx.lineTo(hb.x + hb.w / 2, hb.y + hb.h); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = "12px " + C.mono; ctx.fillStyle = C.text2; ctx.textAlign = "left";
      ctx.fillText("exact mean length " + m.toFixed(2) + "  (√d = " + sd.toFixed(2) + ")", 16, 44); ctx.fillText("exact std deviation " + s.toFixed(2) + "  = " + (100 * s / m).toFixed(1) + "% of the length", 16, 62);
      var lgx = hb.x + hb.w * 0.72; ctx.fillStyle = Fig.alpha(C.accent3, 0.55); ctx.fillRect(lgx, hb.y + 6, 12, 10); ctx.fillStyle = C.text2; ctx.font = "11px " + C.mono; ctx.fillText("sampled", lgx + 17, hb.y + 15);
      ctx.strokeStyle = C.danger; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(lgx, hb.y + 28); ctx.lineTo(lgx + 12, hb.y + 28); ctx.stroke(); ctx.lineWidth = 1; ctx.fillText("exact", lgx + 17, hb.y + 32);
      // right panel: the relative spread against d, on log axes
      var pb = wide ? { x: W * 0.56 + 40, y: 78, w: W * 0.44 - 60, h: H0 - 142 } : { x: 44, y: 392, w: W - 62, h: 190 };
      title(ctx, C, "spread ÷ length, as d grows", pb.x - 24, wide ? 24 : pb.y - 30);
      var xl0 = 0, xl1 = 4, yl0 = -2.2, yl1 = 0.2;      // log10 d from 1 to 10,000; log10 of the relative spread
      function px(dd) { return pb.x + (Math.log(dd) / Math.LN10 - xl0) / (xl1 - xl0) * pb.w; }
      function py(v) { return pb.y + pb.h - (Math.log(v) / Math.LN10 - yl0) / (yl1 - yl0) * pb.h; }
      ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "right";
      [1, 0.1, 0.01].forEach(function (v) { var y = py(v); ctx.beginPath(); ctx.moveTo(pb.x, y); ctx.lineTo(pb.x + pb.w, y); ctx.stroke(); ctx.fillText(v === 1 ? "100%" : (v * 100) + "%", pb.x - 5, y + 4); });
      ctx.textAlign = "center"; [1, 10, 100, 1000, 10000].forEach(function (dd) { var x = px(dd); ctx.beginPath(); ctx.moveTo(x, pb.y); ctx.lineTo(x, pb.y + pb.h); ctx.stroke(); ctx.fillText(dd >= 1000 ? (dd / 1000) + "k" : String(dd), x, pb.y + pb.h + 15); });
      ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText("dimension d", pb.x + pb.w / 2, pb.y + pb.h + 31);
      ctx.strokeStyle = C.accent; ctx.lineWidth = 2.2; ctx.beginPath(); var first = true;
      for (i = 0; i <= 120; i++) { var dd = Math.pow(10, i / 30), rs = lenSd(dd) / lenMean(dd); if (dd < 1) continue; if (first) { ctx.moveTo(px(dd), py(rs)); first = false; } else ctx.lineTo(px(dd), py(rs)); } ctx.stroke(); ctx.lineWidth = 1;
      ctx.setLineDash([5, 4]); ctx.strokeStyle = C.muted; ctx.beginPath(); ctx.moveTo(px(1), py(0.7071)); ctx.lineTo(px(10000), py(0.7071 / 100)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.textAlign = "left"; ctx.fillText("0.71 / √d", px(60), py(0.7071 / Math.sqrt(60)) - 10);
      ctx.fillStyle = C.danger; ctx.beginPath(); ctx.arc(px(d), py(s / m), 6, 0, 7); ctx.fill();
      ro.textContent = "d = " + d + " · exact mean length " + m.toFixed(3) + " (√d = " + sd.toFixed(3) + "), exact standard deviation " + s.toFixed(3) + ", relative spread " + (100 * s / m).toFixed(2) + "% · " + L.length + " sampled vectors";
    }
    quiet = true; setRange(root, ctl, "u", 0); quiet = false; setOut(root, "u", "1");
    return { redraw: draw };
  });

  /* ================================================================== 2. the angle between two random vectors */
  Fig.register("hd-angle", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, quiet = false, memo = {}, gram = {}, timer = null;
    var S = { u: 0 };
    var ctl = Fig.bind(root, function (n) { if (quiet) return; if (n === "u") { S.u = ctl.get("u"); setOut(root, "u", String(dOf(S.u))); draw(); scheduleGram(); } });
    function goD(d) { S.u = Math.log(d) / Math.LN10; quiet = true; setRange(root, ctl, "u", S.u.toFixed(3)); quiet = false; setOut(root, "u", String(d)); draw(); scheduleGram(); }
    function sample(d) {
      if (!memo[d]) {
        var n = Math.max(400, Math.min(3000, Math.floor(1.2e6 / d))), r = Fig.rng(seedOf(d, 7)), out = new Float32Array(n), i, j, a, b, dt, na, nb;
        for (i = 0; i < n; i++) { dt = 0; na = 0; nb = 0; for (j = 0; j < d; j++) { a = r.normal(); b = r.normal(); dt += a * b; na += a * a; nb += b * b; } out[i] = Math.acos(Math.max(-1, Math.min(1, dt / Math.sqrt(na * nb)))) * 180 / Math.PI; }
        memo[d] = out;
      }
      return memo[d];
    }
    function maxCos(d) {      // 200 random unit vectors, all 19,900 pairs: the largest |cosine|
      if (gram[d] === undefined) {
        var n = 200, r = Fig.rng(seedOf(d, 99)), X = new Float32Array(n * d), i, j, k, s, best = 0;
        for (i = 0; i < n; i++) { s = 0; for (j = 0; j < d; j++) { X[i * d + j] = r.normal(); s += X[i * d + j] * X[i * d + j]; } s = 1 / Math.sqrt(s); for (j = 0; j < d; j++) X[i * d + j] *= s; }
        for (i = 0; i < n; i++) for (k = i + 1; k < n; k++) { var dt = 0, a = i * d, b = k * d; for (j = 0; j < d; j++) dt += X[a + j] * X[b + j]; if (Math.abs(dt) > best) best = Math.abs(dt); }
        gram[d] = best;
      }
      return gram[d];
    }
    function scheduleGram() { clearTimeout(timer); var d = dOf(S.u); if (gram[d] !== undefined || d < 2) return; timer = setTimeout(function () { maxCos(d); draw(); }, 140); }
    Fig.stepper(root, [
      "Draw two random vectors and measure the angle between them. With \\(d = 1\\) a vector is one number, so the angle between two of them can only be 0° (same sign) or 180° (opposite signs), each half the time.",
      "\\(d = 2\\). Now every angle between 0° and 180° is equally likely: the histogram is flat. A pair within 5° of perpendicular is rare, about 6% of pairs.",
      "\\(d = 3\\). The middle begins to win: the red curve is \\(\\sin\\theta\\), because there is more room around the equator than near a pole. About 9% of pairs are within 5° of perpendicular. (In three dimensions the cosine of the angle is exactly uniform between \\(-1\\) and 1.)",
      "\\(d = 10\\). Angles now spread 90° ± 19° (one standard deviation). About 20% of pairs are within 5° of perpendicular.",
      "\\(d = 100\\): 90° ± 5.8°. The cosine's standard deviation is \\(1/\\sqrt{100} = 0.1\\). About 61% of pairs are within 5° of a right angle.",
      "\\(d = 1{,}000\\): 90° ± 1.8°, and about 99% of pairs are within 5° of perpendicular. Two random vectors in this space are, to a very good approximation, at right angles.",
      "\\(d = 4{,}096\\): 90° ± 0.9°. Among 200 random vectors, all 19,900 pairs, the most parallel pair has a cosine of only about 0.06. The rule behind it all: the cosine of two random vectors has a spread of \\(1/\\sqrt{d}\\)."
    ], function (i) { goD([1, 2, 3, 10, 100, 1000, 4096][i]); }, { hold: 6500 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 470 : 400; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, d = dOf(S.u), i;
      ctx.clearRect(0, 0, W, H0);
      var wide = W >= 700, nL = wide ? 3 : 5, hb = { x: 28, y: 50, w: W - 48, h: H0 - 100 - nL * 19 };
      title(ctx, C, "angle between two random vectors, d = " + d.toLocaleString(), 16, 24);
      var A = sample(d), nb = 120, bw = 180 / nb, cnt = new Array(nb).fill(0), s = 0, s2 = 0, near = 0;
      for (i = 0; i < A.length; i++) { var b = Math.min(nb - 1, Math.floor(A[i] / bw)); cnt[b]++; s += A[i]; s2 += A[i] * A[i]; if (Math.abs(A[i] - 90) < 5) near++; }
      var mean = s / A.length, sd = Math.sqrt(Math.max(s2 / A.length - mean * mean, 0)), dens = cnt.map(function (c) { return c / (A.length * bw); });
      var cvals = [], cmax = 0, logc = d >= 2 ? lgamma(d / 2) - 0.5 * Math.log(Math.PI) - lgamma((d - 1) / 2) : 0;
      if (d >= 2) for (i = 0; i <= 360; i++) { var th = (i / 360) * Math.PI, v = Math.exp(logc + (d - 2) * Math.log(Math.max(Math.sin(th), 1e-300))) * Math.PI / 180; cvals.push(v); if (v > cmax) cmax = v; }
      var ymax = Math.max(cmax, Math.max.apply(null, dens)) * 1.1;
      bars(ctx, hb, dens, ymax, Fig.alpha(C.accent3, 0.55));
      if (d >= 2) { ctx.strokeStyle = C.danger; ctx.lineWidth = 2; ctx.beginPath(); for (i = 0; i <= 360; i++) { var x = hb.x + i / 360 * hb.w, y = hb.y + hb.h - Math.min(1, cvals[i] / ymax) * hb.h; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke(); ctx.lineWidth = 1; }
      axis(ctx, C, hb, 0, 180, [0, 45, 90, 135, 180], "angle between the two vectors (degrees)", function (t) { return t + "°"; });
      ctx.setLineDash([4, 4]); ctx.strokeStyle = C.muted; ctx.beginPath(); ctx.moveTo(hb.x + hb.w / 2, hb.y); ctx.lineTo(hb.x + hb.w / 2, hb.y + hb.h); ctx.stroke(); ctx.setLineDash([]);
      var ty = hb.y + hb.h + 52; ctx.font = "12px " + C.mono; ctx.textAlign = "left";
      var sdTxt = "±" + sd.toFixed(sd < 10 ? 1 : 0) + "°", cosTxt = d >= 2 ? (1 / Math.sqrt(d)).toFixed(3) : "1", nearTxt = (100 * near / A.length).toFixed(1) + "%";
      var mc = d >= 2 ? gram[d] : undefined;
      var mcTxt = d < 2 ? "(200 vectors need at least 2 dimensions)" : mc === undefined ? "largest |cosine| of 200 random vectors: computing…" : (wide ? "200 vectors, 19,900 pairs: largest |cosine| = " : "largest |cos| of 200 vectors: ") + mc.toFixed(3) + " (" + (Math.acos(mc) * 180 / Math.PI).toFixed(1) + "°)";
      var rows = wide ? ["sampled pairs: spread " + sdTxt + "  ·  cosine spread 1/√d = " + cosTxt, "within 5° of perpendicular: " + nearTxt + " of the " + A.length + " pairs", mcTxt]
                      : ["sampled pairs: spread " + sdTxt, "cosine spread 1/√d = " + cosTxt, "within 5° of perpendicular: " + nearTxt, "(of " + A.length + " sampled pairs)", mcTxt];
      rows.forEach(function (t, k) { ctx.fillStyle = k === rows.length - 1 ? C.text : C.text2; ctx.fillText(t, 16, ty + k * 19); });
      ro.textContent = "d = " + d + " · " + A.length + " random pairs · angle " + mean.toFixed(1) + "° ± " + sd.toFixed(2) + "° · within 5° of perpendicular " + (100 * near / A.length).toFixed(1) + "%" + (mc !== undefined && d >= 2 ? " · largest |cosine| of 200 vectors " + mc.toFixed(3) : "");
    }
    quiet = true; setRange(root, ctl, "u", 0); quiet = false; setOut(root, "u", "1");
    return { redraw: draw };
  });

  /* ================================================================== 3. distances: all roughly equal for random points, not for real names */
  function loadNames() {
    if (!cache.names) cache.names = fetchText("/assets/data/names.txt").then(function (t) {
      var list = Array.from(new Set(t.split(/\s+/).filter(Boolean))).sort(), V = [], code = {};
      "abcdefghijklmnopqrstuvwxyz".split("").forEach(function (c, k) { code[c] = k + 1; });
      list.forEach(function (w) {
        var s = [0], m = {}, k;
        for (k = 0; k < w.length; k++) s.push(code[w.charAt(k)] || 0);
        s.push(0);
        for (k = 0; k + 1 < s.length; k++) { var p = s[k] * 27 + s[k + 1]; m[p] = (m[p] || 0) + 1; }
        var keys = Object.keys(m).map(Number), cnt = keys.map(function (p) { return m[p]; }), sq = 0; cnt.forEach(function (c) { sq += c * c; });
        V.push({ keys: keys, cnt: cnt, sq: sq });
      });
      var idx = {}; list.forEach(function (w, i) { idx[w] = i; });
      return { list: list, V: V, idx: idx, N: list.length };
    });
    return cache.names;
  }
  function denseOf(v) { var q = new Float32Array(729), k; for (k = 0; k < v.keys.length; k++) q[v.keys[k]] = v.cnt[k]; return q; }
  function dotWith(q, v) { var s = 0, k; for (k = 0; k < v.keys.length; k++) s += q[v.keys[k]] * v.cnt[k]; return s; }

  Fig.register("hd-dist", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), input = root.querySelector("input.nc-text"), cv = null, quiet = false, memo = {}, D = null;
    var S = { u: 0.3, mode: "rand" };
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "u") { S.u = ctl.get("u"); setOut(root, "u", String(dOf(S.u))); draw(); }
      else if (n === "mode") { S.mode = ctl.get("mode"); if (S.mode === "names") ensure().then(draw); else draw(); }
    });
    input.addEventListener("input", function () { if (S.mode === "names") draw(); });
    function ensure() { return loadNames().then(function (d) { D = d; }).catch(function (e) { failed(root, e); }); }
    function setMode(m) { S.mode = m; quiet = true; setSeg(root, "mode", m, ctl); quiet = false; }
    function goD(d, mode) { setMode(mode || "rand"); if (d) { S.u = Math.log(d) / Math.LN10; quiet = true; setRange(root, ctl, "u", S.u.toFixed(3)); quiet = false; setOut(root, "u", String(d)); } if (S.mode === "names") { input.value = "emma"; ensure().then(draw); } else draw(); }
    function randomDist(d) {      // distances from one random point to 400 others
      if (!memo[d]) {
        var r = Fig.rng(seedOf(d, 5)), n = 400, q = new Float32Array(d), i, j, s, z, out = new Float32Array(n);
        for (j = 0; j < d; j++) q[j] = r.normal();
        for (i = 0; i < n; i++) { s = 0; for (j = 0; j < d; j++) { z = q[j] - r.normal(); s += z * z; } out[i] = Math.sqrt(s); }
        memo[d] = out;
      }
      return memo[d];
    }
    function nameDist(word) {
      if (!D || !(word in D.idx)) return null;
      var key = "n" + word; if (memo[key]) return memo[key];
      var qi = D.idx[word], qv = D.V[qi], q = denseOf(qv), out = [], names = [], i;
      for (i = 0; i < D.N; i++) { if (i === qi) continue; var c = D.V[i]; out.push(Math.sqrt(Math.max(qv.sq + c.sq - 2 * dotWith(q, c), 0))); names.push(D.list[i]); }
      return (memo[key] = { d: Float32Array.from(out), names: names });
    }
    Fig.stepper(root, [
      "Pick one random point and measure its distance to 400 other random points (every entry drawn from the same bell curve). With \\(d = 2\\), distances vary enormously: some other point is almost on top of the first, and the farthest is dozens of times farther. The axis shows each distance divided by the median.",
      "\\(d = 10\\). The distances bunch up. The farthest point is now only about 3 times as far as the nearest.",
      "\\(d = 100\\): the farthest point is about 1.4 times as far as the nearest.",
      "\\(d = 1{,}000\\): the farthest is about 1.1 to 1.2 times as far as the nearest, and the histogram is a narrow band.",
      "\\(d = 4{,}096\\): a ratio of about 1.05. Among 400 random points, the nearest is barely nearer than the farthest, so \"nearest neighbour\" carries almost no information. Beyer and colleagues proved that this happens for a broad class of distributions, not just this one.",
      "Now the real data: every one of the 29,494 distinct names as a vector of 729 letter-pair counts, and the distances from <i>emma</i> to all the others. The nearest, <i>ema</i>, is at 1.00, the median name at 3.46, the farthest at 4.69. So the nearest is 0.29 of the median distance and the farthest 4.7 times the nearest. As many random points (29,493) in the same 729 dimensions give 0.89 and 1.2. Real data is not random: it has clusters and real neighbours, which is why nearest-neighbour search works in practice at all. The tail is thin (the heights here are on a log scale, with red marks at the nearest names), but it is there. Try another name in the box."
    ], function (i) { if (i < 5) goD([2, 10, 100, 1000, 4096][i], "rand"); else goD(0, "names"); }, { hold: 7000 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 420 : 380; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, i, dist, label, nameList = null;
      ctx.clearRect(0, 0, W, H0);
      var d = dOf(S.u);
      if (S.mode === "names") {
        if (!D) { ctx.fillStyle = C.muted; ctx.font = "13px " + C.mono; ctx.fillText("loading…", 20, 30); return; }
        var w = input.value.trim().toLowerCase(), r = nameDist(w);
        if (!r) { ctx.fillStyle = C.muted; ctx.font = "13px " + C.mono; ctx.fillText("type a name that is in the data, for example emma", 20, 30); ro.textContent = ""; return; }
        dist = r.d; nameList = r.names; label = "distance from “" + w + "” to the other " + dist.length.toLocaleString() + " names (729-dimensional vectors)";
      } else { dist = randomDist(d); label = "distance from one random point to " + dist.length + " others, d = " + d.toLocaleString(); }
      var sorted = Array.from(dist).sort(function (a, b) { return a - b; }), mn = sorted[0], md = sorted[Math.floor(sorted.length / 2)], mx = sorted[sorted.length - 1];
      var hb = { x: 28, y: 50, w: W - 48, h: H0 - 168 }, nb = 80, xmax = 3.2, bw = xmax / nb, cnt = new Array(nb).fill(0);
      title(ctx, C, label, 16, 24);
      for (i = 0; i < dist.length; i++) { var b = Math.floor(dist[i] / md / bw); if (b >= 0 && b < nb) cnt[b]++; }
      var isNames = S.mode === "names", hv = isNames ? cnt.map(function (c) { return Math.log(1 + c); }) : cnt;
      bars(ctx, hb, hv, Math.max.apply(null, hv) * 1.1, Fig.alpha(isNames ? C.accent : C.accent3, 0.7));
      axis(ctx, C, hb, 0, xmax, [0, 0.5, 1, 1.5, 2, 2.5, 3], "distance ÷ the median distance" + (isNames ? (W < 600 ? "  (log-scale bars)" : "   (bar heights on a log scale: even one name shows)") : ""), function (t) { return t.toFixed(1); });
      if (isNames) {
        var near = Array.from(dist.keys()).sort(function (a, b) { return dist[a] - dist[b]; }).slice(0, 6);
        near.forEach(function (ix, k) { var x = hb.x + dist[ix] / md / xmax * hb.w; ctx.fillStyle = C.danger; ctx.beginPath(); ctx.moveTo(x, hb.y + hb.h - 1); ctx.lineTo(x - 5, hb.y + hb.h - 13); ctx.lineTo(x + 5, hb.y + hb.h - 13); ctx.closePath(); ctx.fill(); if (k < 3) { ctx.font = "11px " + C.mono; ctx.textAlign = "center"; ctx.fillText(nameList[ix], x + (k === 1 ? 14 : 0), hb.y + hb.h - 18 - (k === 1 ? 14 : k === 2 ? 28 : 0)); } });
        ctx.textAlign = "left";
      }
      ctx.setLineDash([4, 4]); ctx.strokeStyle = C.muted; var xm = hb.x + hb.w / xmax; ctx.beginPath(); ctx.moveTo(xm, hb.y); ctx.lineTo(xm, hb.y + hb.h); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = "12px " + C.mono; ctx.textAlign = "left"; ctx.fillStyle = C.text;
      var nearName = nameList ? " (" + nameList[dist.indexOf(mn)] + ")" : "";
      ctx.fillText("nearest " + mn.toFixed(2) + nearName + "   median " + md.toFixed(2), 16, H0 - 62); ctx.fillText("farthest " + mx.toFixed(2) + "   nearest ÷ median = " + (mn / md).toFixed(2), 16, H0 - 42);
      ctx.fillStyle = C.accent; ctx.font = "600 12.5px " + C.mono; ctx.fillText("farthest ÷ nearest = " + (mx / mn).toFixed(2), 16, H0 - 20);
      ro.textContent = label + " · nearest " + mn.toFixed(3) + (nameList ? " (" + nameList[dist.indexOf(mn)] + ")" : "") + ", median " + md.toFixed(3) + ", farthest " + mx.toFixed(3) + " · farthest ÷ nearest " + (mx / mn).toFixed(3);
    }
    quiet = true; setRange(root, ctl, "u", S.u.toFixed(3)); quiet = false; setOut(root, "u", String(dOf(S.u)));
    ensure();
    return { redraw: draw };
  });

  /* ================================================================== 4. volume: the ball in the cube, and the thin shell */
  Fig.register("hd-volume", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, quiet = false, tw = null;
    var S = { d: 2 };
    var ctl = Fig.bind(root, function (n) { if (quiet) return; if (n === "d") { S.d = ctl.get("d"); draw(); } });
    function ballInCube(d) { return Math.exp((d / 2) * Math.log(Math.PI) - lgamma(d / 2 + 1) - d * Math.LN2); }
    function goD(d) { quiet = true; setRange(root, ctl, "d", d); setOut(root, "d", String(d)); quiet = false; if (tw) tw.cancel(); var from = S.d; tw = Fig.tween(700, function (t) { S.d = t >= 1 ? d : Fig.lerp(from, d, Fig.ease(t)); draw(); }); }
    Fig.stepper(root, [
      "Put a ball of radius 1 in the smallest cube that holds it, a cube with sides of length 2. In 2 dimensions, the circle covers \\(\\pi/4 = 78.5\\%\\) of the square. The four corners are empty.",
      "In 3 dimensions the ball covers 52.4% of the cube. The corners are 1.73 from the centre (\\(\\sqrt{3}\\)), while the faces are only 1 away.",
      "\\(d = 10\\): the ball covers 0.25% of the cube, one part in 400. The corners are \\(\\sqrt{10} = 3.2\\) times as far from the centre as the faces. Nearly all of the cube is in its corners.",
      "\\(d = 20\\): \\(2.5 \\times 10^{-8}\\). If you picked points at random in the cube, you would need about forty million tries to land one in the ball.",
      "\\(d = 100\\): \\(1.9 \\times 10^{-70}\\). The ball is still a ball, still touching every face, and it takes up essentially none of the cube.",
      "The right-hand plot asks a second question: how much of the ball's own volume lies in its outer 10% (the shell between radius 0.9 and 1)? It is \\(1 - 0.9^d\\): 19% in 2 dimensions, 65% at \\(d = 10\\), 99.997% at \\(d = 100\\). In high dimensions almost every point of a ball is near its surface, and the same is true of a cube and its faces.",
      "The two facts are one fact. Shrinking by 10% in every direction shrinks the volume by a factor of \\(0.9^d\\), which in 100 dimensions is \\(2.7 \\times 10^{-5}\\). The volume is where the radius is largest, and in high dimensions there is a great deal of volume at large radius."
    ], function (i) { goD([2, 3, 10, 20, 100, 100, 100][i]); }, { hold: 6500 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 690 : 400; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, d = S.d, dr = Math.round(d);
      ctx.clearRect(0, 0, W, H0);
      var pa = wide ? { x: 62, y: 56, w: W * 0.45 - 60, h: H0 - 168 } : { x: 62, y: 56, w: W - 84, h: 220 };
      var pb = wide ? { x: W * 0.52 + 36, y: 56, w: W * 0.48 - 56, h: H0 - 168 } : { x: 62, y: 374, w: W - 84, h: 190 };
      function drawPanel(box, ttl, yfun, ylo, yhi, ticks, ylab, col, markLabel) {
        title(ctx, C, ttl, box.x - 46, box.y - 28);
        ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "right";
        ticks.forEach(function (t) { var y = box.y + box.h - (t - ylo) / (yhi - ylo) * box.h; ctx.beginPath(); ctx.moveTo(box.x, y); ctx.lineTo(box.x + box.w, y); ctx.stroke(); ctx.fillText(ylab(t), box.x - 5, y + 4); });
        ctx.textAlign = "center"; [0, 20, 40, 60, 80, 100].forEach(function (dd) { var x = box.x + dd / 100 * box.w; ctx.beginPath(); ctx.moveTo(x, box.y + box.h); ctx.lineTo(x, box.y + box.h + 4); ctx.strokeStyle = C.line2; ctx.stroke(); ctx.fillText(String(dd), x, box.y + box.h + 16); });
        ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText("dimension d", box.x + box.w / 2, box.y + box.h + 31);
        ctx.strokeStyle = col; ctx.lineWidth = 2.4; ctx.beginPath();
        for (i = 1; i <= 100; i++) { var x = box.x + i / 100 * box.w, y = box.y + box.h - (Math.max(ylo, Math.min(yhi, yfun(i))) - ylo) / (yhi - ylo) * box.h; if (i === 1) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke(); ctx.lineWidth = 1;
        var mx = box.x + Math.max(1, d) / 100 * box.w, my = box.y + box.h - (Math.max(ylo, Math.min(yhi, yfun(d))) - ylo) / (yhi - ylo) * box.h;
        ctx.setLineDash([3, 4]); ctx.strokeStyle = Fig.alpha(C.danger, 0.6); ctx.beginPath(); ctx.moveTo(mx, box.y + box.h); ctx.lineTo(mx, my); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = C.danger; ctx.beginPath(); ctx.arc(mx, my, 6, 0, 7); ctx.fill();
        ctx.font = "600 12.5px " + C.mono; tag(ctx, C, markLabel, Math.min(mx + 12, box.x + box.w - 120), Math.max(box.y + 16, Math.min(my - 12, box.y + box.h - 8)), C.danger, "left");
      }
      var lg = function (dd) { return Math.log(ballInCube(dd)) / Math.LN10; };
      drawPanel(pa, "share of the cube that the ball fills", lg, -72, 0, [0, -20, -40, -60], function (t) { return t === 0 ? "100%" : "1e" + t; }, C.accent3, sci(ballInCube(d < 1 ? 1 : d)));
      drawPanel(pb, "share of the ball in its outer 10%", function (dd) { return 1 - Math.pow(0.9, dd); }, 0, 1, [0, 0.25, 0.5, 0.75, 1], function (t) { return Math.round(t * 100) + "%"; }, C.accent, (100 * (1 - Math.pow(0.9, d))).toFixed(d < 20 ? 1 : 3) + "%");
      // numbers
      var ty = wide ? H0 - 34 : pb.y + pb.h + 52; ctx.font = "12px " + C.mono; ctx.textAlign = "left"; ctx.fillStyle = C.text;
      var sh = (100 * (1 - Math.pow(0.9, dr))).toFixed(dr < 20 ? 1 : 4) + "%";
      if (wide) { ctx.fillText("d = " + dr + ":   ball ÷ cube = " + sci(ballInCube(dr)) + "   outer-10% share = " + sh, 16, ty); ctx.fillText("distance to a corner √d = " + Math.sqrt(dr).toFixed(2) + "   (to a face: 1)", 16, ty + 20); }
      else { ctx.fillText("d = " + dr + ":   ball ÷ cube = " + sci(ballInCube(dr)), 16, ty); ctx.fillText("outer-10% share = " + sh, 16, ty + 19); ctx.fillText("corner distance √d = " + Math.sqrt(dr).toFixed(2) + " (face: 1)", 16, ty + 38); }
      ro.textContent = "d = " + dr + " · the unit ball fills " + sci(ballInCube(dr)) + " of the cube [-1, 1]^d · distance from centre to a corner " + Math.sqrt(dr).toFixed(3) + " · share of the ball's volume with radius above 0.9: " + (100 * (1 - Math.pow(0.9, dr))).toFixed(4) + "%";
    }
    quiet = true; setRange(root, ctl, "d", 2); quiet = false;
    return { redraw: draw };
  });

  /* ================================================================== 5. random projection of the real name vectors */
  var KS = [4, 8, 16, 32, 64, 128, 256];
  Fig.register("hd-project", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), input = root.querySelector("input.nc-text"), cv = null, D = null, quiet = false, projMemo = {}, trueMemo = {}, pairs = null, timer = null;
    var S = { ki: 3, seed: 1, query: "emma" };
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "ki") { S.ki = Math.round(ctl.get("ki")); setOut(root, "ki", String(KS[S.ki])); schedule(); }
      else if (n === "action:again") { S.seed++; schedule(); }
    });
    input.addEventListener("input", function () { S.query = input.value.trim().toLowerCase(); schedule(); });
    function schedule() { clearTimeout(timer); timer = setTimeout(draw, 60); }
    function ensure() { return loadNames().then(function (d) { D = d; pairs = makePairs(); }).catch(function (e) { failed(root, e); }); }
    function makePairs() {      // half random pairs, half pairs that start with the same two letters
      var r = Fig.rng(4242), out = [], byTwo = {}, i;
      D.list.forEach(function (w, k) { if (w.length >= 2) { var key = w.slice(0, 2); (byTwo[key] = byTwo[key] || []).push(k); } });
      for (i = 0; i < 140; i++) { var a = Math.floor(r() * D.N), b = Math.floor(r() * D.N); if (a !== b) out.push([a, b]); }
      for (i = 0; i < 140; i++) { var a2 = Math.floor(r() * D.N), grp = byTwo[D.list[a2].slice(0, 2)]; if (grp && grp.length > 1) { var b2 = grp[Math.floor(r() * grp.length)]; if (b2 !== a2) out.push([a2, b2]); } }
      return out;
    }
    function trueCos(a, b) { var qa = denseOf(D.V[a]); return dotWith(qa, D.V[b]) / Math.sqrt(D.V[a].sq * D.V[b].sq); }
    function project(k, seed) {
      var key = k + "_" + seed; if (projMemo[key]) return projMemo[key];
      var r = Fig.rng(seedOf(k, seed + 1000)), R = new Float32Array(729 * k), i, j, c = 1 / Math.sqrt(k);
      for (i = 0; i < R.length; i++) R[i] = r() < 0.5 ? -c : c;
      var P = new Float32Array(D.N * k), inv = new Float32Array(D.N);
      for (i = 0; i < D.N; i++) {
        var v = D.V[i], base = i * k, kk, s = 0;
        for (kk = 0; kk < v.keys.length; kk++) { var rb = v.keys[kk] * k, ct = v.cnt[kk]; for (j = 0; j < k; j++) P[base + j] += ct * R[rb + j]; }
        for (j = 0; j < k; j++) s += P[base + j] * P[base + j]; inv[i] = s > 0 ? 1 / Math.sqrt(s) : 0;
      }
      projMemo = {}; return (projMemo[key] = { P: P, inv: inv, k: k });
    }
    function pcos(pr, a, b) { var k = pr.k, s = 0, j; for (j = 0; j < k; j++) s += pr.P[a * k + j] * pr.P[b * k + j]; return s * pr.inv[a] * pr.inv[b]; }
    function trueTop(qi) {
      var key = "q" + qi; if (trueMemo[key]) return trueMemo[key];
      var q = denseOf(D.V[qi]), c = new Float32Array(D.N), i; for (i = 0; i < D.N; i++) c[i] = i === qi ? -9 : dotWith(q, D.V[i]) / Math.sqrt(D.V[qi].sq * D.V[i].sq);
      var order = Array.from(c.keys()).sort(function (a, b) { return c[b] - c[a] || a - b; });
      return (trueMemo[key] = { c: c, top: order.slice(0, 8) });
    }
    if (!pairs) ensure().then(function () { draw(); });
    var tc = {};
    Fig.stepper(root, [
      "Every name is a vector with 729 entries (a count for each letter pair), almost all of them 0. A <b>random projection</b> replaces it with a much shorter vector, with no learning at all. Draw \\(k\\) random directions whose entries are \\(+1\\) or \\(-1\\) (divided by \\(\\sqrt{k}\\)). The new vector's \\(j\\)-th entry is the dot product of the old vector with the \\(j\\)-th random direction. Here \\(k = 32\\) instead of 729.",
      "The left plot compares the cosine similarity of 280 pairs of names before (across) and after (up) the projection. A perfect projection would put every dot on the diagonal. With \\(k = 256\\) they hug it: the dashed lines mark one typical error, \\(\\pm 1/\\sqrt{256} = \\pm 0.06\\).",
      "\\(k = 64\\) is an 11-fold shortening. The error grows to \\(\\pm 1/\\sqrt{64} = \\pm 0.125\\), visible as a thicker band, yet the picture is the same. The lists show the 8 nearest names to <i>emma</i> before (by true cosine) and after (by projected cosine): most of the names are the same. The button draws a fresh set of random directions.",
      "\\(k = 32\\): the band is \\(\\pm 0.18\\). In the Python run below, across 20 different random projections, <i>ema</i> was always still the nearest name to <i>emma</i>, out of 29,493 others. A vector 23 times shorter keeps the neighbour.",
      "\\(k = 8\\): the band is \\(\\pm 0.35\\), as wide as most of the cosines being compared. Over the same 20 projections, <i>ema</i> stayed first in only 2, with a median rank of 22. Somewhere between 8 and 32, the projection stops being able to resolve the neighbours.",
      "The Johnson-Lindenstrauss lemma says a good \\(k\\) exists that depends on the number of points \\(n\\) and the accepted error \\(\\epsilon\\), and not on the original dimension. The proved bound is conservative: 29,494 names at \\(\\epsilon = 0.1\\) needs \\(k \\geq 8{,}821\\). In practice the error is about \\(1/\\sqrt{k}\\) (error 0.1 needs \\(k \\approx 100\\) for a typical pair), which is what you see here."
    ], function (i) { quiet = true; var ki = [3, 6, 4, 3, 1, 3][i]; S.ki = ki; setRange(root, ctl, "ki", ki); quiet = false; setOut(root, "ki", String(KS[ki])); schedule(); }, { hold: 7500 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 790 : 420; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i;
      ctx.clearRect(0, 0, W, H0);
      if (!D) { ctx.fillStyle = C.muted; ctx.font = "13px " + C.mono; ctx.fillText("loading 29,494 names…", 20, 30); return; }
      var k = KS[S.ki], pr = project(k, S.seed), band = 1 / Math.sqrt(k);
      var sc = wide ? { x: 52, y: 52, w: Math.min(W * 0.46, 380) - 30, h: H0 - 110 } : { x: 46, y: 52, w: W - 70, h: 300 };
      title(ctx, C, "280 pairs of names: cosine before and after", sc.x - 36, sc.y - 28);
      var y0 = -1, y1 = 1.1;
      function X(v) { return sc.x + v * sc.w; }
      function Y(v) { return sc.y + sc.h - (v - y0) / (y1 - y0) * sc.h; }
      ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "right";
      [-1, -0.5, 0, 0.5, 1].forEach(function (t) { ctx.beginPath(); ctx.moveTo(sc.x, Y(t)); ctx.lineTo(sc.x + sc.w, Y(t)); ctx.stroke(); ctx.fillText(t.toFixed(1), sc.x - 5, Y(t) + 4); });
      ctx.textAlign = "center"; [0, 0.25, 0.5, 0.75, 1].forEach(function (t) { ctx.beginPath(); ctx.moveTo(X(t), sc.y); ctx.lineTo(X(t), sc.y + sc.h); ctx.stroke(); ctx.fillText(t.toFixed(2), X(t), sc.y + sc.h + 15); });
      ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText("true cosine (729 dimensions)", sc.x + sc.w / 2, sc.y + sc.h + 31);
      ctx.save(); ctx.translate(14, sc.y + sc.h / 2); ctx.rotate(-Math.PI / 2); ctx.fillText("cosine after projecting to " + k, 0, 0); ctx.restore();
      ctx.strokeStyle = C.muted; ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(1), Y(1)); ctx.stroke();
      ctx.setLineDash([4, 4]); ctx.strokeStyle = C.danger; [band, -band].forEach(function (o) { ctx.beginPath(); ctx.moveTo(X(0), Y(o)); ctx.lineTo(X(1), Y(1 + o)); ctx.stroke(); }); ctx.setLineDash([]);
      var errs = 0, nerr = 0;
      for (i = 0; i < pairs.length; i++) {
        var a = pairs[i][0], b = pairs[i][1], key = a + "_" + b, t = tc[key] === undefined ? (tc[key] = trueCos(a, b)) : tc[key], p = pcos(pr, a, b);
        errs += (p - t) * (p - t); nerr++;
        ctx.fillStyle = Fig.alpha(C.accent3, 0.55); ctx.beginPath(); ctx.arc(X(t), Y(Math.max(y0, Math.min(y1, p))), 3.2, 0, 7); ctx.fill();
      }
      var rms = Math.sqrt(errs / nerr); ctx.font = "12px " + C.mono; ctx.textAlign = "left"; ctx.fillStyle = C.text;
      ctx.fillText("typical error " + rms.toFixed(3) + "   (1/√k = " + band.toFixed(3) + ")", sc.x, sc.y + sc.h + 52);
      // right (or below): the nearest names before and after
      var lx = wide ? sc.x + sc.w + 50 : 16, ly = wide ? 52 : sc.y + sc.h + 112, qi = D.idx[S.query];
      if (qi === undefined) { ctx.fillStyle = C.muted; ctx.font = "13px " + C.mono; ctx.fillText("type a name that is in the data", lx, ly); ro.textContent = ""; return; }
      var tt = trueTop(qi), cpro = new Float32Array(D.N);
      for (i = 0; i < D.N; i++) cpro[i] = i === qi ? -9 : pcos(pr, i, qi);
      var order = Array.from(cpro.keys()).sort(function (a, b) { return cpro[b] - cpro[a] || a - b; }), ptop = order.slice(0, 8), pset = {}, tset = {};
      ptop.forEach(function (n) { pset[n] = 1; }); tt.top.forEach(function (n) { tset[n] = 1; });
      title(ctx, C, "the 8 nearest names to “" + S.query + "”", lx, ly - 24);
      var colw = wide ? Math.min(150, (W - lx - 20) / 2) : (W - 40) / 2;
      ctx.font = "11px " + C.mono; ctx.fillStyle = C.muted; ctx.fillText("before (729 numbers)", lx, ly); ctx.fillText("after (" + k + " numbers)", lx + colw, ly);
      for (i = 0; i < 8; i++) {
        var nt = tt.top[i], np = ptop[i], yy = ly + 24 + i * 24;
        ctx.font = "14px " + C.body; ctx.fillStyle = pset[nt] ? C.text : C.danger; ctx.fillText(D.list[nt], lx, yy);
        ctx.fillStyle = tset[np] ? C.text : C.danger; ctx.fillText(D.list[np], lx + colw, yy);
      }
      var shared = ptop.filter(function (n) { return tset[n]; }).length, rank = 1 + order.indexOf(tt.top[0]);
      ctx.font = "12px " + C.mono; ctx.fillStyle = C.text2; ctx.fillText("shared: " + shared + " of 8   (red = not shared)", lx, ly + 24 + 8 * 24 + 8);
      ctx.fillText("the true nearest, “" + D.list[tt.top[0]] + "”, now ranks " + rank, lx, ly + 24 + 8 * 24 + 28);
      ro.textContent = "k = " + k + " random ±1 directions (seed " + S.seed + ") · typical cosine error " + rms.toFixed(3) + " (1/√k = " + band.toFixed(3) + ") · nearest to “" + S.query + "” before: " + tt.top.map(function (n) { return D.list[n]; }).join(", ") + " · after: " + ptop.map(function (n) { return D.list[n]; }).join(", ");
    }
    quiet = true; setRange(root, ctl, "ki", S.ki); quiet = false; setOut(root, "ki", String(KS[S.ki]));
    return { redraw: draw };
  });
})();
