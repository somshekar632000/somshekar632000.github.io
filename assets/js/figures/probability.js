/* Figures for "Basics: Probability".
 * Narrated figures: each has a list of steps (Back / Next / Play) and then free exploration.
 * Data: 32,033 English names (Karpathy's makemore, MIT licence) and 28,425 Kannada words from FLORES-200 (CC BY-SA 4.0). */
(function () {
  "use strict";
  var Fig = window.Fig;
  var cache = {};
  function corpus(key) {
    var url = key === "kannada" ? "/assets/data/kannada-words.txt" : "/assets/data/names.txt";
    if (!cache[key]) cache[key] = fetch(url).then(function (r) { if (!r.ok) throw new Error(url + " " + r.status); return r.text(); }).then(function (t) {
      var words = t.split(/\s+/).filter(Boolean), set = {};
      words.forEach(function (w) { Array.from(w).forEach(function (c) { set[c] = 1; }); });
      var chars = ["."].concat(Object.keys(set).sort()), V = chars.length, stoi = {};
      chars.forEach(function (c, k) { stoi[c] = k; });
      var N = new Float64Array(V * V), R = new Float64Array(V), T = 0;
      words.forEach(function (w) {
        var s = [0]; Array.from(w).forEach(function (c) { s.push(stoi[c]); }); s.push(0);
        for (var i = 0; i + 1 < s.length; i++) { N[s[i] * V + s[i + 1]]++; R[s[i]]++; T++; }
      });
      return { key: key, words: words, chars: chars, V: V, stoi: stoi, N: N, R: R, T: T };
    });
    return cache[key];
  }
  function failed(root, e) { var s = root.querySelector(".fig-stage"); if (s) s.innerHTML = '<p style="padding:16px;color:var(--danger)">Could not load data: ' + Fig.esc(e.message) + "</p>"; }
  function show(c) { return c === "." ? "end" : c; }
  function showA(c) { return c === "." ? "start" : c; }
  function hue(k, n) { return "hsl(" + Math.round((200 + k * 360 / n) % 360) + ",62%,56%)"; }
  function pct(p, d) { return (100 * p).toFixed(d === undefined ? 1 : d) + "%"; }
  function sci(p) { return p === 0 ? "0" : p >= 0.001 ? p.toPrecision(3) : p.toExponential(2); }

  /* ================================================================== 1. what a probability is: coin flips */
  Fig.register("pb-coin", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout");
    var RUNS = 20, NMAX = 10000, p = 0.5, seed = 1, runs = [], flips = null, cv = null;
    var view = { n: 1, runs: 1, band: 0, marks: 0 }, from = null, to = null, tw = null;
    var TARGET = [{ n: 1, runs: 1, band: 0, marks: 0 }, { n: 10, runs: 1, band: 0, marks: 0 }, { n: 1000, runs: 1, band: 0, marks: 0 },
                  { n: 10000, runs: RUNS, band: 1, marks: 0 }, { n: 10000, runs: RUNS, band: 1, marks: 1 }];
    function simulate() {
      var r = Fig.rng(seed * 7919 + Math.round(p * 1000)); runs = [];
      flips = new Uint8Array(NMAX);
      for (var k = 0; k < RUNS; k++) {
        var cum = new Int32Array(NMAX + 1);
        for (var n = 1; n <= NMAX; n++) { var h = r() < p ? 1 : 0; if (k === 0) flips[n - 1] = h; cum[n] = cum[n - 1] + h; }
        runs.push(cum);
      }
    }
    var ctl = Fig.bind(root, function (name) {
      if (name === "p") { p = ctl.get("p"); simulate(); draw(); }
      else if (name === "action:again") { seed++; simulate(); draw(); }
    });
    p = ctl.get("p"); simulate();
    cv = Fig.canvas(canvas, 320, function () { draw(); });
    function setTarget(i) {
      from = { n: view.n, runs: view.runs, band: view.band, marks: view.marks }; to = TARGET[i];
      if (tw) tw.cancel();
      tw = Fig.tween(1400, function (t) {
        var e = Fig.ease(t);
        view.n = Math.exp(Fig.lerp(Math.log(from.n), Math.log(to.n), e));
        view.runs = Fig.lerp(from.runs, to.runs, e); view.band = Fig.lerp(from.band, to.band, e); view.marks = Fig.lerp(from.marks, to.marks, e);
        draw();
      });
    }
    var steps = Fig.stepper(root, [
      "Flip a fair coin once. It lands <b>heads</b>. The fraction of heads so far is 1 out of 1: <b>100%</b>. One flip, and the data already claim the coin is rigged.",
      "Flip it 10 times. The fraction of heads jumps around: each new flip moves it by a lot, because each flip is a big share of all the flips so far.",
      "Keep going to 1,000 flips. The fraction calms down and settles near <b>50%</b>. This long-run fraction is what we mean by \"the probability of heads is 0.5\".",
      "Repeat the whole experiment 20 times. Every run wanders at first and settles later. The shaded band is one standard deviation, \\(\\sqrt{p(1-p)/n}\\): how far a typical run still is from 0.5 after \\(n\\) flips.",
      "The band shrinks like \\(1/\\sqrt{n}\\): to halve the error you need <b>four times</b> as many flips. The same law applies to every average you will ever estimate from data, including how well a model fits: four times the data, half the noise."
    ], function (i) { setTarget(i); });
    function X(n) { var l = 46, r = cv.w - 14; return l + (r - l) * Math.log10(Math.max(1, n)) / 4; }
    function draw() {
      if (!cv || !runs.length) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H = cv.h, top = 56, bot = H - 30;
      function Y(f) { return bot - (bot - top) * f; }
      ctx.clearRect(0, 0, W, H);
      // the flips themselves, as a strip of coins (most recent 40 of run 0)
      var nShow = Math.max(1, Math.round(view.n)), k0 = Math.max(0, nShow - 40), cx = 46;
      ctx.font = "11px " + C.mono; ctx.fillStyle = C.muted; ctx.fillText(nShow > 40 ? "last 40 flips" : "flips", 4, 24);
      for (var k = k0; k < nShow; k++) {
        var hd = flips[k] === 1;
        ctx.fillStyle = hd ? C.accent2 : Fig.alpha(C.accent3, 0.85); ctx.beginPath(); ctx.arc(cx + 7, 20, 7, 0, 7); ctx.fill();
        ctx.fillStyle = C.page; ctx.font = "bold 9px " + C.mono; ctx.textAlign = "center"; ctx.fillText(hd ? "H" : "T", cx + 7, 23); ctx.textAlign = "left";
        cx += 17; if (cx > W - 20) break;
      }
      // axes
      ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(46, top); ctx.lineTo(46, bot); ctx.lineTo(W - 14, bot); ctx.stroke();
      ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono;
      [0, 0.25, 0.5, 0.75, 1].forEach(function (f) { ctx.fillText(Math.round(f * 100) + "%", 6, Y(f) + 4); });
      [1, 10, 100, 1000, 10000].forEach(function (n) { ctx.fillText(n.toLocaleString(), X(n) - 8, bot + 14); });
      ctx.fillText("number of flips (log scale)", W - 190, H - 2);
      ctx.strokeStyle = Fig.alpha(C.text, 0.5); ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(46, Y(p)); ctx.lineTo(W - 14, Y(p)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = C.text; ctx.fillText("true probability " + p.toFixed(2), W - 160, Y(p) - 6);
      // standard-deviation band
      if (view.band > 0.01) {
        ctx.fillStyle = Fig.alpha(C.accent, 0.13 * view.band); ctx.beginPath();
        for (var n = 1; n <= view.n; n *= 1.05) { var s = Math.sqrt(p * (1 - p) / n); ctx.lineTo(X(n), Y(Math.min(1, p + s))); }
        for (n = view.n; n >= 1; n /= 1.05) { s = Math.sqrt(p * (1 - p) / n); ctx.lineTo(X(n), Y(Math.max(0, p - s))); }
        ctx.closePath(); ctx.fill();
      }
      // runs
      var R = Math.max(1, Math.round(view.runs));
      for (var r = R - 1; r >= 0; r--) {
        var cum = runs[r], alpha = r === 0 ? 1 : Math.min(1, view.runs - r) * 0.45;
        if (alpha <= 0) continue;
        ctx.strokeStyle = r === 0 ? C.accent2 : Fig.alpha(C.accent3, alpha); ctx.lineWidth = r === 0 ? 2.2 : 1.2; ctx.beginPath();
        var last = Math.min(NMAX, Math.round(view.n)), started = false;
        for (var m = 1; m <= last; m = m < 50 ? m + 1 : Math.ceil(m * 1.02)) { var x = X(m), y = Y(cum[m] / m); if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y); }
        ctx.lineTo(X(last), Y(cum[last] / last)); ctx.stroke(); ctx.lineWidth = 1;
      }
      var lastN = Math.min(NMAX, Math.round(view.n)), f0 = runs[0][lastN] / lastN;
      ctx.fillStyle = C.accent2; ctx.beginPath(); ctx.arc(X(lastN), Y(f0), 4.5, 0, 7); ctx.fill();
      // markers of the standard deviation at 10, 100, 1000, 10000
      if (view.marks > 0.01) {
        ctx.globalAlpha = view.marks; ctx.font = "11px " + C.mono;
        [10, 100, 1000, 10000].forEach(function (n) {
          var s = Math.sqrt(p * (1 - p) / n); ctx.strokeStyle = C.accent; ctx.beginPath(); ctx.moveTo(X(n), Y(p - s)); ctx.lineTo(X(n), Y(p + s)); ctx.stroke();
          ctx.fillStyle = C.accent; ctx.fillText("±" + s.toFixed(3), X(n) - (n === 10000 ? 46 : 18), Y(Math.min(0.98, p + s)) - 6);
        });
        ctx.globalAlpha = 1;
      }
      // spread across runs, measured
      var sum = 0, sq = 0; for (r = 0; r < RUNS; r++) { var f = runs[r][lastN] / lastN; sum += f; sq += f * f; }
      var mean = sum / RUNS, sd = Math.sqrt(Math.max(0, sq / RUNS - mean * mean));
      ro.textContent = "after " + lastN.toLocaleString() + " flip" + (lastN > 1 ? "s" : "") + ": run 1 shows " + pct(f0) + " heads" + (R > 1 ? " · across 20 runs the fraction varies by ±" + sd.toFixed(3) + " (theory: ±" + Math.sqrt(p * (1 - p) / lastN).toFixed(3) + ")" : "");
    }
    draw();
    return { redraw: draw };
  });

  /* ================================================================== 2. a distribution is a stick of length 1 */
  Fig.register("pb-stick", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), sel = root.querySelector("select");
    var C0 = null, row = null, cv = null, st = 0, mix = { bar: 1, prob: 0, stick: 0, dart: 0, many: 0 }, tw = null, darts = [], R = Fig.rng(5);
    var TARGET = [{ bar: 1, prob: 0, stick: 0, dart: 0, many: 0 }, { bar: 1, prob: 1, stick: 0, dart: 0, many: 0 }, { bar: 1, prob: 1, stick: 1, dart: 0, many: 0 },
                  { bar: 1, prob: 1, stick: 1, dart: 1, many: 0 }, { bar: 1, prob: 1, stick: 1, dart: 1, many: 1 }];
    var ctl = Fig.bind(root, function (n) {
      if (n === "corpus") load(true);
      else if (n === "action:one") { animateTo({ bar: 1, prob: 1, stick: 1, dart: 1, many: 0 }); throwDarts(1); }
      else if (n === "action:clear") { darts = []; visibleDarts = 0; draw(); }
      else if (n === "action:many") { animateTo({ bar: 1, prob: 1, stick: 1, dart: 1, many: 1 }); throwDarts(1000); }
    });
    function load(reset) {
      corpus(ctl.get("corpus")).then(function (c) {
        C0 = c;
        var opts = c.chars.map(function (ch, i) { return [c.R[i], i]; }).filter(function (x) { return x[0] > 0; });
        sel.innerHTML = opts.map(function (x) { return '<option value="' + x[1] + '">' + Fig.esc(show(c.chars[x[1]])) + ' (' + x[0].toLocaleString() + ')</option>'; }).join("");
        var def = c.key === "kannada" ? c.stoi["\u0C95"] : c.stoi.q; sel.value = String(def);
        pickRow(); if (reset) darts = []; draw();
      }).catch(function (e) { failed(root, e); });
    }
    sel.addEventListener("change", function () { pickRow(); darts = []; draw(); });
    function pickRow() {
      var a = +sel.value, V = C0.V, items = [];
      for (var b = 0; b < V; b++) { var n = C0.N[a * V + b]; if (n) items.push({ b: b, n: n }); }
      items.sort(function (x, y) { return y.n - x.n; });
      var tot = C0.R[a], cum = 0; items.forEach(function (it) { it.p = it.n / tot; it.cum = cum; cum += it.p; });
      row = { a: a, items: items, tot: tot };
    }
    function throwDarts(k, at) {
      if (k === 1) { darts = [at === undefined ? R() : at]; visibleDarts = 1; dartFall = 0; Fig.tween(900, function (t) { dartFall = t; draw(); }); return; }
      var start = darts.length;
      for (var i = 0; i < k; i++) darts.push(R());
      Fig.tween(1600, function (t) { visibleDarts = start + Math.round(k * t); draw(); });
    }
    var dartFall = 1, visibleDarts = 0;
    function animateTo(target) {
      var from = {}; Object.keys(mix).forEach(function (k) { from[k] = mix[k]; });
      if (tw) tw.cancel();
      tw = Fig.tween(1100, function (t) { var e = Fig.ease(t); Object.keys(mix).forEach(function (k) { mix[k] = Fig.lerp(from[k], target[k], e); }); draw(); });
    }
    Fig.stepper(root, [
      "Take every time the letter <b>q</b> appears in the 32,033 names, and count what comes right after it. It is followed by <b>u</b> 206 times, by the end of the name 28 times, by <b>i</b> and <b>a</b> 13 times each, and by a few others now and then.",
      "Divide every count by the total, 272. The bars keep exactly the same shape; only the units change. Now they are <b>probabilities</b>: each is between 0 and 1, and together they add up to exactly 1.",
      "Lay the bars end to end. Because they add up to 1, they fill a stick of length exactly 1. <b>A probability distribution is a stick of length 1, cut into pieces</b>, one piece per possible outcome.",
      "To <b>sample</b> from it, drop a dart at a random point of the stick, every point equally likely. The dart lands in u's piece 75.7% of the time, because u's piece is 75.7% of the stick.",
      "Drop 1,000 darts. The share landing in each piece approaches the piece's length. This is exactly how a language model picks its next token: one random number, one stick."
    ], function (i) {
      st = i; animateTo(TARGET[i]);
      if (i === 3) throwDarts(1, 0.413);
      if (i === 4) { darts = []; visibleDarts = 0; throwDarts(1000); }
      if (i < 3) { darts = []; visibleDarts = 0; }
    });
    cv = Fig.canvas(canvas, 330, function () { draw(); });
    function draw() {
      if (!cv || !row) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H = cv.h, items = row.items, n = items.length;
      ctx.clearRect(0, 0, W, H);
      var bx0 = 50, bw = Math.min(46, (W - 70) / n - 6), gap = 6, base = 190, bh = 140, sx0 = 20, sw = W - 40, sy = 236, sh = 34;
      var maxN = items[0].n, maxP = items[0].p;
      // axis label morphs from counts to probabilities
      ctx.font = "11px " + C.mono; ctx.fillStyle = C.muted;
      ctx.globalAlpha = 1 - mix.stick;
      ctx.fillText(mix.prob < 0.5 ? "count after " + show(C0.chars[row.a]) : "probability after " + show(C0.chars[row.a]), bx0, 20);
      ctx.globalAlpha = 1;
      var nd = Math.min(darts.length, visibleDarts), hits = new Float64Array(n);
      for (var d = 0; d < nd; d++) { for (var k = 0; k < n; k++) if (darts[d] < items[k].cum + items[k].p) { hits[k]++; break; } }
      items.forEach(function (it, k) {
        var col = hue(it.b, C0.V);
        var ax = bx0 + k * (bw + gap), ah = bh * it.n / maxN, ay = base - ah;                   // bar state
        var tx = sx0 + it.cum * sw, tw2 = Math.max(it.p * sw, 0.8), ty = sy;                      // stick state
        var s = mix.stick, x = Fig.lerp(ax, tx, s), w = Fig.lerp(bw, tw2, s), h = Fig.lerp(ah, sh, s), y = Fig.lerp(ay, ty, s);
        var lastHit = darts.length && st >= 3 && (darts[darts.length - 1] >= it.cum && darts[darts.length - 1] < it.cum + it.p);
        ctx.fillStyle = col; ctx.globalAlpha = lastHit && mix.dart > 0.5 && nd <= 1 ? 1 : 0.82; ctx.fillRect(x, y, w - (s < 0.5 ? 0 : 0.5), h); ctx.globalAlpha = 1;
        if (lastHit && mix.dart > 0.5 && nd <= 1) { ctx.strokeStyle = C.text; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h); ctx.lineWidth = 1; }
        ctx.fillStyle = C.text; ctx.font = "13px " + C.body; ctx.textAlign = "center";
        if (s < 0.5 || w > 18) ctx.fillText(show(C0.chars[it.b]), x + w / 2, s < 0.5 ? base + 16 : y + h / 2 + 5);
        ctx.font = "10.5px " + C.mono; ctx.fillStyle = C.muted;
        if (s < 0.5) ctx.fillText(mix.prob < 0.5 ? String(it.n) : it.p.toFixed(3), x + w / 2, y - 5);
        else if (w > 34) ctx.fillText(it.p.toFixed(3), x + w / 2, y - 5);
        // sampled frequencies under the stick
        if (mix.many > 0.01 && nd > 1) {
          var fh = 40 * (hits[k] / nd) / maxP, fy = sy + sh + 8;
          ctx.fillStyle = Fig.alpha(col, 0.9 * mix.many); ctx.fillRect(tx + tw2 * 0.15, fy, tw2 * 0.7, fh);
        }
        ctx.textAlign = "left";
      });
      if (mix.stick > 0.5) {
        ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText("0", sx0 - 4, sy + sh + 14); ctx.fillText("1", sx0 + sw - 4, sy + sh + 14);
      }
      // the dart
      if (mix.dart > 0.5 && darts.length) {
        if (nd <= 1) {
          var u = darts[darts.length - 1], dx = sx0 + u * sw, fall = Math.min(1, dartFall), dy = Fig.lerp(150, sy - 2, Fig.ease(fall));
          ctx.strokeStyle = C.text; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(dx, dy - 28); ctx.lineTo(dx, dy); ctx.stroke(); ctx.lineWidth = 1;
          ctx.fillStyle = C.text; ctx.beginPath(); ctx.moveTo(dx - 5, dy - 7); ctx.lineTo(dx + 5, dy - 7); ctx.lineTo(dx, dy + 1); ctx.fill();
          ctx.font = "12px " + C.mono; ctx.fillText("random number " + u.toFixed(3), Math.min(dx + 8, W - 170), dy - 18);
        } else {
          ctx.strokeStyle = Fig.alpha(C.text, 0.25);
          for (d = Math.max(0, nd - 300); d < nd; d++) { var xx = sx0 + darts[d] * sw; ctx.beginPath(); ctx.moveTo(xx, sy - 10); ctx.lineTo(xx, sy - 2); ctx.stroke(); }
        }
      }
      var a = row.a, top = row.items[0];
      if (nd > 1) {
        var worst = 0; items.forEach(function (it, k) { worst = Math.max(worst, Math.abs(hits[k] / nd - it.p)); });
        ro.textContent = nd.toLocaleString() + " darts · " + show(C0.chars[top.b]) + " got " + pct(hits[0] / nd) + " (its piece is " + pct(top.p) + ") · largest gap between a share and its piece: " + (100 * worst).toFixed(1) + " points";
      } else ro.textContent = "after " + show(C0.chars[a]) + ": " + row.tot.toLocaleString() + " occurrences, " + items.length + " different next symbols · most likely: " + show(C0.chars[top.b]) + " " + top.n.toLocaleString() + "/" + row.tot.toLocaleString() + " = " + top.p.toFixed(3);
    }
    load(true);
    return { redraw: draw };
  });

  /* ================================================================== 3. joint, marginal, conditional: the mosaic */
  Fig.register("pb-mosaic", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), selA = root.querySelector("select.pb-a"), selB = root.querySelector("select.pb-b");
    var D = null, cv = null, geo = null, tw = null;
    // view: cols (0..1 show column borders), color (0..1 pieces coloured by next letter), zoom (0..1 into column za), hi (0..1 highlight letter hb), gather (0..1)
    var view = { cols: 0, color: 0, zoom: 0, hi: 0, gather: 0 }, za = 0, hb = 0;
    corpus("names").then(function (c) {
      D = c; var V = c.V, T = c.T;
      D.pa = []; D.cumA = []; var cum = 0;
      for (var a = 0; a < V; a++) { D.pa.push(c.R[a] / T); D.cumA.push(cum); cum += c.R[a] / T; }
      D.pb = []; for (var b = 0; b < V; b++) { var s = 0; for (a = 0; a < V; a++) s += c.N[a * V + b]; D.pb.push(s / T); }
      D.cumB = []; for (a = 0; a < V; a++) { var cb = [], cc = 0; for (b = 0; b < V; b++) { cb.push(cc); cc += c.R[a] ? c.N[a * V + b] / c.R[a] : 0; } D.cumB.push(cb); }
      za = c.stoi.q; hb = c.stoi.u;
      selA.innerHTML = c.chars.map(function (ch, i) { return '<option value="' + i + '">' + Fig.esc(showA(ch)) + '</option>'; }).join("");
      selB.innerHTML = c.chars.map(function (ch, i) { return '<option value="' + i + '">' + Fig.esc(show(ch)) + '</option>'; }).join(""); selA.value = String(za); selB.value = String(hb);
      selA.addEventListener("change", function () { za = +selA.value; animateTo({ cols: 1, color: 1, zoom: 1, hi: 0, gather: 0 }); });
      selB.addEventListener("change", function () { hb = +selB.value; animateTo({ cols: 1, color: 1, zoom: 0, hi: 1, gather: 1 }); });
      draw();
    }).catch(function (e) { failed(root, e); });
    var TARGET = [{ cols: 0, color: 0, zoom: 0, hi: 0, gather: 0 }, { cols: 1, color: 0, zoom: 0, hi: 0, gather: 0 }, { cols: 1, color: 1, zoom: 0, hi: 0, gather: 0 },
                  { cols: 1, color: 1, zoom: 1, hi: 0, gather: 0 }, { cols: 1, color: 1, zoom: 0, hi: 1, gather: 0 }, { cols: 1, color: 1, zoom: 0, hi: 1, gather: 1 }];
    function animateTo(target) {
      var from = {}; Object.keys(view).forEach(function (k) { from[k] = view[k]; });
      if (tw) tw.cancel();
      tw = Fig.tween(1500, function (t) { var e = Fig.ease(t); Object.keys(view).forEach(function (k) { view[k] = Fig.lerp(from[k], target[k], e); }); draw(); });
    }
    Fig.stepper(root, [
      "The 32,033 names contain <b>228,146 pairs</b> of neighbouring symbols (counting the start and end of each name). Picture all of them as one square of area 1.",
      "Cut the square into columns, one per <b>first</b> symbol of the pair. A column's width is how often that symbol comes first: \\(P(\\text{first})\\). The start of a name takes 14.0%, a 14.9%, e 9.0%. The q column is a sliver: <b>0.12%</b>.",
      "Now cut each column by the <b>next</b> symbol. A piece's height inside its column is \\(P(\\text{next} \\mid \\text{first})\\), and its area is the <b>joint</b> probability \\(P(\\text{first}, \\text{next})\\) = width × height.",
      "<b>Conditioning</b> on \"the first letter is q\" means: throw away every pair outside q's column, and stretch what is left to fill the whole square again. Inside, u fills <b>75.7%</b> of the height: \\(P(\\text{u} \\mid \\text{q}) = 0.757\\).",
      "Now ask the reverse question: given that the next letter is <b>u</b>, how likely is it that the first one was q? Light up every u piece, in every column.",
      "Stack all the u pieces into one bar. q's piece is only <b>6.6%</b> of it, behind a, l, o and r. So \\(P(\\text{u} \\mid \\text{q}) = 0.757\\) but \\(P(\\text{q} \\mid \\text{u}) = 0.066\\). Reversing a condition changes the answer."
    ], function (i) {
      if (D) { za = D.stoi.q; hb = D.stoi.u; selA.value = String(za); selB.value = String(hb); }
      animateTo(TARGET[i]);
    });
    cv = Fig.canvas(canvas, function (w) { return w < 620 ? 520 : 400; }, function () { draw(); });
    canvas.addEventListener("click", function (e) {
      if (!geo || !D) return;
      var r = canvas.getBoundingClientRect(), x = (e.clientX - r.left - geo.x0) / geo.s;
      if (x < 0 || x > 1 || view.zoom > 0.5) { if (view.zoom > 0.5) animateTo({ cols: 1, color: 1, zoom: 0, hi: 0, gather: 0 }); return; }
      for (var a = 0; a < D.V; a++) if (x >= D.cumA[a] && x < D.cumA[a] + D.pa[a]) { za = a; selA.value = String(a); animateTo({ cols: 1, color: 1, zoom: 1, hi: 0, gather: 0 }); break; }
    });
    function draw() {
      if (!cv || !D) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H = cv.h, V = D.V, narrow = W < 620;
      ctx.clearRect(0, 0, W, H);
      var s = narrow ? Math.min(W - 40, 330) : Math.min(H - 50, W * 0.5), x0 = narrow ? 20 : 24, y0 = 26;
      geo = { x0: x0, y0: y0, s: s };
      var zx = D.cumA[za], zw = Math.max(D.pa[za], 1e-6);
      function MX(x) { return Fig.lerp(x, (x - zx) / zw, view.zoom); }
      ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, s, s); ctx.clip();
      var Pu = D.pb[hb];
      // gather target: a bar to the right of the square (or below it on narrow screens)
      var gx = narrow ? x0 : x0 + s + 70, gy = narrow ? y0 + s + 40 : y0, gw = narrow ? s : 46, gh = narrow ? 46 : s, gcum = 0;
      for (var a = 0; a < V; a++) {
        var cx = MX(D.cumA[a]), cw = MX(D.cumA[a] + D.pa[a]) - cx;
        if (cx > 1.02 || cx + cw < -0.02) continue;
        for (var b = 0; b < V; b++) {
          var p = D.R[a] ? D.N[a * V + b] / D.R[a] : 0;
          if (p <= 0) continue;
          var py = D.cumB[a][b], isHi = b === hb;
          var col = view.color > 0.02 ? hue(b, V) : C.accent3;
          var alpha = 0.85;
          if (view.hi > 0.01) alpha = isHi ? 0.95 : Fig.lerp(0.85, 0.12, view.hi);
          if (isHi && view.gather > 0.01) continue;            // drawn separately, outside the clip
          ctx.globalAlpha = view.color > 0.02 ? alpha : 0.75;
          ctx.fillStyle = view.color > 0.02 ? col : Fig.alpha(C.accent3, 0.75);
          ctx.fillRect(x0 + cx * s, y0 + py * s, Math.max(cw * s, 0.4), Math.max(p * s, 0.4));
        }
        if (view.cols > 0.01) { ctx.globalAlpha = view.cols; ctx.strokeStyle = C.page; ctx.lineWidth = cw * s > 3 ? 1.2 : 0.5; ctx.strokeRect(x0 + cx * s, y0, cw * s, s); ctx.lineWidth = 1; }
      }
      ctx.globalAlpha = 1; ctx.restore();
      ctx.strokeStyle = C.line2; ctx.strokeRect(x0, y0, s, s);
      // the highlighted pieces travelling to the gathered bar
      if (view.gather > 0.01 && view.hi > 0.01) {
        for (a = 0; a < V; a++) {
          var pj = D.N[a * V + hb] / D.T; if (!pj) continue;
          var sx = x0 + D.cumA[a] * s, sy = y0 + D.cumB[a][hb] * s, sW = D.pa[a] * s, sH = (D.R[a] ? D.N[a * V + hb] / D.R[a] : 0) * s;
          var frac = pj / Pu, tx, ty, tW, tH;
          if (narrow) { tx = gx + gcum * gw; ty = gy; tW = frac * gw; tH = gh; } else { tx = gx; ty = gy + gcum * gh; tW = gw; tH = frac * gh; }
          gcum += frac;
          var e = view.gather;
          ctx.fillStyle = a === D.stoi.q ? C.accent2 : Fig.alpha(hue(hb, V), 0.9);
          ctx.fillRect(Fig.lerp(sx, tx, e), Fig.lerp(sy, ty, e), Math.max(Fig.lerp(sW, tW, e), 0.6), Math.max(Fig.lerp(sH, tH, e), 0.6));
          if (e > 0.9 && frac > 0.045) {
            ctx.fillStyle = C.page; ctx.font = "10px " + C.mono; ctx.textAlign = "center";
            if (narrow) ctx.fillText(showA(D.chars[a]), tx + tW / 2, ty + tH / 2 + 3); else ctx.fillText(showA(D.chars[a]) + " " + Math.round(frac * 100) + "%", tx + tW / 2, ty + tH / 2 + 3);
            ctx.textAlign = "left";
          }
        }
        if (view.gather > 0.9) { ctx.fillStyle = C.text; ctx.font = "12px " + C.mono; ctx.fillText("every pair whose next symbol is " + show(D.chars[hb]), narrow ? gx : gx - 50, narrow ? gy - 8 : gy - 8); }
      }
      // labels
      ctx.font = "11px " + C.mono; ctx.fillStyle = C.muted;
      if (view.zoom < 0.5) {
        ctx.fillText(view.cols > 0.5 ? "columns: first symbol (width = P(first))" : "all 228,146 pairs", x0, y0 - 8);
        if (view.cols > 0.5) {
          [".", "a", "e", "n", "q"].forEach(function (ch) {
            var a2 = D.stoi[ch], cx2 = x0 + (D.cumA[a2] + D.pa[a2] / 2) * s;
            ctx.fillStyle = ch === "q" ? C.accent2 : C.text; ctx.textAlign = "center";
            ctx.fillText(showA(ch), cx2, y0 + s + 14);
            if (ch === "q") { ctx.strokeStyle = C.accent2; ctx.beginPath(); ctx.moveTo(cx2, y0 + s + 2); ctx.lineTo(cx2, y0 + s - 10); ctx.stroke(); }
            ctx.textAlign = "left";
          });
        }
      } else {
        ctx.fillStyle = C.accent2; ctx.fillText("inside the " + showA(D.chars[za]) + " column, stretched to full width", x0, y0 - 8);
        if (view.zoom > 0.9) {
          for (b = 0; b < V; b++) {
            var pr = D.R[za] ? D.N[za * V + b] / D.R[za] : 0; if (pr < 0.03) continue;
            ctx.fillStyle = C.page; ctx.font = "13px " + C.body; ctx.textAlign = "center";
            ctx.fillText(show(D.chars[b]) + "  " + pct(pr), x0 + s / 2, y0 + (D.cumB[za][b] + pr / 2) * s + 5); ctx.textAlign = "left";
          }
        }
      }
      if (!narrow && view.color > 0.5 && view.gather < 0.1) {
        ctx.font = "11px " + C.mono; ctx.fillStyle = C.muted; ctx.fillText("colour = next symbol", x0 + s + 16, y0 + 12);
        var shownB = [D.stoi.a, D.stoi.e, D.stoi.n, D.stoi.u, 0];
        shownB.forEach(function (b2, k) { ctx.fillStyle = hue(b2, V); ctx.fillRect(x0 + s + 16, y0 + 24 + k * 18, 12, 12); ctx.fillStyle = C.text; ctx.fillText(show(D.chars[b2]), x0 + s + 34, y0 + 34 + k * 18); });
      }
      var pab = D.N[za * V + hb] / D.T;
      ro.textContent = "P(first = " + showA(D.chars[za]) + ") = " + D.pa[za].toFixed(5) + " · P(next = " + show(D.chars[hb]) + " | first = " + showA(D.chars[za]) + ") = " + (D.R[za] ? (D.N[za * V + hb] / D.R[za]).toFixed(3) : "0") +
        " · P(first = " + showA(D.chars[za]) + " | next = " + show(D.chars[hb]) + ") = " + (D.pb[hb] ? (pab / D.pb[hb]).toFixed(3) : "0") +
        " · joint " + pab.toFixed(6) + (D.pa[za] * D.pb[hb] ? ", " + (pab / (D.pa[za] * D.pb[hb])).toFixed(1) + "× what independence would predict" : "") + " · click a column to condition on it";
    }
    return { redraw: draw };
  });

  /* ================================================================== 4. Bayes' rule with 10,000 posts */
  Fig.register("pb-bayes", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null;
    var view = { abus: 0, tp: 0, fp: 0, fly: 0 }, prm = { prev: 0.01, sens: 0.95, fpr: 0.02 };
    var ctl = Fig.bind(root, function (n) {
      if (n === "prev" || n === "sens" || n === "fpr") { prm.prev = Math.pow(10, ctl.get("prev")); prm.sens = ctl.get("sens"); prm.fpr = ctl.get("fpr"); label(); animateTo({ abus: 1, tp: 1, fp: 1, fly: 1 }); }
    });
    function label() { var o = root.querySelector('input[data-param="prev"]').parentElement.querySelector("output"); o.textContent = pct(prm.prev, prm.prev < 0.01 ? 1 : 0); }
    function setSliders(prev, sens, fpr) {
      [["prev", Math.log10(prev)], ["sens", sens], ["fpr", fpr]].forEach(function (kv) { var el = root.querySelector('input[data-param="' + kv[0] + '"]'); el.value = kv[1]; var o = el.parentElement.querySelector("output"); if (o) o.textContent = kv[0] === "prev" ? "" : (+kv[1]).toFixed(2); });
      prm.prev = prev; prm.sens = sens; prm.fpr = fpr; label();
    }
    function animateTo(target, ms) {
      var from = {}; Object.keys(view).forEach(function (k) { from[k] = view[k]; });
      if (tw) tw.cancel();
      tw = Fig.tween(ms || 1300, function (t) { var e = Fig.ease(t); Object.keys(view).forEach(function (k) { view[k] = Fig.lerp(from[k], target[k], e); }); draw(); });
    }
    Fig.stepper(root, [
      "A filter screens <b>10,000</b> social-media posts for abuse. Suppose <b>1%</b> of posts are abusive: <b>100</b> posts, in red.",
      "The filter catches <b>95%</b> of abusive posts: <b>95</b> of the 100 are flagged (bright). It misses 5.",
      "It also wrongly flags <b>2%</b> of normal posts. 2% sounds small, but 2% of 9,900 normal posts is <b>198</b> posts (orange).",
      "Now look only at the flagged posts: 95 + 198 = <b>293</b>. Only 95 of them are really abusive. When this filter flags a post, it is right just <b>32.4%</b> of the time. The other two-thirds are perfectly innocent posts that will now have to explain themselves.",
      "That count is Bayes' rule: \\(P(\\text{abusive} \\mid \\text{flagged}) = \\dfrac{P(\\text{flagged} \\mid \\text{abusive})\\, P(\\text{abusive})}{P(\\text{flagged})} = \\dfrac{0.95 \\times 0.01}{0.0293} = 0.324\\).",
      "Test the same filter on a balanced set, half abusive and half normal, as many papers do. Now <b>97.9%</b> of its flags are right. Same filter, same error rates: only the <b>base rate</b> changed."
    ], function (i) {
      if (i <= 4) setSliders(0.01, 0.95, 0.02); else setSliders(0.5, 0.95, 0.02);
      var T = [{ abus: 1, tp: 0, fp: 0, fly: 0 }, { abus: 1, tp: 1, fp: 0, fly: 0 }, { abus: 1, tp: 1, fp: 1, fly: 0 }, { abus: 1, tp: 1, fp: 1, fly: 1 }, { abus: 1, tp: 1, fp: 1, fly: 1 }, { abus: 1, tp: 1, fp: 1, fly: 1 }][i];
      animateTo(T, i === 5 ? 900 : 1300);
    }, { hold: 5200 });
    cv = Fig.canvas(canvas, function (w) { return w < 620 ? 560 : 360; }, function () { draw(); });
    function draw() {
      if (!cv) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H = cv.h, narrow = W < 620, N = 10000;
      ctx.clearRect(0, 0, W, H);
      var nA = Math.round(N * prm.prev), tp = Math.round(nA * prm.sens), fp = Math.round((N - nA) * prm.fpr), flagged = tp + fp;
      var g = narrow ? Math.min(W - 30, 300) : Math.min(H - 40, W * 0.48), cell = g / 100, gx = 14, gy = 24;
      var px = narrow ? 14 : gx + g + 40, py = narrow ? gy + g + 30 : gy, pw = narrow ? W - 28 : W - px - 14;
      var legendH = narrow ? 0 : 74, pileTop = py + legendH + 18, ph = Math.max(60, H - pileTop - 70);
      var cols = Math.max(1, Math.ceil(Math.sqrt(flagged * pw / ph))), pc = Math.min(pw / cols, 14);
      while (Math.ceil(flagged / cols) * pc > ph && pc > 2) { pc -= 0.5; cols = Math.max(1, Math.floor(pw / pc)); }
      var pileH = Math.ceil(flagged / cols) * pc;
      ctx.font = "11px " + C.mono; ctx.fillStyle = C.muted; ctx.fillText("10,000 posts", gx, 14);
      var fi = 0;
      for (var i = 0; i < N; i++) {
        var abus = i < nA, isTP = abus && i < tp, isFP = !abus && i < nA + fp;
        var x = gx + (i % 100) * cell, y = gy + Math.floor(i / 100) * cell, col = Fig.alpha(C.muted, 0.35);
        if (abus) col = Fig.alpha(C.danger, Fig.lerp(0.25, isTP ? 0.95 : 0.4, view.tp) * view.abus + (1 - view.abus) * 0.35);
        if (isFP) col = Fig.lerp(0, 1, view.fp) > 0.5 ? C.accent2 : Fig.alpha(C.muted, 0.35);
        if ((isTP || isFP) && view.fly > 0.01) {
          var tx = px + (fi % cols) * pc, ty = pileTop + Math.floor(fi / cols) * pc; fi++;
          var e = view.fly; ctx.fillStyle = isTP ? C.danger : C.accent2;
          ctx.fillRect(Fig.lerp(x, tx, e), Fig.lerp(y, ty, e), Math.max(Fig.lerp(cell, pc, e) - 0.6, 0.8), Math.max(Fig.lerp(cell, pc, e) - 0.6, 0.8));
          if (e < 1) { ctx.fillStyle = Fig.alpha(C.muted, 0.12); ctx.fillRect(x, y, cell - 0.4, cell - 0.4); }
          continue;
        }
        ctx.fillStyle = col; ctx.fillRect(x, y, Math.max(cell - 0.4, 0.6), Math.max(cell - 0.4, 0.6));
      }
      if (view.fly > 0.6) {
        var prec = flagged ? tp / flagged : 0;
        ctx.globalAlpha = Math.min(1, (view.fly - 0.6) / 0.4);
        ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText("the " + flagged.toLocaleString() + " flagged posts", px, pileTop - 6);
        var by = Math.min(pileTop + pileH + 22, H - 40);
        ctx.fillStyle = C.text; ctx.font = "13px " + C.body; ctx.fillText("really abusive: " + tp.toLocaleString() + " of " + flagged.toLocaleString(), px, by);
        ctx.font = "600 30px " + C.head; ctx.fillStyle = C.danger; ctx.fillText(pct(prec), px, by + 32);
        ctx.globalAlpha = 1;
      }
      ctx.font = "11px " + C.mono;
      var lg = [[C.danger, "abusive and flagged"], [Fig.alpha(C.danger, 0.4), "abusive, missed"], [C.accent2, "normal but flagged"], [Fig.alpha(C.muted, 0.35), "normal, not flagged"]];
      if (!narrow) lg.forEach(function (l, k) { ctx.fillStyle = l[0]; ctx.fillRect(px, py + k * 16, 10, 10); ctx.fillStyle = C.text2; ctx.fillText(l[1], px + 16, py + 9 + k * 16); });
      ro.textContent = "base rate " + pct(prm.prev, prm.prev < 0.01 ? 2 : 1) + " · catches " + pct(prm.sens, 0) + " of abusive posts · flags " + pct(prm.fpr, 1) + " of normal posts → " + tp + " true flags and " + fp + " false ones: P(abusive | flagged) = " + (flagged ? pct(tp / flagged) : "n/a");
    }
    label();
    return { redraw: draw };
  });

  /* ================================================================== 5. the chain rule: scoring a whole name */
  Fig.register("pb-chain", function (root) {
    var stage = root.querySelector(".fig-stage"), ro = root.querySelector(".readout"), inA = root.querySelector("input.pb-wa"), inB = root.querySelector("input.pb-wb");
    var D = null, models = null, shown = { full: 0, bi: 0, uni: 0, tri: 0, cmp: 0 }, reveal = 99;
    corpus("names").then(function (c) {
      D = c; var V = c.V;
      var pref = new Map(); c.words.forEach(function (w) { var s = "." + w + "."; for (var i = 1; i <= s.length; i++) { var k = s.slice(0, i); pref.set(k, (pref.get(k) || 0) + 1); } });
      function ngram(n) {
        var cnt = new Map(), ctx = new Map();
        c.words.forEach(function (w) {
          var s = []; for (var i = 0; i < n - 1; i++) s.push("."); s = s.concat(w.split("")); s.push(".");
          for (i = n - 1; i < s.length; i++) { var h = s.slice(i - n + 1, i).join(""); cnt.set(h + "|" + s[i], (cnt.get(h + "|" + s[i]) || 0) + 1); ctx.set(h, (ctx.get(h) || 0) + 1); }
        });
        return function (h, x) { return { a: cnt.get(h + "|" + x) || 0, b: ctx.get(h) || 0, p: ((cnt.get(h + "|" + x) || 0) + 1) / ((ctx.get(h) || 0) + V) }; };
      }
      models = { pref: pref, 1: ngram(1), 2: ngram(2), 3: ngram(3) };
      render();
    }).catch(function (e) { failed(root, e); });
    function factors(w, kind) {
      var out = [];
      if (kind === "full") {
        var s = "." + w + ".";
        for (var i = 1; i < s.length; i++) { var h = s.slice(0, i), a = models.pref.get(s.slice(0, i + 1)) || 0, b = models.pref.get(h) || 0; out.push({ ctx: h, x: s[i], a: a, b: b, p: b ? a / b : 0 }); }
        return out;
      }
      var n = kind, pad = []; for (i = 0; i < n - 1; i++) pad.push(".");
      var t = pad.concat(w.split("")).concat(["."]);
      for (i = n - 1; i < t.length; i++) { var hh = t.slice(i - n + 1, i).join(""), r = models[n](hh, t[i]); out.push({ ctx: hh, x: t[i], a: r.a, b: r.b, p: r.p }); }
      return out;
    }
    function rowHTML(title, sub, fs, upto, color) {
      var logp = 0, zero = false, h = '<div style="margin:8px 0 12px"><p style="margin:0 0 4px;font-size:14px"><b style="color:' + color + '">' + title + '</b> <span style="font-size:12.5px;color:var(--muted)">' + sub + '</span></p><div style="display:flex;flex-wrap:wrap;gap:4px;align-items:stretch">';
      fs.forEach(function (f, k) {
        if (k >= upto) return;
        if (f.p === 0) zero = true; else logp += Math.log10(f.p);
        var ctxs = f.ctx === "" ? "" : f.ctx.replace(/^\.+/, function (m) { return m.length > 1 ? "··" : "·"; });
        h += '<span style="display:inline-flex;flex-direction:column;align-items:center;min-width:52px;padding:3px 6px;border-radius:7px;border:1px solid ' + (f.p === 0 ? 'var(--danger)' : 'var(--line-2)') + ';background:var(--bg-3)">' +
          '<span style="font-family:var(--font-mono);font-size:10.5px;color:var(--muted)">' + (f.ctx === "" ? "P(" + Fig.esc(show(f.x)) + ")" : "P(" + Fig.esc(show(f.x)) + " | " + Fig.esc(ctxs.length > 8 ? "…" + ctxs.slice(-7) : ctxs) + ")") + '</span>' +
          '<span style="font-family:var(--font-mono);font-size:13px;color:' + (f.p === 0 ? 'var(--danger)' : 'var(--text)') + '">' + sci(f.p) + '</span>' +
          (title.indexOf("exact") === 0 ? '<span style="font-family:var(--font-mono);font-size:9.5px;color:var(--muted)">' + f.a + "/" + f.b + '</span>' : '') + '</span>' + (k < fs.length - 1 && k < upto - 1 ? '<span style="align-self:center;color:var(--muted)">×</span>' : '');
      });
      var P = zero ? 0 : Math.pow(10, logp), done = upto >= fs.length;
      var width = zero ? 0 : Math.max(2, 100 * (1 + logp / 16));
      h += '</div><div style="display:flex;align-items:center;gap:10px;margin-top:5px"><span style="flex:1;height:10px;background:var(--bg-3);border-radius:5px;overflow:hidden"><span style="display:block;height:100%;width:' + Math.min(100, width).toFixed(1) + '%;background:' + color + ';transition:width .4s"></span></span>' +
        '<span style="font-family:var(--font-mono);font-size:12.5px;min-width:150px;text-align:right">' + (done ? "= " : "so far ") + (zero ? '<span style="color:var(--danger)">0</span>' : sci(P) + " (10^" + logp.toFixed(1) + ")") + '</span></div></div>';
      return { html: h, P: P, logp: zero ? -Infinity : logp };
    }
    function clean(s) { return s.toLowerCase().replace(/[^a-z]/g, "").slice(0, 14); }
    inA.addEventListener("input", function () { reveal = 99; render(); }); inB.addEventListener("input", function () { reveal = 99; render(); });
    var timer = null;
    function animateReveal() { if (timer) clearInterval(timer); reveal = 0; timer = setInterval(function () { reveal++; render(); if (reveal > 16) { clearInterval(timer); timer = null; } }, 260); }
    Fig.stepper(root, [
      "How probable is the name <b>emma</b>? No table lists every possible name, so we cannot look it up. But we can ask a chain of smaller questions: how likely is the first letter, then the second given the first, and so on until the end.",
      "That chain is <b>exact</b>: \\(P(\\text{.emma.}) = P(\\text{e} \\mid \\text{.})\\,P(\\text{m} \\mid \\text{.e})\\,P(\\text{m} \\mid \\text{.em})\\,P(\\text{a} \\mid \\text{.emm})\\,P(\\text{.} \\mid \\text{.emma})\\). Counted from the names, it gives 2/32,033: exactly how often emma appears in the list.",
      "But try <b>somshekar</b>. No name in the list starts with \"soms\", so the exact chain multiplies by 0/7 and the name gets probability <b>0</b>. (The author would like it noted that this is a limitation of counting, not of the name.)",
      "The fix is an <b>approximation</b>: answer each question using only the last letter. This is the <b>Markov assumption</b>, and it gives the bigram model from the next post. Now somshekar gets a small but non-zero probability.",
      "Go further and ignore context altogether: treat letters as <b>independent</b>. Now order no longer matters: somshekar and its anagram kshoaesmr get <b>exactly the same</b> probability.",
      "With one letter of context, the real name is <b>108×</b> more probable than the anagram; with two letters, <b>280×</b>. More context, better judgement. Every language model is a way to answer these next-symbol questions with as much context as possible."
    ], function (i) {
      var w = [["emma", "kshoaesmr"], ["emma", "kshoaesmr"], ["somshekar", "kshoaesmr"], ["somshekar", "kshoaesmr"], ["somshekar", "kshoaesmr"], ["somshekar", "kshoaesmr"]][i];
      inA.value = w[0]; inB.value = w[1];
      shown = [{ full: 0, bi: 0, uni: 0, tri: 0, cmp: 0 }, { full: 1, bi: 0, uni: 0, tri: 0, cmp: 0 }, { full: 1, bi: 0, uni: 0, tri: 0, cmp: 0 }, { full: 1, bi: 1, uni: 0, tri: 0, cmp: 0 },
               { full: 0, bi: 1, uni: 1, tri: 0, cmp: 1 }, { full: 0, bi: 1, uni: 1, tri: 1, cmp: 1 }][i];
      animateReveal();
    }, { hold: 5600 });
    function render() {
      if (!models) return;
      var a = clean(inA.value) || "emma", b = clean(inB.value), h = '<div style="padding:10px 16px">';
      h += '<p style="margin:0 0 8px;font-size:22px;letter-spacing:.04em"><span style="color:var(--muted)">.</span>' + Fig.esc(a) + '<span style="color:var(--muted)">.</span> <span style="font-size:13px;color:var(--muted);font-family:var(--font-mono)">' + (D.words.indexOf(a) >= 0 ? "in the list" : "not in the list") + '</span></p>';
      var rows = [], free = !shown.full && !shown.bi && !shown.uni && !shown.tri;
      var S = free ? { full: 1, bi: 1, uni: 1, tri: 1, cmp: 1 } : shown;
      if (S.full) rows.push(rowHTML("exact chain rule", "every factor counted from full histories", factors(a, "full"), reveal, "var(--accent-2)"));
      if (S.tri) rows.push(rowHTML("two letters of context", "trigram, add-one smoothing", factors(a, 3), reveal, "var(--accent)"));
      if (S.bi) rows.push(rowHTML("one letter of context (Markov)", "bigram, add-one smoothing", factors(a, 2), reveal, "var(--accent-3)"));
      if (S.uni) rows.push(rowHTML("no context (independent letters)", "unigram, add-one smoothing", factors(a, 1), reveal, "var(--accent-4)"));
      rows.forEach(function (r) { h += r.html; });
      if (S.cmp && b) {
        var t = '<div class="table-wrap" style="margin-top:6px"><table class="nc-tab"><tr><th>model</th><th>P(' + Fig.esc(a) + ')</th><th>P(' + Fig.esc(b) + ')</th><th>ratio</th></tr>';
        [["no context", 1], ["one letter", 2], ["two letters", 3]].forEach(function (m) {
          if ((m[1] === 3 && !S.tri) || (m[1] === 2 && !S.bi) || (m[1] === 1 && !S.uni)) return;
          var la = 0, lb = 0; factors(a, m[1]).forEach(function (f) { la += Math.log10(f.p); }); factors(b, m[1]).forEach(function (f) { lb += Math.log10(f.p); });
          t += '<tr><td>' + m[0] + '</td><td class="num">' + sci(Math.pow(10, la)) + '</td><td class="num">' + sci(Math.pow(10, lb)) + '</td><td class="num">' + Math.pow(10, la - lb).toFixed(Math.abs(la - lb) < 0.05 ? 2 : 0) + '×</td></tr>';
        });
        h += t + '</table></div>';
      }
      stage.innerHTML = h + '</div>';
      ro.textContent = "type any name in the boxes (letters a–z) · the second box is compared with the first";
    }
    return {};
  });

  /* ================================================================== 5b. what does a language model have to learn? */
  Fig.register("pb-learn", function (root) {
    var stage = root.querySelector(".fig-stage"), canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), inp = root.querySelector("input.pb-pre");
    var D = null, cv = null, st = 0, grow = 0, tw = null, show2 = { lookup: 1, bigram: 0, samples: 0, table: 0 };
    corpus("names").then(function (c) { D = c; render(); }).catch(function (e) { failed(root, e); });
    inp.addEventListener("input", function () { show2 = { lookup: 1, bigram: 1, samples: 1, table: 0 }; render(); });
    function clean(s) { return s.toLowerCase().replace(/[^a-z]/g, "").slice(0, 12); }
    function bars(items, color, maxP) {
      return items.map(function (it) {
        return '<div style="display:grid;grid-template-columns:42px minmax(0,1fr) 52px;gap:6px;align-items:center;margin:2px 0;font-size:12.5px"><span style="font-size:15px;text-align:center">' + Fig.esc(it[0]) + '</span>' +
          '<span style="height:12px;background:var(--bg-3);border-radius:3px;overflow:hidden"><span style="display:block;height:100%;width:' + (100 * it[1] / maxP).toFixed(1) + '%;background:' + color + '"></span></span>' +
          '<span style="font-family:var(--font-mono);text-align:right">' + (100 * it[1]).toFixed(1) + '%</span></div>';
      }).join("");
    }
    function render() {
      if (!D) return;
      var pre = clean(inp.value) || "em", V = D.V;
      var matches = D.words.filter(function (w) { return w.indexOf(pre) === 0; }), nextC = {};
      matches.forEach(function (w) { var c = w.length > pre.length ? w[pre.length] : "."; nextC[c] = (nextC[c] || 0) + 1; });
      var full = Object.keys(nextC).map(function (k) { return [show(k), nextC[k] / matches.length]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 7);
      var a = D.stoi[pre[pre.length - 1]], bi = [];
      for (var b = 0; b < V; b++) if (D.R[a] && D.N[a * V + b]) bi.push([show(D.chars[b]), D.N[a * V + b] / D.R[a]]);
      bi.sort(function (x, y) { return y[1] - x[1]; }); bi = bi.slice(0, 7);
      var r = Fig.rng(pre.length * 131 + a), samples = [];
      for (var k = 0; k < 8; k++) {
        var cur = a, out = pre;
        for (var t = 0; t < 20; t++) { var u = r() * D.R[cur], acc = 0, j = 0; for (j = 0; j < V; j++) { acc += D.N[cur * V + j]; if (u < acc) break; } if (j >= V) j = V - 1; if (j === 0) break; out += D.chars[j]; cur = j; }
        samples.push(out);
      }
      var set = {}; D.words.forEach(function (w) { set[w] = 1; });
      var col = function (title, body, on) { return '<div style="flex:1 1 230px;min-width:0;opacity:' + (on ? 1 : 0.12) + ';transition:opacity .6s"><p style="margin:0 0 6px;font-family:var(--font-mono);font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.06em">' + title + '</p>' + body + '</div>'; };
      var ex = matches.slice(0, 12).map(function (w) { return '<span style="display:inline-block;margin:2px 6px 2px 0;font-size:14px"><b style="color:var(--accent)">' + Fig.esc(pre) + '</b>' + Fig.esc(w.slice(pre.length)) + '</span>'; }).join("");
      var lookup = '<p style="margin:0 0 6px;font-size:13.5px">' + matches.length.toLocaleString() + ' name' + (matches.length === 1 ? '' : 's') + ' in the list start with <b>' + Fig.esc(pre) + '</b></p>' +
        (matches.length ? '<div style="margin-bottom:6px">' + ex + (matches.length > 12 ? ' <span style="color:var(--muted)">…</span>' : '') + '</div>' + bars(full, "var(--accent-2)", full[0][1]) : '<p style="margin:0;font-size:22px;color:var(--danger)">nothing to look up</p>');
      var bigram = '<p style="margin:0 0 6px;font-size:13.5px">only the last letter, <b>' + Fig.esc(pre[pre.length - 1]) + '</b>, is used</p>' + bars(bi, "var(--accent-3)", bi.length ? bi[0][1] : 1);
      var samp = samples.map(function (w) { return '<span style="display:inline-block;margin:2px 8px 2px 0;font-size:14px;' + (set[w] ? 'color:var(--accent)' : '') + '">' + Fig.esc(w) + '</span>'; }).join("");
      stage.innerHTML = '<div style="padding:12px 16px 0"><div style="display:flex;flex-wrap:wrap;gap:18px">' +
        col("look it up in the list", lookup, show2.lookup) + col("bigram: last letter only", bigram + '<p style="margin:10px 0 4px;font-family:var(--font-mono);font-size:11px;color:var(--muted)">8 continuations sampled from it</p>' + samp, show2.bigram) +
        '</div></div>';
      stage.appendChild(canvas); canvas.style.display = show2.table > 0.01 ? "block" : "none";
      if (show2.table > 0.01 && cv) { cv.resize(); drawTable(); }
      var realS = samples.filter(function (w) { return set[w]; }).length;
      ro.textContent = '"' + pre + '": ' + matches.length + " names to look up · bigram continuations that are real names: " + realS + " of 8 (green) · type any start of a name";
    }
    cv = Fig.canvas(canvas, 220, function () { drawTable(); });
    function drawTable() {
      if (!cv || !D) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, l = 70, rr = W - 16, t = 26, b = H0 - 28, nMax = 8, top = 12;
      ctx.clearRect(0, 0, W, H0);
      function Y(v) { return b - (b - t) * Math.log10(Math.max(v, 1)) / top; }
      var bw = (rr - l) / nMax;
      ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText("possible contexts of n letters (27^n) vs the 228,146 letter pairs in the whole list (log scale)", 6, 14);
      for (var e = 0; e <= top; e += 3) { ctx.fillText(e === 0 ? "1" : "1e" + e, 18, Y(Math.pow(10, e)) + 4); ctx.strokeStyle = Fig.alpha(C.line, 0.5); ctx.beginPath(); ctx.moveTo(l, Y(Math.pow(10, e))); ctx.lineTo(rr, Y(Math.pow(10, e))); ctx.stroke(); }
      for (var n = 1; n <= nMax; n++) {
        var v = Math.pow(27, n), f = Math.max(0, Math.min(1, grow * nMax - (n - 1))), y = Fig.lerp(b, Y(v), Fig.ease(f));
        ctx.fillStyle = v > D.T ? Fig.alpha(C.danger, 0.75) : Fig.alpha(C.accent3, 0.8); ctx.fillRect(l + (n - 1) * bw + bw * 0.2, y, bw * 0.6, b - y);
        ctx.fillStyle = C.text; ctx.textAlign = "center"; ctx.fillText(n + (n === 1 ? " letter" : ""), l + (n - 0.5) * bw, b + 14);
        if (f > 0.95) { ctx.fillStyle = C.muted; ctx.fillText(v >= 1e9 ? Math.round(v / 1e9) + "B" : v >= 1e6 ? Math.round(v / 1e6) + "M" : v.toLocaleString(), l + (n - 0.5) * bw, y - 4); }
        ctx.textAlign = "left";
      }
      var yd = Y(D.T); ctx.strokeStyle = C.accent2; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(l, yd); ctx.lineTo(rr, yd); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = C.accent2; ctx.fillText("all the data: 228,146 pairs", l + 6, yd - 6);
    }
    function growTo(target) { var from = grow; if (tw) tw.cancel(); tw = Fig.tween(1800, function (x) { grow = Fig.lerp(from, target, x); drawTable(); }); }
    Fig.stepper(root, [
      "A simple question about the names: after the letters <b>em</b>, what comes next? 288 names in the list start with em, and they go on in many ways: another m (Emma), an i (Emily), an e, an a... There is no single right answer. <b>The honest answer is a distribution.</b>",
      "Now ask about <b>soms</b>. No name in the list starts that way, so looking it up gives nothing at all. That is the normal situation, not a rare one: most of the text a model meets has never been written before in exactly that form.",
      "A bigram model looks only at the last letter, s, so it always has an answer, and its continuations even look like names. But it has no idea how long the name already is, so some of them go on far too long.",
      "Why not keep a table for longer contexts instead? With 27 symbols there are 729 contexts of two letters, 387 million of six and 282 billion of eight, against 228,146 letter pairs in the whole list. Almost every row of such a table would be empty, forever.",
      "So a model cannot store an answer for every context. It has to find <b>patterns</b> that many contexts share (q is followed by u; names often end in a or n) and use them on contexts it has never seen. Try your own name in the box."
    ], function (i) {
      st = i; inp.value = i === 0 ? "em" : "soms";
      show2 = [{ lookup: 1, bigram: 0, samples: 0, table: 0 }, { lookup: 1, bigram: 0, samples: 0, table: 0 }, { lookup: 1, bigram: 1, samples: 1, table: 0 }, { lookup: 0.25, bigram: 0.25, samples: 0, table: 1 }, { lookup: 1, bigram: 1, samples: 1, table: 1 }][i];
      render(); if (i >= 3) { grow = 0; growTo(1); }
    }, { hold: 5600 });
    return {};
  });

  /* ================================================================== 6. expected value and spread: name lengths */
  Fig.register("pb-length", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, D = null, tw = null;
    var view = { real: 1, geo: 0, bi: 0, means: 0 }, dist = null;
    var ctl = Fig.bind(root, function (n) { if (n === "corpus") load(); });
    function load() { corpus(ctl.get("corpus")).then(function (c) { D = c; prep(); draw(); }).catch(function (e) { failed(root, e); }); }
    function prep() {
      var real = {}, sum = 0, sq = 0, n = D.words.length, maxL = 0;
      D.words.forEach(function (w) { var L = Array.from(w).length; real[L] = (real[L] || 0) + 1; sum += L; sq += L * L; if (L > maxL) maxL = L; });
      var mean = sum / n, p = 1 / (mean + 1), V = D.V, r = Fig.rng(9), bi = {}, bs = 0, bq = 0, M = 20000;
      for (var k = 0; k < M; k++) {
        var a = 0, L = 0;
        while (L < 60) { var u = r() * D.R[a], acc = 0, b = 0; for (b = 0; b < V; b++) { acc += D.N[a * V + b]; if (u < acc) break; } if (b >= V) b = V - 1; if (b === 0) break; L++; a = b; }
        bi[L] = (bi[L] || 0) + 1; bs += L; bq += L * L;
      }
      var top = Math.min(Math.max(maxL, 16), 26);
      dist = { real: real, n: n, mean: mean, sd: Math.sqrt(sq / n - mean * mean), p: p, geoSd: Math.sqrt(1 - p) / p, bi: bi, M: M, biMean: bs / M, biSd: Math.sqrt(bq / M - (bs / M) * (bs / M)), top: top };
    }
    function animateTo(t) {
      var from = {}; Object.keys(view).forEach(function (k) { from[k] = view[k]; });
      if (tw) tw.cancel();
      tw = Fig.tween(1100, function (x) { var e = Fig.ease(x); Object.keys(view).forEach(function (k) { view[k] = Fig.lerp(from[k], t[k], e); }); draw(); });
    }
    Fig.stepper(root, [
      "How long is a name? Count the letters of all 32,033 names. Most names have 5 to 7 letters; the most common length is <b>6</b> (30% of names), and none is shorter than 2.",
      "The <b>expected value</b> is the average you would get over many draws: add up every length times its probability. For the names it is <b>6.12</b> letters (the dashed line).",
      "Now a model that, after every letter, stops with the same probability, 1 in 7.12, no matter what came before. Its expected length is also <b>6.12</b>, but its most likely length is <b>0</b>: its favourite name is no name at all. Same average, completely different shape.",
      "The bigram model from the next post stops with a probability that depends on the last letter. Its average is right again (about 6.1), but it still makes far too many very short and very long names: it cannot count how many letters it has already written.",
      "The <b>standard deviation</b> measures the spread around the average: 1.44 letters for real names, but about 6.6 for the constant-stop model. Matching the average is easy; matching the whole distribution needs more context."
    ], function (i) {
      animateTo([{ real: 1, geo: 0, bi: 0, means: 0 }, { real: 1, geo: 0, bi: 0, means: 1 }, { real: 1, geo: 1, bi: 0, means: 1 }, { real: 1, geo: 0.35, bi: 1, means: 1 }, { real: 1, geo: 1, bi: 1, means: 1 }][i]);
    }, { hold: 5000 });
    cv = Fig.canvas(canvas, 300, function () { draw(); });
    function draw() {
      if (!cv || !dist) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H = cv.h, l = 44, r = W - 12, t = 16, b = H - 34, top = dist.top;
      ctx.clearRect(0, 0, W, H);
      var bw = (r - l) / (top + 1), maxP = 0.32;
      function Y(p) { return b - (b - t) * Math.min(p, maxP) / maxP; }
      ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(l, t); ctx.lineTo(l, b); ctx.lineTo(r, b); ctx.stroke();
      ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono;
      [0, 0.1, 0.2, 0.3].forEach(function (p) { ctx.fillText(Math.round(p * 100) + "%", 6, Y(p) + 4); });
      for (var L = 0; L <= top; L += (top > 20 ? 2 : 1)) ctx.fillText(String(L), l + L * bw + bw / 2 - 4, b + 14);
      ctx.fillText(D.key === "names" ? "letters in the name" : "code points in the word", r - 170, H - 2);
      var series = [["real", C.accent3, function (L) { return (dist.real[L] || 0) / dist.n; }, 0.04, 0.92],
                    ["geo", C.accent2, function (L) { return Math.pow(1 - dist.p, L) * dist.p; }, 0.16, 0.3],
                    ["bi", C.accent4, function (L) { return (dist.bi[L] || 0) / dist.M; }, 0.52, 0.3]];
      series.forEach(function (s) {
        var a = view[s[0]]; if (a < 0.01) return;
        ctx.globalAlpha = a;
        for (L = 0; L <= top; L++) {
          var p = s[2](L), x = l + L * bw + bw * s[3], w = bw * s[4];
          ctx.fillStyle = s[0] === "real" ? Fig.alpha(s[1], view.geo > 0.5 || view.bi > 0.5 ? 0.35 : 0.85) : s[1];
          ctx.fillRect(x, Y(p), w, b - Y(p));
        }
        ctx.globalAlpha = 1;
      });
      if (view.means > 0.01) {
        ctx.globalAlpha = view.means; var xm = l + dist.mean * bw + bw / 2;
        ctx.strokeStyle = C.text; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(xm, t); ctx.lineTo(xm, b); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = C.text; ctx.fillText("expected value " + dist.mean.toFixed(2), xm + 6, t + 10); ctx.globalAlpha = 1;
      }
      var lg = [["real " + (D.key === "names" ? "names" : "words"), C.accent3, "real"], ["constant stop chance", C.accent2, "geo"], ["bigram samples", C.accent4, "bi"]];
      ctx.font = "11px " + C.mono;
      lg.forEach(function (g, k) { if (view[g[2]] < 0.2) return; ctx.globalAlpha = Math.min(1, view[g[2]] + 0.2); ctx.fillStyle = g[1]; ctx.fillRect(r - 180, t + 24 + k * 16, 10, 10); ctx.fillStyle = C.text; ctx.fillText(g[0], r - 164, t + 33 + k * 16); ctx.globalAlpha = 1; });
      ro.textContent = "mean ± standard deviation · real: " + dist.mean.toFixed(2) + " ± " + dist.sd.toFixed(2) + " · constant stop chance: " + dist.mean.toFixed(2) + " ± " + dist.geoSd.toFixed(2) + " · bigram samples: " + dist.biMean.toFixed(2) + " ± " + dist.biSd.toFixed(2);
    }
    load();
    return { redraw: draw };
  });
})();
