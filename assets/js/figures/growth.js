/* Figures for "Basics: Growth Rates, Logarithms and Power Laws".
 * Data: 32,033 English names (Karpathy's makemore, MIT licence), 28,425 Kannada words and the English and Kannada passages of
 * FLORES-200 (CC BY-SA 4.0). Everything is computed in the browser, on the real data. */
(function () {
  "use strict";
  var Fig = window.Fig, cache = {}, LN2 = Math.LN2;

  /* ---------------------------------------------------------------- shared helpers */
  function fetchText(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error(url + " " + r.status); return r.text(); }); }
  function words(key) {          // the names or the Kannada words, in a fixed scrambled order, with the last tenth held out
    var k = "w" + key;
    if (!cache[k]) cache[k] = fetchText(key === "kannada" ? "/assets/data/kannada-words.txt" : "/assets/data/names.txt").then(function (t) {
      var w = t.split(/\s+/).filter(Boolean), N = w.length, idx = [], i;
      for (i = 0; i < N; i++) idx.push(i);
      idx.sort(function (a, b) { return (a * 7919) % N - (b * 7919) % N; });
      var sc = idx.map(function (j) { return w[j]; }), h = Math.floor(N / 10), set = {};
      sc.forEach(function (x) { Array.from(x).forEach(function (c) { set[c] = 1; }); });
      return { key: key, all: w, train: sc.slice(h), test: sc.slice(0, h), V: Object.keys(set).length + 1 };
    });
    return cache[k];
  }
  function failed(root, e) { var s = root.querySelector(".fig-stage"); if (s) s.innerHTML = '<p style="padding:16px;color:var(--danger)">Could not load data: ' + Fig.esc(e.message) + "</p>"; }
  function setSeg(root, param, v, ctl) {
    root.querySelectorAll('.seg[data-param="' + param + '"] button').forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-value") === v); });
    if (ctl) ctl.values[param] = v;
  }
  function setRange(root, ctl, name, v) {
    var el = root.querySelector('input[data-param="' + name + '"]'); if (!el) return;
    el.value = v; var x = parseFloat(el.value); ctl.values[name] = x;
    var out = el.parentElement.querySelector("output"); if (out) out.textContent = Fig.fmt(x, el.getAttribute("data-format"));
  }
  function tag(ctx, C, txt, x, y, col, align) {
    var w = ctx.measureText(txt).width, x0 = align === "right" ? x - w : align === "center" ? x - w / 2 : x;
    ctx.fillStyle = Fig.alpha(C.bg, 0.9); ctx.fillRect(x0 - 3, y - 11, w + 6, 15);
    ctx.fillStyle = col; ctx.textAlign = "left"; ctx.fillText(txt, x0, y);
  }
  function moveState(S, tgt, ms, draw, prev) {
    if (prev) prev.cancel();
    var from = {}, keys = Object.keys(tgt);
    keys.forEach(function (k) { from[k] = Array.isArray(S[k]) ? S[k].slice() : S[k]; });
    if (!ms) { keys.forEach(function (k) { S[k] = Array.isArray(tgt[k]) ? tgt[k].slice() : tgt[k]; }); draw(); return null; }
    return Fig.tween(ms, function (t) {
      var e = Fig.ease(t);
      keys.forEach(function (k) {
        if (Array.isArray(tgt[k])) S[k] = tgt[k].map(function (v, i) { return t >= 1 ? v : Fig.lerp(from[k][i], v, e); });
        else S[k] = t >= 1 ? tgt[k] : Fig.lerp(from[k], tgt[k], e);
      });
      draw();
    });
  }
  function num(x) {
    var a = Math.abs(x);
    if (a === 0) return "0"; if (!isFinite(x)) return "∞";
    if (a >= 1e6 || a < 1e-3) { var e = Math.floor(Math.log10(a)); return (x / Math.pow(10, e)).toFixed(1) + "e" + e; }
    if (a >= 100) return Math.round(x).toLocaleString(); if (a >= 10) return x.toFixed(1); return x.toFixed(2);
  }
  function ols(xs, ys) {
    var n = xs.length, mx = 0, my = 0, i; for (i = 0; i < n; i++) { mx += xs[i]; my += ys[i]; } mx /= n; my /= n;
    var sxy = 0, sxx = 0, syy = 0; for (i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) * (xs[i] - mx); syy += (ys[i] - my) * (ys[i] - my); }
    var sl = sxy / sxx; return { slope: sl, icpt: my - sl * mx, r2: sxy * sxy / (sxx * syy) };
  }
  var PAL = ["accent3", "accent", "accent2", "accent4", "purple", "danger"];
  function colorOf(C, k) { return k === "purple" ? "#a78bfa" : C[k]; }
  function lg10(x) { return Math.log(x) / Math.LN10; }
  function mix(a, b, t) { return t <= 0 ? a : t >= 1 ? b : a * (1 - t) + b * t; }

  /* ================================================================== 1. the growth race */
  Fig.register("gr-race", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false;
    var S = { vx: 0, n: 16, f: [1, 1, 1, 1, 1, 1] };
    var FN = [
      { name: "log₂ n", f: function (n) { return Math.log2(n); }, d: function (a, b) { return "+" + (b - a).toFixed(0); } },
      { name: "n", f: function (n) { return n; } },
      { name: "n log₂ n", f: function (n) { return n * Math.log2(n); } },
      { name: "n²", f: function (n) { return n * n; } },
      { name: "n³", f: function (n) { return n * n * n; } },
      { name: "2ⁿ", f: function (n) { return Math.pow(2, n); } }
    ];
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "view") { var v = { lin: 0, semi: 1, log: 2 }[ctl.get("view")]; go({ vx: v }, 900, true); }
      else if (n === "n") { S.n = ctl.get("n"); draw(); }
    });
    function sync() { quiet = true; setRange(root, ctl, "n", Math.round(S.n)); setSeg(root, "view", ["lin", "semi", "log"][Math.round(S.vx)], ctl); quiet = false; }
    function go(t, ms, ui) { tw = moveState(S, t, ms, draw, tw); if (!ui) setTimeout(sync, (ms || 0) + 30); }
    Fig.stepper(root, [
      "Six ways a cost can grow with the size of the input \\(n\\): \\(\\log_2 n\\), \\(n\\), \\(n \\log_2 n\\), \\(n^2\\), \\(n^3\\) and \\(2^n\\). On ordinary axes (capped at 400) only the slow ones are visible. \\(2^n\\) leaves the chart at \\(n = 9\\), and by \\(n = 20\\) it is already past a million.",
      "The question that sorts them is: <b>what happens to the cost when the input doubles?</b> From \\(n = 16\\) to 32, \\(\\log n\\) gains 1, \\(n\\) doubles, \\(n \\log n\\) multiplies by 2.5 (a little more than doubling), \\(n^2\\) quadruples, \\(n^3\\) grows 8-fold, and \\(2^n\\) is multiplied by <b>65,536</b>. Move the marker to try other sizes: the first five rows never change, and the last one explodes.",
      "Switch the vertical axis to a logarithmic one: each gridline is ten times the one below. Now everything fits, and \\(2^n\\) becomes a <b>straight line</b>. A straight line on a log axis means the cost is multiplied by the same factor for every extra unit of \\(n\\): that is what exponential growth is.",
      "Switch the horizontal axis too (a log-log plot). Now \\(n\\), \\(n^2\\) and \\(n^3\\) are straight lines, with slopes 1, 2 and 3: <b>the slope is the exponent</b>. The exponential \\(2^n\\), meanwhile, curves upward more and more steeply: it is not a power of \\(n\\), and no straight line fits it.",
      "Growth rates decide who wins eventually, not who wins now. Put the marker at \\(n = 10\\): \\(2^{10} = 1{,}024\\) has just overtaken \\(n^3 = 1{,}000\\), and from there on it never looks back. Before that, \\(n^3\\) is larger, so for small inputs an \"expensive\" growth rate can be cheaper in practice."
    ], function (i) {
      if (i === 0) go({ vx: 0, n: 16 }, 800); else if (i === 1) go({ vx: 0, n: 16 }, 600); else if (i === 2) go({ vx: 1, n: 16 }, 1100);
      else if (i === 3) go({ vx: 2, n: 16 }, 1100); else go({ vx: 1, n: 10 }, 1100);
    }, { hold: 6600 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 560 : 400; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, t1 = Math.max(0, Math.min(1, S.vx)), t2 = Math.max(0, Math.min(1, S.vx - 1));
      ctx.clearRect(0, 0, W, H0);
      var l = 56, r = wide ? W - 290 : W - 18, t = 24, b = wide ? H0 - 40 : 320, NMIN = 2, NMAX = 64, YL = 400, YH = 20;
      function X(n) { return mix(l + (r - l) * (n - NMIN) / (NMAX - NMIN), l + (r - l) * (lg10(n) - lg10(NMIN)) / (lg10(NMAX) - lg10(NMIN)), t2); }
      function Y(v) { return mix(b - (b - t) * Math.min(v, 1e6) / YL, b - (b - t) * lg10(Math.max(v, 1)) / YH, t1); }
      ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(l, t); ctx.lineTo(l, b); ctx.lineTo(r, b); ctx.stroke();
      ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono;
      ctx.save(); ctx.globalAlpha = 1 - t1; [0, 100, 200, 300, 400].forEach(function (v) { ctx.fillText(String(v), 22, Y(v) + 4); ctx.strokeStyle = Fig.alpha(C.line, 0.4); ctx.beginPath(); ctx.moveTo(l, Y(v)); ctx.lineTo(r, Y(v)); ctx.stroke(); }); ctx.restore();
      ctx.save(); ctx.globalAlpha = t1; [0, 5, 10, 15, 20].forEach(function (e) { var yy = b - (b - t) * e / YH; ctx.fillStyle = C.muted; ctx.fillText(e === 0 ? "1" : "10^" + e, 6, yy + 4); ctx.strokeStyle = Fig.alpha(C.line, 0.4); ctx.beginPath(); ctx.moveTo(l, yy); ctx.lineTo(r, yy); ctx.stroke(); }); ctx.restore();
      ctx.textAlign = "center";
      ctx.save(); ctx.globalAlpha = 1 - t2; ctx.fillStyle = C.muted; [2, 16, 32, 48, 64].forEach(function (n) { ctx.fillText(String(n), X(n), b + 16); }); ctx.restore();
      ctx.save(); ctx.globalAlpha = t2; ctx.fillStyle = C.muted; [2, 4, 8, 16, 32, 64].forEach(function (n) { ctx.fillText(String(n), X(n), b + 16); ctx.strokeStyle = Fig.alpha(C.line, 0.4); ctx.beginPath(); ctx.moveTo(X(n), t); ctx.lineTo(X(n), b); ctx.stroke(); }); ctx.restore();
      ctx.fillStyle = C.muted; ctx.fillText("input size n" + (t2 > 0.5 ? " (log scale)" : ""), (l + r) / 2, b + 33); ctx.textAlign = "left";
      ctx.fillText("cost" + (t1 > 0.5 ? " (log scale)" : ""), 6, t - 8);
      ctx.save(); ctx.beginPath(); ctx.rect(l, t - 2, r - l + 2, b - t + 4); ctx.clip();
      FN.forEach(function (fn, k) {
        ctx.strokeStyle = colorOf(C, PAL[k]); ctx.lineWidth = 2.6; ctx.globalAlpha = S.f[k]; ctx.beginPath();
        for (i = 0; i <= 320; i++) { var n = NMIN * Math.pow(NMAX / NMIN, i / 320), x = X(n), y = Y(fn.f(n)); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
        ctx.stroke(); ctx.lineWidth = 1; ctx.globalAlpha = 1;
      });
      ctx.restore();
      var nn = Math.max(2, Math.min(32, S.n));
      ctx.setLineDash([3, 4]); ctx.strokeStyle = Fig.alpha(C.text, 0.55); ctx.beginPath(); ctx.moveTo(X(nn), t); ctx.lineTo(X(nn), b); ctx.stroke(); ctx.setLineDash([]);
      FN.forEach(function (fn, k) { var y = Y(fn.f(nn)); if (y >= t - 1 && y <= b + 1) { ctx.fillStyle = colorOf(C, PAL[k]); ctx.beginPath(); ctx.arc(X(nn), y, 4.5, 0, 7); ctx.fill(); } });
      // the table: value now, and what happens when n doubles
      var tx = wide ? r + 24 : l, ty = wide ? t + 4 : b + 56, rows = [];
      ctx.font = "600 12px " + C.mono; ctx.fillStyle = C.text; ctx.fillText("n = " + nn.toFixed(0) + "  →  2n = " + (2 * nn).toFixed(0), tx, ty); ctx.font = "11px " + C.mono; ctx.fillStyle = C.muted; ctx.fillText("cost at n", tx + (wide ? 90 : 130), ty + 18); ctx.fillText("if n doubles", tx + (wide ? 166 : 220), ty + 18);
      FN.forEach(function (fn, k) {
        var y = ty + 44 + k * (wide ? 28 : 26), a = fn.f(nn), b2 = fn.f(2 * nn), ratio = k === 0 ? "+" + (b2 - a).toFixed(0) : "× " + num(b2 / a);
        ctx.fillStyle = colorOf(C, PAL[k]); ctx.fillRect(tx, y - 11, 12, 12); ctx.fillStyle = C.text; ctx.font = "13px " + C.mono; ctx.fillText(fn.name, tx + 20, y);
        ctx.fillStyle = C.text2; ctx.fillText(num(a), tx + (wide ? 90 : 130), y); ctx.fillStyle = k === 5 ? C.danger : C.text; ctx.font = "600 13px " + C.mono; ctx.fillText(ratio, tx + (wide ? 166 : 220), y); rows.push(fn.name + " " + num(a) + " (doubling: " + ratio + ")");
      });
      ro.textContent = "n = " + nn.toFixed(0) + " · " + rows.join(" · ");
    }
    draw();
    return { redraw: draw };
  });

  /* ================================================================== 2. the wall of the count table */
  Fig.register("gr-wall", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, D = null, res = {}, busy = false;
    var S = { rev: [1, 0, 0, 0], hl: -1 };
    var ctl = Fig.bind(root, function (n) { if (quiet) return; if (n === "corpus") load(); });
    function load() {
      return words(ctl.get("corpus")).then(function (c) { D = c; if (res[c.key]) { draw(); return; } compute(c); }).catch(function (e) { failed(root, e); });
    }
    function compute(c) {
      busy = true; var out = res[c.key] = [], C0 = 0;
      (function next() {
        var C = C0, pad = new Array(C + 1).join("^"), cnt = new Map(), ctxc = new Map(), s, i, w, tr = 0;
        for (w = 0; w < c.train.length; w++) { s = pad + c.train[w] + "$"; for (i = C; i < s.length; i++) { var cx = s.substr(i - C, C), key = cx + "|" + s[i]; cnt.set(key, (cnt.get(key) || 0) + 1); ctxc.set(cx, (ctxc.get(cx) || 0) + 1); tr++; } }
        var n = 0, uc = 0, up = 0, loss = 0;
        for (w = 0; w < c.test.length; w++) { s = pad + c.test[w] + "$"; for (i = C; i < s.length; i++) { var cx2 = s.substr(i - C, C), k2 = cx2 + "|" + s[i]; n++; if (!ctxc.has(cx2)) uc++; if (!cnt.has(k2)) up++; loss -= Math.log2(((cnt.get(k2) || 0) + 0.1) / ((ctxc.get(cx2) || 0) + 0.1 * c.V)); } }
        out.push({ C: C, possible: Math.pow(c.V, C), seen: ctxc.size, unseen: uc / n, unseenPair: up / n, loss: loss / n, train: tr });
        draw(); C0++; if (C0 <= 7) setTimeout(next, 0); else busy = false;
      })();
    }
    function go(t, ms) { tw = moveState(S, t, ms, draw, tw); }
    Fig.stepper(root, [
      "Back to the count tables of the first posts. A table that predicts a letter from the previous \\(C\\) letters needs one row for every possible context, and there are \\(V^C\\) of them, with \\(V = 27\\) symbols. One letter of context: 27 rows. Two: 729. Three: 19,683. Four: 531,441. Seven: ten billion. The pale bars show this on a log axis: <b>every extra letter multiplies the table by 27</b>, which is what exponential growth means.",
      "But a table is filled from data, and the training names contain only 205,273 letters (the dashed line). Each position supplies one context, so the number of <b>distinct contexts actually seen</b> (the solid bars) can never pass that line. Up to \\(C = 2\\) every row gets filled. From \\(C = 4\\) on, the table is mostly empty: at \\(C = 7\\) only 53,518 of 10 billion rows have ever been visited.",
      "Now take names the model has not seen and ask how often the context of a letter was never seen in training (the red bars). With 2 letters of context: 0%. With 4: 4.1%. With 7: <b>17.8%</b>. For those positions the table has nothing to say, and the answer falls back on the smoothing, which is a guess.",
      "The result on held-out names is the one from the perplexity post, now with its cause. The loss falls from 4.08 bits (no context) to 3.02 bits at \\(C = 3\\), then <b>rises again</b>: 3.07, 3.31, 3.51, and about 3.6 at seven letters. A longer context holds more information, but it cannot be learned from the fixed amount of data, because the table grows exponentially and the data does not.",
      "Kannada, with \\(V = 64\\) symbols, has the same shape. Its table grows by a factor of 64 per extra letter instead of 27, so \\(64^7\\) is 4.4 trillion rows. The best context is again 3 letters (2.50 bits), and the loss rises afterwards: 2.51, 2.67, 2.83, 2.95."
    ], function (i) {
      var need = i < 4 ? "names" : "kannada", run = function () {
        if (i === 0) go({ rev: [1, 0, 0, 0] }, 700); else if (i === 1) go({ rev: [1, 1, 0, 0] }, 700); else if (i === 2) go({ rev: [1, 1, 1, 0] }, 700); else go({ rev: [1, 1, 1, 1] }, 700);
      };
      if (!D || D.key !== need) { setSeg(root, "corpus", need, ctl); load().then(run); } else run();
    }, { hold: 6800 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 620 : 420; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50 || !D) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, rows = res[D.key] || [], i, LOGMAX = 13;
      ctx.clearRect(0, 0, W, H0);
      var l = wide ? 150 : 96, r = wide ? W - 250 : W - 16, top = 56, rh = Math.min(38, (H0 - top - (wide ? 38 : 150)) / 8);
      function X(v) { return l + (r - l) * Math.max(0, lg10(Math.max(v, 1))) / LOGMAX; }
      ctx.fillStyle = C.text; ctx.font = "600 13.5px " + C.head; ctx.fillText("rows in the table (log scale)", l, 22);
      ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "center"; [0, 3, 6, 9, 12].forEach(function (e) { ctx.fillText(e === 0 ? "1" : "10^" + e, X(Math.pow(10, e)), top - 8); ctx.strokeStyle = Fig.alpha(C.line, 0.5); ctx.beginPath(); ctx.moveTo(X(Math.pow(10, e)), top - 2); ctx.lineTo(X(Math.pow(10, e)), top + 8 * rh); ctx.stroke(); }); ctx.textAlign = "left";
      var trainSym = rows.length ? rows[0].train : 205273;
      for (i = 0; i < 8; i++) {
        var y = top + i * rh, d = rows[i];
        ctx.fillStyle = C.text2; ctx.font = "12.5px " + C.mono; ctx.textAlign = "right"; ctx.fillText("C = " + i, l - 12, y + rh / 2 + 4); ctx.textAlign = "left";
        if (!d) continue;
        ctx.save(); ctx.globalAlpha = 0.18 + 0.82 * S.rev[0]; ctx.fillStyle = Fig.alpha(C.accent3, 0.3); ctx.fillRect(l, y + 4, X(d.possible) - l, rh - 8); ctx.strokeStyle = C.accent3; ctx.strokeRect(l + 0.5, y + 4.5, X(d.possible) - l, rh - 9);
        ctx.fillStyle = C.text; ctx.font = "10.5px " + C.mono; ctx.fillText(num(d.possible), Math.min(X(d.possible) + 6, r - 36), y + rh / 2 + 4); ctx.restore();
        ctx.save(); ctx.globalAlpha = S.rev[1]; ctx.fillStyle = C.accent; ctx.fillRect(l, y + rh / 2 - 4, Math.max(1, X(d.seen) - l), 8); ctx.restore();
        if (wide) {
          ctx.save(); ctx.globalAlpha = S.rev[2]; ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; if (i === 0) ctx.fillText("held-out positions in a", r + 28, top - 22), ctx.fillText("context never seen", r + 28, top - 8);
          ctx.fillStyle = Fig.alpha(C.danger, 0.85); ctx.fillRect(r + 28, y + 6, Math.max(1, 70 * d.unseen / 0.2), rh - 12); ctx.fillStyle = C.text; ctx.fillText((d.unseen * 100).toFixed(1) + "%", r + 28 + 70 * d.unseen / 0.2 + 6, y + rh / 2 + 4); ctx.restore();
          ctx.save(); ctx.globalAlpha = S.rev[3]; ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; if (i === 0) ctx.fillText("held-out loss", r + 150, top - 8);
          var best = rows.reduce(function (a, q) { return q.loss < a.loss ? q : a; }, rows[0]); ctx.fillStyle = d === best ? C.accent2 : C.text2; ctx.font = (d === best ? "600 " : "") + "12.5px " + C.mono; ctx.fillText(d.loss.toFixed(3) + " bits", r + 150, y + rh / 2 + 4); ctx.restore();
        }
      }
      var yEnd = top + 8 * rh;
      ctx.save(); ctx.globalAlpha = S.rev[1]; ctx.setLineDash([5, 4]); ctx.strokeStyle = C.accent2; ctx.beginPath(); ctx.moveTo(X(trainSym), top - 2); ctx.lineTo(X(trainSym), yEnd); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = "11px " + C.mono; tag(ctx, C, "training letters: " + trainSym.toLocaleString(), Math.min(X(trainSym) + 6, r - 150), yEnd + 16, C.accent2, "left"); ctx.restore();
      if (!wide) {
        var ly = yEnd + 44; ctx.font = "11.5px " + C.mono;
        rows.forEach(function (d, i) { var yy = ly + i * 14; ctx.fillStyle = C.text2; ctx.save(); ctx.globalAlpha = Math.max(S.rev[2], S.rev[3]) * 0.9 + 0.1; ctx.fillText("C=" + d.C + "  unseen " + (d.unseen * 100).toFixed(1) + "%  loss " + d.loss.toFixed(3), l, yy); ctx.restore(); });
      }
      if (busy) { ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText("counting in your browser…", W - 190, 22); }
      var bestd = rows.length ? rows.reduce(function (a, q) { return q.loss < a.loss ? q : a; }, rows[0]) : null;
      ro.textContent = (D.key === "names" ? "English names" : "Kannada words") + " · V = " + D.V + " · " + trainSym.toLocaleString() + " training letters · " + rows.map(function (d) { return "C=" + d.C + ": " + num(d.possible) + " possible, " + d.seen.toLocaleString() + " seen, " + (d.unseen * 100).toFixed(1) + "% unseen, " + d.loss.toFixed(3) + " bits"; }).join(" | ") + (bestd ? " · best C = " + bestd.C : "");
    }
    load();
    return { redraw: draw };
  });

  /* ================================================================== 3. Zipf's law, and how it fools you */
  function zipfData(key) {
    var k = "z" + key;
    if (!cache[k]) {
      if (key === "typing") {
        var rnd = Fig.rng(2024), keys = "abcdefghijklmnopqrstuvwxyz ", cnt = {}, ntok = 0, cur = "";
        while (ntok < 38145) { var ch = keys.charAt(Math.floor(rnd() * 27)); if (ch === " ") { if (cur) { cnt[cur] = (cnt[cur] || 0) + 1; ntok++; cur = ""; } } else cur += ch; }
        cache[k] = Promise.resolve(zipfFrom(cnt, ntok));
      } else {
        cache[k] = fetchText(key === "kannada" ? "/assets/data/flores-kn.txt" : "/assets/data/flores-en.txt").then(function (t) {
          if (key === "english") t = t.toLowerCase();
          var re = /[\p{L}\p{M}\p{N}]+(?:['’]\p{L}+)?/gu, m, cnt = {}, ntok = 0;
          while ((m = re.exec(t))) { if (/^\p{N}+$/u.test(m[0])) continue; cnt[m[0]] = (cnt[m[0]] || 0) + 1; ntok++; }
          return zipfFrom(cnt, ntok, key === "english" ? "the" : null);
        });
      }
    }
    return cache[k];
  }
  function zipfFrom(cnt, ntok) {
    var arr = Object.keys(cnt).map(function (w) { return [w, cnt[w]]; }).sort(function (a, b) { return b[1] - a[1] || (a[0] < b[0] ? -1 : 1); });
    var fr = arr.map(function (a) { return a[1]; }), hap = fr.filter(function (v) { return v === 1; }).length, cov = function (k) { var s = 0; for (var i = 0; i < Math.min(k, fr.length); i++) s += fr[i]; return s / ntok; };
    var xs = [], ys = []; for (var r = 1; r <= Math.min(1000, fr.length); r++) { xs.push(lg10(r)); ys.push(lg10(fr[r - 1])); }
    return { arr: arr, fr: fr, ntok: ntok, types: fr.length, hapax: hap / fr.length, top10: cov(10), top100: cov(100), fit: ols(xs, ys) };
  }
  Fig.register("gr-zipf", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, Z = null;
    var S = { vx: 0, fit: 0 };
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "corpus") load(); else if (n === "view") go({ vx: { lin: 0, semi: 1, log: 2 }[ctl.get("view")] }, 900, true);
      else if (n === "fit") { S.fit = ctl.get("fit") ? 1 : 0; draw(); }
    });
    function load() { return zipfData(ctl.get("corpus")).then(function (z) { Z = z; draw(); }).catch(function (e) { failed(root, e); }); }
    function sync() { quiet = true; setSeg(root, "view", ["lin", "semi", "log"][Math.round(S.vx)], ctl); var f = root.querySelector('input[data-param="fit"]'); if (f) { f.checked = S.fit > 0.5; ctl.values.fit = f.checked; } quiet = false; }
    function go(t, ms, ui) { tw = moveState(S, t, ms, draw, tw); if (!ui) setTimeout(sync, (ms || 0) + 30); }
    Fig.stepper(root, [
      "A real text: the 488 English passages of FLORES, 38,143 words. Count how often each distinct word occurs and sort from most to least frequent. The most common, \"the\", occurs 2,677 times; the 10th most common 306 times; the 100th, 35; the 1,000th, 5. On ordinary axes this is a cliff and a flat floor: <b>the top 10 words cover 23.8% of all the text, the top 100 cover 44.8%</b>, and the other 7,700 are invisible.",
      "Make the vertical axis logarithmic (each gridline ten times the one below). The tail now has room, but the curve still bends: the data are not exponential either.",
      "Make the horizontal axis logarithmic too. The cloud becomes <b>almost a straight line</b>, and the line through ranks 1 to 1,000 has slope \\(-0.87\\) (\\(R^2 = 0.991\\)): frequency is roughly proportional to \\(1/\\text{rank}^{0.87}\\), a <b>power law</b>. Zipf's observation was exponent 1: the second word half as common as the first, the third a third. Real text is in the neighbourhood.",
      "Kannada, from the same passages. The line is straight again, with a gentler slope of \\(-0.73\\) (\\(R^2 = 0.994\\)). It sits lower for a reason you can read off the data: Kannada joins suffixes onto words, so the same sentence uses many more different word forms: 13,355 distinct words in 28,587, and 73% of them occur exactly once (English: 54%). The top 100 words cover only 21.1% of the text.",
      "A warning. This is <b>random typing</b>: 38,145 \"words\" made by pressing 26 letters and a space at random. The plot is a staircase, since many words tie (and the single letters stand apart at the top), yet a straight line still gets an \\(R^2\\) of 0.89 on it, against 0.99 for the real texts. A good \\(R^2\\) on a log-log plot is cheap, and by itself is weak evidence for any particular law."
    ], function (i) {
      var need = ["english", "english", "english", "kannada", "typing"][i], v = [0, 1, 2, 2, 2][i], fit = i >= 2 ? 1 : 0;
      var run = function () { go({ vx: v, fit: fit }, 1000); };
      if (!Z || ctl.get("corpus") !== need) { setSeg(root, "corpus", need, ctl); load().then(run); } else run();
    }, { hold: 7000 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 500 : 420; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50 || !Z) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, t1 = Math.max(0, Math.min(1, S.vx)), t2 = Math.max(0, Math.min(1, S.vx - 1)), fr = Z.fr, RMAX = Math.min(2000, fr.length), i;
      ctx.clearRect(0, 0, W, H0);
      var l = 60, r = W - 20, t = 30, b = H0 - 46, fmax = fr[0], LYMAX = Math.ceil(lg10(fmax) * 2) / 2;
      function X(rk) { return mix(l + (r - l) * (rk - 1) / (RMAX - 1), l + (r - l) * lg10(rk) / lg10(RMAX), t2); }
      function Y(v) { return mix(b - (b - t) * v / (fmax * 1.04), b - (b - t) * lg10(Math.max(v, 0.7)) / LYMAX, t1); }
      ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(l, t); ctx.lineTo(l, b); ctx.lineTo(r, b); ctx.stroke(); ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono;
      ctx.save(); ctx.globalAlpha = 1 - t1; var step = fmax > 1500 ? 1000 : fmax > 500 ? 250 : fmax > 100 ? 50 : 10; for (var v = 0; v <= fmax; v += step) { ctx.fillText(String(v), 14, Y(v) + 4); ctx.strokeStyle = Fig.alpha(C.line, 0.4); ctx.beginPath(); ctx.moveTo(l, Y(v)); ctx.lineTo(r, Y(v)); ctx.stroke(); } ctx.restore();
      ctx.save(); ctx.globalAlpha = t1; for (var e = 0; e <= LYMAX; e++) { var vv = Math.pow(10, e); ctx.fillStyle = C.muted; ctx.fillText(e === 0 ? "1" : "10^" + e, 10, Y(vv) + 4); ctx.strokeStyle = Fig.alpha(C.line, 0.4); ctx.beginPath(); ctx.moveTo(l, Y(vv)); ctx.lineTo(r, Y(vv)); ctx.stroke(); } ctx.restore();
      ctx.textAlign = "center"; ctx.save(); ctx.globalAlpha = 1 - t2; ctx.fillStyle = C.muted; [1, 500, 1000, 1500, 2000].forEach(function (rk) { if (rk <= RMAX) ctx.fillText(String(rk), X(rk), b + 16); }); ctx.restore();
      ctx.save(); ctx.globalAlpha = t2; ctx.fillStyle = C.muted; [1, 10, 100, 1000].forEach(function (rk) { if (rk <= RMAX) { ctx.fillText(String(rk), X(rk), b + 16); ctx.strokeStyle = Fig.alpha(C.line, 0.4); ctx.beginPath(); ctx.moveTo(X(rk), t); ctx.lineTo(X(rk), b); ctx.stroke(); } }); ctx.restore();
      ctx.fillStyle = C.muted; ctx.fillText("rank of the word, from most to least frequent" + (t2 > 0.5 ? " (log scale)" : "") + " · the " + RMAX.toLocaleString() + " most common of " + Z.types.toLocaleString() + " distinct words", (l + r) / 2, b + 34); ctx.textAlign = "left";
      ctx.fillText("times the word occurs" + (t1 > 0.5 ? " (log scale)" : ""), 8, t - 12);
      ctx.fillStyle = Fig.alpha(C.accent3, 0.85);
      for (i = 0; i < RMAX; i++) { var x = X(i + 1), y = Y(fr[i]); ctx.beginPath(); ctx.arc(x, y, t2 > 0.5 ? 2.2 : 2.6, 0, 7); ctx.fill(); }
      if (S.fit > 0.02) {
        ctx.save(); ctx.globalAlpha = S.fit; ctx.strokeStyle = C.accent2; ctx.lineWidth = 2.4; ctx.setLineDash([7, 5]); ctx.beginPath();
        for (i = 0; i <= 120; i++) { var rk = Math.pow(RMAX, i / 120), yv = Math.pow(10, Z.fit.icpt + Z.fit.slope * lg10(rk)), px = X(rk), py = Y(yv); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
        ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1; ctx.font = "600 12.5px " + C.mono; tag(ctx, C, "fit: slope " + Z.fit.slope.toFixed(2) + ", R² " + Z.fit.r2.toFixed(3), r - 6, t + 26, C.accent2, "right"); ctx.restore();
      }
      var lbl = Z.arr[0][0] + " (" + Z.fr[0].toLocaleString() + ")"; ctx.font = "11.5px " + C.mono; tag(ctx, C, "most common: " + lbl, Math.min(X(1) + 12, r - 160), Y(fr[0]) + 4, C.text, "left");
      ro.textContent = Z.ntok.toLocaleString() + " words, " + Z.types.toLocaleString() + " distinct · top 10 cover " + (Z.top10 * 100).toFixed(1) + "% · top 100 cover " + (Z.top100 * 100).toFixed(1) + "% · " + (Z.hapax * 100).toFixed(0) + "% of distinct words occur once · log-log fit on ranks 1-1000: slope " + Z.fit.slope.toFixed(3) + ", R² " + Z.fit.r2.toFixed(3);
    }
    load();
    return { redraw: draw };
  });

  /* ================================================================== 4. a scaling law you can run in your browser */
  var KS = [50, 100, 200, 400, 800, 1600, 3200, 6400, 12800], ORD = [0, 1, 2, 3, 4], ONAME = ["unigram", "bigram", "trigram", "4-gram", "5-gram"];
  Fig.register("gr-scale", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), selFit = root.querySelector("select"), cv = null, tw = null, quiet = false, D = null, res = {}, busy = false, ks = null;
    var S = { vx: 0, show: [1, 1, 1, 1, 1], fit: 0, m: 7, cross: 0 }, FITO = 3;
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "corpus") load(); else if (n === "view") go({ vx: ctl.get("view") === "log" ? 1 : 0 }, 900, true);
      else if (n === "m") { S.m = ctl.get("m"); draw(); }
    });
    selFit.addEventListener("change", function () { FITO = +selFit.value; draw(); });
    function sync() { quiet = true; setSeg(root, "view", S.vx > 0.5 ? "log" : "lin", ctl); setRange(root, ctl, "m", Math.round(S.m)); selFit.value = String(FITO); quiet = false; }
    function go(t, ms, ui) { tw = moveState(S, t, ms, draw, tw); if (!ui) setTimeout(sync, (ms || 0) + 30); }
    function load() {
      return words(ctl.get("corpus")).then(function (c) { D = c; ks = KS.concat([c.train.length]); if (res[c.key]) { draw(); return; } compute(c); }).catch(function (e) { failed(root, e); });
    }
    function compute(c) {
      busy = true; var out = res[c.key] = {}, oi = 0;
      (function next() {
        var C = ORD[oi], pad = new Array(C + 1).join("^"), cnt = new Map(), ctxc = new Map(), row = [], w, i, s, nextk = 0, K = KS.concat([c.train.length]);
        for (w = 0; w < c.train.length; w++) {
          s = pad + c.train[w] + "$";
          for (i = C; i < s.length; i++) { var cx = s.substr(i - C, C), key = cx + "|" + s[i]; cnt.set(key, (cnt.get(key) || 0) + 1); ctxc.set(cx, (ctxc.get(cx) || 0) + 1); }
          if (w + 1 === K[nextk]) {
            var loss = 0, n = 0, t, j;
            for (t = 0; t < c.test.length; t++) { var s2 = pad + c.test[t] + "$"; for (j = C; j < s2.length; j++) { var c2 = s2.substr(j - C, C); loss -= Math.log2(((cnt.get(c2 + "|" + s2[j]) || 0) + 0.1) / ((ctxc.get(c2) || 0) + 0.1 * c.V)); n++; } }
            row.push(loss / n); nextk++;
          }
        }
        out[C] = row; draw(); oi++; if (oi < ORD.length) setTimeout(next, 0); else busy = false;
      })();
    }
    function fitOn(C, m) { var L = res[D.key][C]; if (!L || L.length < m) return null; var f = ols(ks.slice(0, m).map(Math.log), L.slice(0, m).map(Math.log)); f.pred = Math.exp(f.icpt + f.slope * Math.log(ks[ks.length - 1])); f.actual = L[L.length - 1]; f.miss = (f.pred - f.actual) / f.actual; return f; }
    Fig.stepper(root, [
      "Does adding data help? Here is a real experiment, done live. Take the shuffled training names, build a count table from the first \\(k\\) of them (from 50 up to 28,830), and measure the loss on 3,203 names held out the whole time. Five models: the unigram, bigram, trigram, 4-gram and 5-gram. The <b>unigram is flat</b>: it only learns 27 frequencies, and has learned them after a few hundred names. The <b>bigram</b> improves, then <b>flattens near 3.55 bits</b>: it has only 729 numbers, so more data cannot teach it more. The longer ones keep going.",
      "Now the same plot with both axes logarithmic (a log-log plot). The curves of the 4-gram and 5-gram are close to <b>straight lines</b> over almost two orders of magnitude of data, with slopes of about \\(-0.07\\) and \\(-0.065\\): loss \\(\\approx a \\cdot k^{-\\alpha}\\), a power law, with a small exponent \\(\\alpha\\).",
      "Look at where the curves cross. With under about 1,000 names the bigram is the best model, since the bigger tables are mostly empty and guessing. At about 950 names the trigram overtakes it; at about 5,600 the 4-gram overtakes the trigram; and the 5-gram has not yet caught the 4-gram with all 28,830 names. <b>A bigger model only pays off with enough data</b>, and that is why scaling studies train models of every size on every amount of data and plot the whole family.",
      "The fit gives you a prediction. Fit a straight line to the 4-gram using only the first 7 sizes (up to 3,200 names; the dashed line and the hollow dot) and extrapolate to 28,830 names. Predicted loss: 3.079 bits. Actual: 3.022. The miss is <b>+1.9%</b>: a scaling law doing its job.",
      "The same procedure on the 5-gram, again from the first 7 sizes (\\(R^2 = 0.96\\), a good fit): predicted 3.431, actual 3.067, a miss of <b>+11.9%</b>. The data fit the line well and the line still failed to predict the future. A straight line on a log-log plot is a summary of the range you saw, and the prediction is only as good as the assumption that nothing else changes."
    ], function (i) {
      var need = "names", run = function () {
        if (i === 0) go({ vx: 0, fit: 0, m: 7, cross: 0 }, 800); else if (i === 1) go({ vx: 1, fit: 0, m: 7, cross: 0 }, 1100); else if (i === 2) go({ vx: 1, fit: 0, m: 7, cross: 1 }, 800);
        else if (i === 3) { FITO = 3; go({ vx: 1, fit: 1, m: 7, cross: 0 }, 900); } else { FITO = 4; go({ vx: 1, fit: 1, m: 7, cross: 0 }, 900); }
        selFit.value = String(FITO);
      };
      if (!D || D.key !== need) { setSeg(root, "corpus", need, ctl); load().then(run); } else run();
    }, { hold: 7200 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 520 : 440; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50 || !D || !res[D.key]) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, t1 = Math.max(0, Math.min(1, S.vx)), R = res[D.key], i, o;
      ctx.clearRect(0, 0, W, H0);
      var all = []; ORD.forEach(function (c) { (R[c] || []).forEach(function (v) { all.push(v); }); }); if (!all.length) return;
      var lo = Math.floor(Math.min.apply(null, all) * 10) / 10 - 0.1, hi = Math.ceil(Math.max.apply(null, all) * 10) / 10 + 0.1;
      var l = 58, r = wide ? W - 150 : W - 20, t = 26, b = H0 - (wide ? 46 : 120), K0 = ks[0], K1 = ks[ks.length - 1];
      function X(k) { return Fig.lerp(l + (r - l) * (k - K0) / (K1 - K0), l + (r - l) * Math.log(k / K0) / Math.log(K1 / K0), t1); }
      function Y(v) { return Fig.lerp(b - (b - t) * (v - lo) / (hi - lo), b - (b - t) * Math.log(v / lo) / Math.log(hi / lo), t1); }
      ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(l, t); ctx.lineTo(l, b); ctx.lineTo(r, b); ctx.stroke(); ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono;
      for (var v = Math.ceil(lo); v <= hi; v += (hi - lo > 2.5 ? 1 : 0.5)) { ctx.fillText(v.toFixed(1), 20, Y(v) + 4); ctx.strokeStyle = Fig.alpha(C.line, 0.4); ctx.beginPath(); ctx.moveTo(l, Y(v)); ctx.lineTo(r, Y(v)); ctx.stroke(); }
      ctx.textAlign = "center"; ctx.save(); ctx.globalAlpha = 1 - t1; ctx.fillStyle = C.muted; [0, 10000, 20000].forEach(function (k) { if (k >= K0) ctx.fillText(k.toLocaleString(), X(k), b + 16); }); ctx.fillText("0", X(K0), b + 16); ctx.restore();
      ctx.save(); ctx.globalAlpha = t1; ctx.fillStyle = C.muted; [100, 1000, 10000].forEach(function (k) { ctx.fillText(k.toLocaleString(), X(k), b + 16); ctx.strokeStyle = Fig.alpha(C.line, 0.4); ctx.beginPath(); ctx.moveTo(X(k), t); ctx.lineTo(X(k), b); ctx.stroke(); }); ctx.restore();
      ctx.fillStyle = C.muted; ctx.fillText("training names used" + (t1 > 0.5 ? " (log scale)" : ""), (l + r) / 2, b + 34); ctx.textAlign = "left"; ctx.fillText("held-out loss, bits per letter" + (t1 > 0.5 ? " (log scale)" : ""), 8, t - 10);
      var cols = [C.muted, C.accent3, C.accent, C.accent2, C.accent4];
      ORD.forEach(function (c, ci) {
        var L = R[c]; if (!L) return; ctx.strokeStyle = cols[ci]; ctx.lineWidth = 2.4; ctx.beginPath();
        L.forEach(function (val, j) { var x = X(ks[j]), y = Y(val); if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }); ctx.stroke(); ctx.lineWidth = 1;
        L.forEach(function (val, j) { ctx.fillStyle = cols[ci]; ctx.beginPath(); ctx.arc(X(ks[j]), Y(val), 3, 0, 7); ctx.fill(); });
        var ly = Y(L[L.length - 1]); ctx.fillStyle = cols[ci]; ctx.font = "11.5px " + C.mono; if (wide) ctx.fillText(ONAME[ci], r + 10, ly + 4);
      });
      if (!wide) { ORD.forEach(function (c, ci) { ctx.fillStyle = cols[ci]; ctx.font = "11.5px " + C.mono; ctx.fillRect(l + ci * 100, b + 50, 10, 10); ctx.fillText(ONAME[ci], l + ci * 100 + 15, b + 59); }); }
      if (S.cross > 0.02) {   // where a bigger table starts to beat the smaller one
        ctx.save(); ctx.globalAlpha = S.cross; [1, 2, 3].forEach(function (c, q) {
          var A = R[c - 1], B = R[c]; if (!A || !B) return; var j = 0; while (j < A.length && !(B[j] < A[j])) j++; if (j === 0 || j >= A.length) return;
          var d0 = A[j - 1] - B[j - 1], d1 = A[j] - B[j], f0 = d0 / (d0 - d1), kx = Math.exp(Math.log(ks[j - 1]) + f0 * (Math.log(ks[j]) - Math.log(ks[j - 1]))), yv = A[j - 1] + f0 * (A[j] - A[j - 1]);
          ctx.setLineDash([2, 4]); ctx.strokeStyle = cols[c]; ctx.beginPath(); ctx.moveTo(X(kx), t); ctx.lineTo(X(kx), b); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = cols[c]; ctx.beginPath(); ctx.arc(X(kx), Y(yv), 5, 0, 7); ctx.fill();
          ctx.font = "11px " + C.mono; tag(ctx, C, ONAME[c] + " overtakes the " + ONAME[c - 1] + " at about " + (Math.round(kx / 100) * 100).toLocaleString() + " names", Math.min(X(kx) + 8, r - 4), t + 14 + q * 18, cols[c], X(kx) + 8 > r - 250 ? "right" : "left");
        }); ctx.restore();
      }
      var f = S.fit > 0.02 ? fitOn(FITO, Math.round(S.m)) : null;
      if (f) {
        ctx.save(); ctx.globalAlpha = S.fit; var col = cols[FITO]; ctx.strokeStyle = C.text; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.beginPath();
        for (i = 0; i <= 60; i++) { var kk = K0 * Math.pow(K1 / K0, i / 60), yy = Math.exp(f.icpt + f.slope * Math.log(kk)); if (i === 0) ctx.moveTo(X(kk), Y(yy)); else ctx.lineTo(X(kk), Y(yy)); }
        ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
        var xs = ks.slice(0, Math.round(S.m)), xe = X(xs[xs.length - 1]); ctx.strokeStyle = Fig.alpha(C.text, 0.5); ctx.beginPath(); ctx.moveTo(xe, t); ctx.lineTo(xe, b); ctx.stroke();
        ctx.font = "11px " + C.mono; tag(ctx, C, "fitted on these", xe - 6, t + 12, C.text2, "right");
        ctx.fillStyle = C.page; ctx.strokeStyle = C.text; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(K1), Y(f.pred), 6, 0, 7); ctx.fill(); ctx.stroke(); ctx.lineWidth = 1;
        ctx.font = "600 12px " + C.mono; tag(ctx, C, "predicted " + f.pred.toFixed(3) + " · actual " + f.actual.toFixed(3) + " · miss " + (f.miss >= 0 ? "+" : "") + (f.miss * 100).toFixed(1) + "%", Math.min(X(K1) - 10, r - 4), Math.max(Y(f.pred) - 16, t + 30), C.text, "right"); ctx.restore();
      }
      if (busy) { ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText("training the tables in your browser…", W - 260, 14); }
      var d = R[FITO] && S.fit > 0.02 ? fitOn(FITO, Math.round(S.m)) : null;
      ro.textContent = (D.key === "names" ? "English names" : "Kannada words") + " · held-out loss at " + K1.toLocaleString() + " names: " + ORD.map(function (c) { return R[c] ? ONAME[c] + " " + R[c][R[c].length - 1].toFixed(3) : ""; }).join(", ") + (d ? " · " + ONAME[FITO] + " fitted on the first " + Math.round(S.m) + " sizes: exponent " + (-d.slope).toFixed(3) + ", R² " + d.r2.toFixed(3) + ", predicted " + d.pred.toFixed(3) + " vs actual " + d.actual.toFixed(3) + " (" + (d.miss >= 0 ? "+" : "") + (d.miss * 100).toFixed(1) + "%)" : "");
    }
    load();
    return { redraw: draw };
  });

  /* ================================================================== 5. chains of steps decay exponentially */
  Fig.register("gr-chain", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, NM = null;
    var S = { u: 2, ly: 0, nm: 0 };
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "u") { S.u = ctl.get("u"); draw(); } else if (n === "view") go({ ly: ctl.get("view") === "log" ? 1 : 0 }, 900, true);
    });
    function p() { return 1 - Math.pow(10, -S.u); }
    function sync() { quiet = true; setRange(root, ctl, "u", Math.round(S.u * 100) / 100); setSeg(root, "view", S.ly > 0.5 ? "log" : "lin", ctl); quiet = false; }
    function go(t, ms, ui) { tw = moveState(S, t, ms, draw, tw); if (!ui) setTimeout(sync, (ms || 0) + 30); }
    fetchText("/assets/data/names.txt").then(function (t) {
      var w = t.split(/\s+/).filter(Boolean), V = 27, N = {}, R = {}, pts = [], i, j;
      w.forEach(function (x) { var s = "." + x + "."; for (i = 0; i + 1 < s.length; i++) { var k = s[i] + s[i + 1]; N[k] = (N[k] || 0) + 1; R[s[i]] = (R[s[i]] || 0) + 1; } });
      w.forEach(function (x, idx) { var s = "." + x + ".", lp = 0; for (j = 0; j + 1 < s.length; j++) lp += lg10(N[s[j] + s[j + 1]] / R[s[j]]); pts.push([x.length + 1, lp, idx]); });
      var f = ols(pts.map(function (q) { return q[0]; }), pts.map(function (q) { return q[1]; })); NM = { pts: pts, fit: f, n: pts.length }; draw();
    }).catch(function (e) { failed(root, e); });
    Fig.stepper(root, [
      "A task made of \\(n\\) steps in a row, each of which must come out right. Suppose each step is right with probability \\(p = 0.99\\). The chance that <b>all</b> \\(n\\) are right is \\(p^n\\), by the chain rule of the first post (independent steps multiply). After 10 steps: 90.4%. After 100: <b>36.6%</b>. After 1,000: 0.004%. A step that is almost always right is not enough.",
      "The chain loses half its chance of survival every \\(\\ln 0.5 / \\ln p\\) steps. For \\(p = 0.99\\) that half-life is 69 steps. Make the steps ten times more reliable (\\(p = 0.999\\)) and the half-life becomes ten times longer, 693 steps, not infinitely long. Move the reliability slider to see how.",
      "Switch the vertical axis to logarithmic. The curve \\(p^n\\) becomes a <b>straight line</b>: its logarithm is \\(n \\ln p\\), which is linear in \\(n\\). This is exactly how to recognise exponential decay: a line on a log axis, whose slope is \\(\\ln p\\), the log-reliability of one step.",
      "Now real data. Each dot is one of the 32,033 names: its length on the horizontal axis, and on the vertical axis the base-10 logarithm of its probability under the bigram model (a log axis again, since the probabilities span 17 orders of magnitude). The cloud is a <b>straight band</b>: a name's probability decays exponentially with its length.",
      "The fitted line falls by 1.04 units of log₁₀ per extra letter, which is a factor \\(10^{-1.04} \\approx 1/11\\). Each additional letter makes the name about 11 times less probable. That is the perplexity of the third post doing its job: a per-letter perplexity of about 11.6 means exactly \"a factor of 11.6 per symbol\". <b>Perplexity is the base of an exponential decay.</b>"
    ], function (i) {
      if (i === 0) go({ u: 2, ly: 0, nm: 0 }, 800); else if (i === 1) go({ u: 3, ly: 0, nm: 0 }, 1000); else if (i === 2) go({ u: 2, ly: 1, nm: 0 }, 1100); else go({ u: 2, ly: 1, nm: 1 }, 900);
    }, { hold: 7000 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 800 : 400; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, pp = p(), ly = S.ly, nm = S.nm, i;
      ctx.clearRect(0, 0, W, H0);
      var pw = wide ? (W - 80) / 2 : W - 40, ph = wide ? H0 - 100 : (H0 - 190) / 2, ax = 52, ay = 44;
      // panel A: p^n
      var l = ax, r = l + pw - 20, t = ay, b = t + ph, NMAXC = 1000, LMIN = -5;
      function X(n) { return l + (r - l) * n / NMAXC; }
      function Y(v) { return Fig.lerp(b - (b - t) * v, b - (b - t) * (Math.max(lg10(Math.max(v, 1e-12)), LMIN) - LMIN) / (0 - LMIN), ly); }
      ctx.save(); ctx.globalAlpha = 1 - 0.7 * nm;
      ctx.fillStyle = C.text; ctx.font = "600 13.5px " + C.head; ctx.fillText("chance that all n steps are right (p = " + pp.toFixed(4) + ")", ax - 30, 22);
      ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(l, t); ctx.lineTo(l, b); ctx.lineTo(r, b); ctx.stroke(); ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono;
      ctx.save(); ctx.globalAlpha *= 1 - ly; [0, 0.5, 1].forEach(function (v) { ctx.fillText((v * 100) + "%", 8, Y(v) + 4); ctx.strokeStyle = Fig.alpha(C.line, 0.4); ctx.beginPath(); ctx.moveTo(l, Y(v)); ctx.lineTo(r, Y(v)); ctx.stroke(); }); ctx.restore();
      ctx.save(); ctx.globalAlpha *= ly; [-5, -4, -3, -2, -1, 0].forEach(function (e) { ctx.fillText(e === 0 ? "100%" : "10^" + e, 4, Y(Math.pow(10, e)) + 4); ctx.strokeStyle = Fig.alpha(C.line, 0.4); ctx.beginPath(); ctx.moveTo(l, Y(Math.pow(10, e))); ctx.lineTo(r, Y(Math.pow(10, e))); ctx.stroke(); }); ctx.restore();
      ctx.textAlign = "center"; [0, 250, 500, 750, 1000].forEach(function (n) { ctx.fillText(String(n), X(n), b + 16); }); ctx.fillText("number of steps n", (l + r) / 2, b + 33); ctx.textAlign = "left";
      ctx.strokeStyle = C.accent; ctx.lineWidth = 2.8; ctx.beginPath();
      for (i = 0; i <= 200; i++) { var n = NMAXC * i / 200, y = Y(Math.pow(pp, n)); if (i === 0) ctx.moveTo(X(n), y); else ctx.lineTo(X(n), y); } ctx.stroke(); ctx.lineWidth = 1;
      var half = Math.log(0.5) / Math.log(pp);
      if (half <= NMAXC) { ctx.setLineDash([4, 4]); ctx.strokeStyle = C.accent2; ctx.beginPath(); ctx.moveTo(X(half), b); ctx.lineTo(X(half), Y(0.5)); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = C.accent2; ctx.beginPath(); ctx.arc(X(half), Y(0.5), 5, 0, 7); ctx.fill(); ctx.font = "11.5px " + C.mono; tag(ctx, C, "half-life " + half.toFixed(half < 10 ? 1 : 0) + " steps", Math.min(X(half) + 8, r - 110), Y(0.5) - 10, C.accent2, "left"); }
      ctx.font = "11.5px " + C.mono; [10, 100, 1000].forEach(function (n, q) { var v = Math.pow(pp, n); tag(ctx, C, "after " + n + " steps: " + (v >= 0.0001 ? (v * 100).toFixed(v < 0.1 ? 2 : 1) + "%" : (v * 100).toExponential(1) + "%"), r - 6, t + 16 + q * 18 + (ly > 0.5 ? 0 : 0), C.text2, "right"); });
      ctx.restore();
      // panel B: the names
      if (nm > 0.01 && NM) {
        var l2 = wide ? l + pw + 50 : l + 6, t2 = wide ? t : b + 92, b2 = t2 + ph, r2 = wide ? W - 30 : r, LO = -18, HI = 0;
        function X2(n) { return l2 + (r2 - l2) * (n - 1) / 16; } function Y2(v) { return b2 - (b2 - t2) * (v - LO) / (HI - LO); }
        ctx.save(); ctx.globalAlpha = nm; ctx.fillStyle = C.text; ctx.font = "600 13.5px " + C.head; ctx.fillText("the 32,033 names: log₁₀ of the probability, by length", l2 - 20, t2 - 22);
        ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(l2, t2); ctx.lineTo(l2, b2); ctx.lineTo(r2, b2); ctx.stroke(); ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono;
        [0, -4, -8, -12, -16].forEach(function (e) { ctx.fillText(e === 0 ? "1" : "10^" + e, l2 - 42, Y2(e) + 4); ctx.strokeStyle = Fig.alpha(C.line, 0.4); ctx.beginPath(); ctx.moveTo(l2, Y2(e)); ctx.lineTo(r2, Y2(e)); ctx.stroke(); });
        ctx.textAlign = "center"; [2, 4, 6, 8, 10, 12, 14, 16].forEach(function (n) { ctx.fillText(String(n), X2(n), b2 + 16); }); ctx.fillText("symbols in the name (including the end)", (l2 + r2) / 2, b2 + 33); ctx.textAlign = "left";
        ctx.fillStyle = Fig.alpha(C.accent3, 0.14); var rj = Fig.rng(5);
        for (i = 0; i < NM.pts.length; i += 1) { var q = NM.pts[i]; ctx.beginPath(); ctx.arc(X2(q[0]) + (rj() - 0.5) * 9, Y2(q[1]), 2.1, 0, 7); ctx.fill(); }
        var f = NM.fit; ctx.strokeStyle = C.accent2; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(X2(2), Y2(f.icpt + f.slope * 2)); ctx.lineTo(X2(16), Y2(f.icpt + f.slope * 16)); ctx.stroke(); ctx.lineWidth = 1;
        ctx.font = "600 12.5px " + C.mono; tag(ctx, C, "slope " + f.slope.toFixed(2) + " per letter → ×" + Math.pow(10, f.slope).toFixed(3) + " (about 1/" + (1 / Math.pow(10, f.slope)).toFixed(1) + ")", r2 - 6, t2 + 16, C.accent2, "right"); ctx.restore();
      }
      var f2 = NM ? NM.fit : null;
      ro.textContent = "p = " + pp.toFixed(4) + " · chance after 10 / 100 / 1000 steps: " + [10, 100, 1000].map(function (n) { return (Math.pow(pp, n) * 100).toPrecision(3) + "%"; }).join(" / ") + " · half-life " + (Math.log(0.5) / Math.log(pp)).toFixed(1) + " steps" + (f2 ? " · names: log10 P falls " + (-f2.slope).toFixed(3) + " per letter (a factor of " + (1 / Math.pow(10, f2.slope)).toFixed(1) + "), R² " + f2.r2.toFixed(3) : "");
    }
    draw();
    return { redraw: draw };
  });
})();
