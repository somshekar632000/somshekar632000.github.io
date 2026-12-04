/* Figures for "Basics: Logits, Softmax and Temperature".
 * Data: 32,033 English names (Karpathy's makemore, MIT licence) and 28,425 Kannada words from FLORES-200 (CC BY-SA 4.0). */
(function () {
  "use strict";
  var Fig = window.Fig, cache = {}, LN2 = Math.LN2;

  /* ---------------------------------------------------------------- shared helpers */
  function corpus(key) {
    var url = key === "kannada" ? "/assets/data/kannada-words.txt" : "/assets/data/names.txt";
    if (!cache[key]) cache[key] = fetch(url).then(function (r) { if (!r.ok) throw new Error(url + " " + r.status); return r.text(); }).then(function (t) {
      var words = t.split(/\s+/).filter(Boolean), set = {};
      words.forEach(function (w) { Array.from(w).forEach(function (c) { set[c] = 1; }); });
      var chars = ["."].concat(Object.keys(set).sort()), V = chars.length, stoi = {};
      chars.forEach(function (c, k) { stoi[c] = k; });
      var N = new Float64Array(V * V), Ntr = new Float64Array(V * V), R = new Float64Array(V), test = [];
      words.forEach(function (w, wi) {
        var s = [0]; Array.from(w).forEach(function (c) { s.push(stoi[c]); }); s.push(0);
        for (var i = 0; i + 1 < s.length; i++) {
          N[s[i] * V + s[i + 1]]++; R[s[i]]++;
          if (wi % 10 === 0) test.push([s[i], s[i + 1]]); else Ntr[s[i] * V + s[i + 1]]++;
        }
      });
      return { key: key, chars: chars, V: V, stoi: stoi, N: N, Ntr: Ntr, R: R, test: test };
    });
    return cache[key];
  }
  function failed(root, e) { var s = root.querySelector(".fig-stage"); if (s) s.innerHTML = '<p style="padding:16px;color:var(--danger)">Could not load data: ' + Fig.esc(e.message) + "</p>"; }
  function show(c) { return c === "." ? "end" : c; }
  function ctxName(c) { return c === "." ? "the start" : c; }
  function lse(z) { var m = -Infinity, i, s = 0; for (i = 0; i < z.length; i++) if (z[i] > m) m = z[i]; if (m === -Infinity) return -Infinity; for (i = 0; i < z.length; i++) s += Math.exp(z[i] - m); return m + Math.log(s); }
  function softmax(z, T) {       // the safe way: subtract the largest score first
    var m = -Infinity, i, s = 0, out = new Array(z.length);
    for (i = 0; i < z.length; i++) if (z[i] > m) m = z[i];
    for (i = 0; i < z.length; i++) { out[i] = Math.exp((z[i] - m) / (T || 1)); s += out[i]; }
    for (i = 0; i < z.length; i++) out[i] /= s;
    return out;
  }
  function entropyBits(p) { var h = 0; for (var i = 0; i < p.length; i++) if (p[i] > 0) h -= p[i] * Math.log(p[i]) / LN2; return h; }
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
  function wrap(ctx, text, x, y, maxW, lh) {
    var words = text.split(" "), line = "";
    words.forEach(function (w) { var t = line ? line + " " + w : w; if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, y); y += lh; line = w; } else line = t; });
    if (line) { ctx.fillText(line, x, y); y += lh; }
    return y;
  }
  // move a state object towards a target; numbers and arrays of numbers are interpolated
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
    if (a === 0) return "0"; if (!isFinite(x)) return x > 0 ? "∞" : "-∞";
    if (a >= 1e6 || a < 1e-3) { var e = Math.floor(Math.log10(a)); return (x / Math.pow(10, e)).toFixed(1) + "e" + e; }
    if (a >= 100) return Math.round(x).toLocaleString(); if (a >= 10) return x.toFixed(1); return x.toFixed(2);
  }

  /* ================================================================== 1. why exp? */
  Fig.register("sm-why", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false;
    var LAB = ["u", "end", "a", "i"], S = { z: [2, 1, 0.5, -1], s: 0, f: [1, 0, 0, 0] };
    var REC = [
      { name: "divide by the total", f: function (x) { return x; } },
      { name: "clip at 0, then divide", f: function (x) { return Math.max(x, 0); } },
      { name: "square, then divide", f: function (x) { return x * x; } },
      { name: "exp, then divide", f: Math.exp }
    ];
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n.charAt(0) === "z") { S.z[+n.slice(1)] = ctl.get(n); draw(); }
      else if (n === "s") { S.s = ctl.get("s"); draw(); }
      else if (n === "action:reset") go({ z: [2, 1, 0.5, -1], s: 0, f: [1, 1, 1, 1] }, 600);
    });
    function probs(k, z) { var v = z.map(REC[k].f), s = 0, i; for (i = 0; i < v.length; i++) s += v[i]; if (!(Math.abs(s) > 1e-9)) return null; return v.map(function (x) { return x / s; }); }
    function tests(k) {
      var z = S.z.map(function (x) { return x + S.s; }), p = probs(k, z), p10 = probs(k, z.map(function (x) { return x + 10; })), i, j, ok1 = !!p, ok2 = !!p, ok3 = !!p && !!p10;
      if (p) for (i = 0; i < 4; i++) { if (!(p[i] > 1e-9)) ok1 = false; for (j = 0; j < 4; j++) if (z[i] > z[j] + 1e-9 && !(p[i] > p[j] + 1e-12)) ok2 = false; }
      if (ok3) for (i = 0; i < 4; i++) if (Math.abs(p[i] - p10[i]) > 1e-6) ok3 = false;
      return { p: p, t: [ok1, ok2, ok3] };
    }
    function sync() { quiet = true; S.z.forEach(function (v, i) { setRange(root, ctl, "z" + i, Math.round(v * 10) / 10); }); setRange(root, ctl, "s", Math.round(S.s * 10) / 10); quiet = false; }
    function go(t, ms) { tw = moveState(S, t, ms, function () { draw(); }, tw); setTimeout(sync, (ms || 0) + 30); }
    Fig.stepper(root, [
      "After the letter q, a model has produced four raw scores: \\(u\\) 2, <b>end</b> 1, \\(a\\) 0.5, \\(i\\) \\(-1\\). We need probabilities: positive, adding up to 1, with higher scores getting higher probabilities. First recipe: divide each score by the total (2.5). The letter i gets <b>\\(-40\\%\\)</b>. A negative probability is not a thing.",
      "Second recipe: clip anything below zero to zero, then divide. No negatives now, but i gets exactly 0. A letter with probability 0 that then shows up costs infinitely many bits (Basics 2). And if every score is negative, the total is 0 and you cannot divide at all.",
      "Third recipe: square the scores. Everything is positive. But the score \\(-1\\) became 1, so the letter with the <b>lowest</b> score now ties with end, whose score was higher. Squaring forgets the sign, and so the ranking.",
      "Fourth recipe: \\(e^{\\text{score}}\\) (exp), then divide. The exponential is positive for every input and increasing, so the ranking survives: 61%, 22%, 14%, 3%. It passes the first two tests.",
      "The third test: add 10 to every score. The first three recipes now give completely different answers, because they care about the scores themselves. The exponential does not: adding 10 multiplies every \\(e^{\\text{score}}\\) by the same \\(e^{10}\\), and that factor cancels when you divide. <b>Only the differences between scores matter.</b>",
      "That is why softmax is built on \\(e^{z}\\): it turns <b>adding</b> into <b>multiplying</b>. Scores that add up become odds that multiply, and the next figure shows that this is exactly how evidence behaves. Try your own scores below."
    ], function (i) {
      var z = [2, 1, 0.5, -1];
      if (i === 0) go({ z: z, s: 0, f: [1, 0, 0, 0] }, 700); else if (i === 1) go({ z: z, s: 0, f: [1, 1, 0, 0] }, 700);
      else if (i === 2) go({ z: z, s: 0, f: [1, 1, 1, 0] }, 700); else if (i === 3) go({ z: z, s: 0, f: [1, 1, 1, 1] }, 700);
      else if (i === 4) go({ z: z, s: 10, f: [1, 1, 1, 1] }, 1400); else go({ z: z, s: 0, f: [0.35, 0.35, 0.35, 1] }, 900);
    }, { hold: 6600 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 700 : 372; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, k, i, out = [];
      ctx.clearRect(0, 0, W, H0);
      var cols = wide ? 4 : 2, cw = (W - 24) / cols, ch = wide ? H0 - 12 : (H0 - 12) / 2;
      for (k = 0; k < 4; k++) {
        var cx = 12 + (k % cols) * cw, cy = 6 + (wide ? 0 : Math.floor(k / 2) * ch), r = tests(k), p = r.p, col = k === 3 ? C.accent : C.text2;
        ctx.save(); ctx.globalAlpha = 0.14 + 0.86 * S.f[k];
        ctx.strokeStyle = C.line; ctx.strokeRect(cx + 4.5, cy + 4.5, cw - 9, ch - 9);
        ctx.fillStyle = k === 3 ? C.accent : C.text; ctx.font = "600 14px " + C.head; ctx.fillText(REC[k].name, cx + 14, cy + 28);
        var top = cy + 50, base = top + 118, bot = base + 66, bw = (cw - 40) / 4;
        ctx.strokeStyle = C.line2; ctx.beginPath(); ctx.moveTo(cx + 14, base); ctx.lineTo(cx + cw - 14, base); ctx.stroke();
        var sc = 118 / 0.8;
        for (i = 0; i < 4; i++) {
          var bx = cx + 20 + i * bw, z = S.z[i] + S.s;
          if (p) {
            var v = p[i], y = Math.max(base - v * sc, top - 14), neg = v < -1e-9, zero = Math.abs(v) < 1e-9;
            ctx.fillStyle = neg ? C.danger : zero ? C.danger : Fig.alpha(C.accent3, 0.9); ctx.fillRect(bx + 4, Math.min(y, base), bw - 12, Math.max(Math.abs(base - y), zero ? 2 : 0));
            ctx.fillStyle = neg || zero ? C.danger : C.text; ctx.font = "11.5px " + C.mono; ctx.textAlign = "center";
            ctx.fillText((v * 100).toFixed(v < 0 ? 0 : 1) + "%", bx + bw / 2 - 2, (neg ? y + 14 : y - 6));
          }
          ctx.textAlign = "center"; ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText(LAB[i], bx + bw / 2 - 2, bot + 12); ctx.fillStyle = C.text2; ctx.fillText(z.toFixed(1), bx + bw / 2 - 2, bot + 26); ctx.textAlign = "left";
        }
        if (!p) { ctx.fillStyle = C.danger; ctx.font = "600 14px " + C.mono; ctx.textAlign = "center"; ctx.fillText("total is 0: cannot divide", cx + cw / 2, (top + base) / 2); ctx.textAlign = "left"; }
        var names = ["all positive", "higher score, higher probability", "adding 10 changes nothing"], ty = bot + 46;
        ctx.font = "11.5px " + C.body;
        for (i = 0; i < 3; i++) { ctx.fillStyle = r.t[i] ? C.accent : C.danger; ctx.fillText(r.t[i] ? "✓" : "✗", cx + 14, ty + i * 19); ctx.fillStyle = r.t[i] ? C.text2 : C.text; ctx.fillText(names[i], cx + 32, ty + i * 19); }
        ctx.restore();
        out.push(REC[k].name + ": " + r.t.map(function (x) { return x ? "pass" : "fail"; }).join("/"));
      }
      ro.textContent = "scores " + S.z.map(function (v, j) { return LAB[j] + " " + (v + S.s).toFixed(1); }).join(", ") + " · tests (positive / ranking kept / shift-proof): " + out.join(" · ");
    }
    draw();
    return { redraw: draw };
  });

  /* ================================================================== 2. logits are log-odds: evidence adds */
  Fig.register("sm-odds", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false;
    var S = { p0: 1, tp: 95, fp: 2, l2: 3, l3: 0.25, r: 0, nines: 0 };
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "action:next") go({ r: Math.min(3, Math.round(S.r) + 1), nines: 0 }, 600);
      else if (n === "action:reset") go({ r: 0, nines: 0, p0: 1, tp: 95, fp: 2, l2: 3, l3: 0.25 }, 600);
      else { S[n] = ctl.get(n); draw(); }
    });
    var sig = function (x) { return 1 / (1 + Math.exp(-x)); };
    function items() { return [Math.log((S.p0 / 100) / (1 - S.p0 / 100)), Math.log((S.tp / 100) / (S.fp / 100)), Math.log(S.l2), Math.log(S.l3)]; }
    function score() { var it = items(), s = it[0], i; for (i = 1; i < 4; i++) s += it[i] * Math.max(0, Math.min(1, S.r - (i - 1))); return s; }
    function sync() { quiet = true; ["p0", "tp", "fp", "l2", "l3"].forEach(function (k) { setRange(root, ctl, k, Math.round(S[k] * 100) / 100); }); quiet = false; }
    function go(t, ms) { tw = moveState(S, t, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); }
    Fig.stepper(root, [
      "A site gets 10,000 posts, and 1 in 100 is abusive. Before looking at any post, the probability of abuse is 1%. In <b>odds</b> that is 1 to 99, and the <b>natural logarithm of the odds</b>, the <b>log-odds</b>, is \\(\\ln(1/99) = -4.60\\). That number is the <b>logit</b> of 1%. It is the starting point on the score line.",
      "A classifier flags a post. It flags 95% of abusive posts and 2% of normal ones, so a flag is \\(0.95 / 0.02 = 47.5\\) times more likely if the post is abusive. Log of that ratio: \\(+3.86\\). <b>Add it to the score</b>: \\(-4.60 + 3.86 = -0.73\\). Converting back, the probability is <b>32.4%</b>, the same as the Bayes' rule answer of the first post (95 true flags out of 293).",
      "A second, independent clue, three times more likely if the post is abusive: \\(\\ln 3 = +1.10\\). Add it: \\(-0.73 + 1.10 = 0.37\\), probability <b>59.0%</b>. No new Bayes' rule, no recomputing from scratch: evidence is a sum.",
      "A clue that points the other way, four times more likely in normal posts (ratio 0.25): \\(\\ln 0.25 = -1.39\\). Negative evidence subtracts. The score falls back to \\(-1.02\\), probability 26.5%.",
      "Look at the curve. Probabilities are squeezed near 0 and 1, but on the score line they are spread evenly. Going from 90% to 99% costs 2.4 of evidence, and from 99% to 99.9% costs another 2.3: <b>every extra nine costs the same</b>. This is the reason logits exist. A model's raw scores are log-odds, and softmax is the tool that turns them back into probabilities."
    ], function (i) {
      if (i === 0) go({ r: 0, nines: 0, p0: 1, tp: 95, fp: 2, l2: 3, l3: 0.25 }, 700); else if (i === 1) go({ r: 1, nines: 0 }, 900);
      else if (i === 2) go({ r: 2, nines: 0 }, 900); else if (i === 3) go({ r: 3, nines: 0 }, 900); else go({ r: 0, nines: 1, p0: 50 }, 1100);
    }, { hold: 6800 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 560 : 430; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, it = items(), s = score(), i, LO = -8, HI = 8;
      ctx.clearRect(0, 0, W, H0);
      var l = wide ? 150 : 14, r = W - 20; function X(v) { return l + (r - l) * (v - LO) / (HI - LO); }
      // waterfall
      var rows = [["start", it[0]], ["classifier flags the post", it[1]], ["second clue", it[2]], ["a clue the other way", it[3]]], y0 = 40, rh = 30, cum = 0, shown = 0;
      ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText("evidence, as a score (log-odds, in nats)", l, 18);
      for (i = 0; i < 4; i++) {
        var f = i === 0 ? 1 : Math.max(0, Math.min(1, S.r - (i - 1))), v = rows[i][1] * f, from = cum, to = cum + v, yy = y0 + i * rh; cum = to; if (f <= 0.001) continue; shown = i;
        ctx.save(); ctx.globalAlpha = Math.min(1, f * 1.4);
        ctx.fillStyle = i === 0 ? C.accent3 : v >= 0 ? C.accent : C.danger; ctx.fillRect(Math.min(X(from), X(to)), yy, Math.abs(X(to) - X(from)), rh - 8);
        ctx.fillStyle = C.text; ctx.font = "11.5px " + C.mono; ctx.textAlign = "left";
        var lab = (i === 0 ? "" : v >= 0 ? "+" : "") + v.toFixed(2); tag(ctx, C, lab, Math.max(X(to), X(from)) + 6 > r - 50 ? Math.min(X(to), X(from)) - 50 : Math.max(X(to), X(from)) + 6, yy + rh - 13, C.text, "left");
        if (wide) { ctx.fillStyle = C.text2; ctx.font = "12px " + C.body; ctx.textAlign = "right"; ctx.fillText(rows[i][0], l - 10, yy + rh - 13); ctx.textAlign = "left"; }
        ctx.restore();
      }
      // axis of scores (shared by both plots)
      var axisY = y0 + 4 * rh + 10;
      ctx.strokeStyle = C.line2; ctx.beginPath(); ctx.moveTo(X(0), y0 - 4); ctx.lineTo(X(0), axisY + 4); ctx.stroke();
      // sigmoid
      var pt = axisY + 30, pb = H0 - 36, Y = function (p) { return pb - (pb - pt) * p; };
      ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText("probability = 1 / (1 + e^(−score))", l, pt - 10);
      ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(l, pt); ctx.lineTo(l, pb); ctx.lineTo(r, pb); ctx.stroke();
      [0, 0.5, 1].forEach(function (p) { ctx.strokeStyle = Fig.alpha(C.line, 0.5); ctx.beginPath(); ctx.moveTo(l, Y(p)); ctx.lineTo(r, Y(p)); ctx.stroke(); ctx.fillStyle = C.muted; ctx.textAlign = "right"; ctx.fillText((p * 100) + "%", l - 6, Y(p) + 4); ctx.textAlign = "left"; });
      ctx.strokeStyle = C.accent2; ctx.lineWidth = 2.6; ctx.beginPath();
      for (i = 0; i <= 200; i++) { var sv = LO + (HI - LO) * i / 200, px = X(sv), py = Y(sig(sv)); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
      ctx.stroke(); ctx.lineWidth = 1;
      ctx.fillStyle = C.muted; ctx.textAlign = "center"; for (var t = LO; t <= HI; t += 4) ctx.fillText(String(t), X(t), pb + 15); ctx.fillText("score (logit)", (l + r) / 2, pb + 31); ctx.textAlign = "left";
      if (S.nines > 0.01) {
        ctx.save(); ctx.globalAlpha = S.nines;
        var pr = [0.5, 0.9, 0.99, 0.999];
        pr.forEach(function (p, j) { var sx = X(Math.log(p / (1 - p))); ctx.setLineDash([3, 4]); ctx.strokeStyle = C.accent; ctx.beginPath(); ctx.moveTo(sx, Y(p)); ctx.lineTo(sx, pb); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = C.accent; ctx.beginPath(); ctx.arc(sx, Y(p), 4.5, 0, 7); ctx.fill(); ctx.fillStyle = C.text; ctx.font = "11.5px " + C.mono; ctx.textAlign = "center"; ctx.fillText((p * 100) + "%", sx, Y(p) - 10 - (j === 0 ? 0 : 0)); ctx.textAlign = "left";
          if (j > 0) { var px0 = X(Math.log(pr[j - 1] / (1 - pr[j - 1]))); ctx.strokeStyle = C.accent2; ctx.beginPath(); ctx.moveTo(px0, pb - 10 - j * 0); ctx.lineTo(sx, pb - 10); ctx.stroke(); tag(ctx, C, "+" + (Math.log(p / (1 - p)) - Math.log(pr[j - 1] / (1 - pr[j - 1]))).toFixed(1), (px0 + sx) / 2 + 16, pb - 18, C.accent2, "center"); } });
        ctx.restore();
      }
      var mx = X(Math.max(LO, Math.min(HI, s))), my = Y(sig(s));
      ctx.setLineDash([4, 4]); ctx.strokeStyle = Fig.alpha(C.text, 0.55); ctx.beginPath(); ctx.moveTo(mx, y0 - 4); ctx.lineTo(mx, pb); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = C.danger; ctx.beginPath(); ctx.arc(mx, my, 6.5, 0, 7); ctx.fill();
      ctx.font = "600 13px " + C.mono; var upper = sig(s) > 0.5, rlab = "score " + s.toFixed(2) + "  →  " + (sig(s) * 100).toFixed(sig(s) > 0.995 || sig(s) < 0.005 ? 2 : 1) + "%", rw = ctx.measureText(rlab).width;
      if (upper) tag(ctx, C, rlab, Math.min(mx + 16, r - rw - 8), Math.min(my + 28, pb - 10), C.text, "left"); else tag(ctx, C, rlab, Math.max(mx - 16, l + rw + 8), Math.max(my - 16, pt + 12), C.text, "right");
      ro.textContent = "prior " + S.p0.toFixed(1) + "% (log-odds " + it[0].toFixed(2) + ") · flag: catches " + S.tp.toFixed(0) + "% of abusive, " + S.fp.toFixed(1) + "% of normal (ratio " + (S.tp / S.fp).toFixed(1) + ", log " + it[1].toFixed(2) + ") · total score " + s.toFixed(2) + " → probability " + (sig(s) * 100).toFixed(2) + "%";
    }
    draw();
    return { redraw: draw };
  });

  /* ================================================================== 3. the anatomy of softmax, on real counts */
  Fig.register("sm-anatomy", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), selRow = root.querySelector('select[data-role="row"]'), selTrue = root.querySelector('select[data-role="true"]'), D = null, R = null, cv = null, tw = null, quiet = false;
    var S = { s: 0, a: 1, pn: [1, 0, 0], gap: 0 }, TRUE = -1;
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "corpus") load(null); else if (n === "s") { S.s = ctl.get("s"); draw(); } else if (n === "a") { S.a = ctl.get("a"); draw(); }
      else if (n === "action:reset") go({ s: 0, a: 1, pn: [1, 1, 1], gap: 0 }, 600);
    });
    selRow.addEventListener("change", function () { pick(+selRow.value); });
    selTrue.addEventListener("change", function () { TRUE = +selTrue.value; draw(); });
    function load(want) {
      return corpus(ctl.get("corpus")).then(function (c) {
        D = c; var o = "", best = 1, a;
        for (a = 0; a < c.V; a++) if (c.R[a] > 0) { o += '<option value="' + a + '">after ' + Fig.esc(ctxName(c.chars[a])) + "</option>"; if (a && c.R[a] > c.R[best]) best = a; }
        selRow.innerHTML = o; var a0 = want != null ? want : (c.key === "names" ? c.stoi.q : best); selRow.value = String(a0); pick(a0);
      }).catch(function (e) { failed(root, e); });
    }
    function pick(a) {
      var V = D.V, idx = [], b;
      for (b = 0; b < V; b++) if (D.N[a * V + b] > 0) idx.push(b);
      idx.sort(function (u, v) { return D.N[a * V + v] - D.N[a * V + u]; });
      R = { a: a, idx: idx, n: idx.map(function (b) { return D.N[a * V + b]; }), tot: D.R[a] };
      selTrue.innerHTML = idx.slice(0, 8).map(function (b, i) { return '<option value="' + i + '">true next: ' + Fig.esc(show(D.chars[b])) + "</option>"; }).join(""); TRUE = 0; selTrue.value = "0"; draw();
    }
    function sync() { quiet = true; setRange(root, ctl, "s", Math.round(S.s * 10) / 10); setRange(root, ctl, "a", Math.round(S.a * 100) / 100); quiet = false; }
    function go(t, ms) { tw = moveState(S, t, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); }
    Fig.stepper(root, [
      "After the letter q, counting the names gave this table: u follows q 206 times, the name ends 28 times, a 13, i 13, and so on, 272 cases in all. Take the natural logarithm of every count. These numbers, \\(\\ln 206 = 5.33\\), \\(\\ln 28 = 3.33\\), \\(\\ln 13 = 2.56\\), are the <b>scores</b> (<b>logits</b>) of the model.",
      "Now apply the exponential. It undoes the logarithm: \\(e^{5.33}\\) is 206 again, \\(e^{3.33}\\) is 28. The second panel is just the counts, one for each letter.",
      "Divide each by their total, 272. These are the probabilities: 75.7% for u, 10.3% for end. This is the <b>softmax</b> of the scores: exponentiate, then normalize. It is exactly the counted table of the likelihood post, so <b>counting is softmax applied to log-counts</b>.",
      "Add 3 to every score. The bars in the first panel all move up. The exponentials in the second all grow 20-fold (\\(e^3 = 20.1\\)). The third panel does not move at all: the probabilities are exactly the same. Only the <b>differences</b> between scores matter, never their level.",
      "Subtract 5 instead: scores below zero are perfectly fine. The same probabilities again. This means a model's logits have one free setting that nothing in the loss ever looks at, and a model can let it drift. We will meet two fixes for that drift in production models.",
      "Multiply every score by 2. This is not a shift: the differences double and the distribution gets sharper, 97% for u instead of 76%. Multiplying by \\(1/T\\) is exactly what <b>temperature</b> does, and the next section is about it.",
      "The cost of a prediction, the loss from the previous post, can now be read straight off the scores. If the true next letter is u, the loss is \\(-\\ln p_u\\) = \\(\\log Z - z_u\\): the gap between the true letter's score and \\(\\log Z\\), the logarithm of the total of the exponentials. \\(\\log Z\\) is a smooth <b>maximum</b> of the scores, slightly above the largest one. The loss is the distance by which the truth falls short of it."
    ], function (i) {
      if (!D) return;
      var need = i < 6 ? (D.key === "names" && R && R.a === D.stoi.q) : true;
      var run = function () {
        if (i === 0) go({ s: 0, a: 1, pn: [1, 0, 0], gap: 0 }, 700); else if (i === 1) go({ s: 0, a: 1, pn: [1, 1, 0], gap: 0 }, 700);
        else if (i === 2) go({ s: 0, a: 1, pn: [1, 1, 1], gap: 0 }, 700); else if (i === 3) go({ s: 3, a: 1, pn: [1, 1, 1], gap: 0 }, 1300);
        else if (i === 4) go({ s: -5, a: 1, pn: [1, 1, 1], gap: 0 }, 1300); else if (i === 5) go({ s: 0, a: 2, pn: [1, 1, 1], gap: 0 }, 1300);
        else { TRUE = 0; selTrue.value = "0"; go({ s: 0, a: 1, pn: [1, 1, 1], gap: 1 }, 1000); }
      };
      if (D.key !== "names" || !R || R.a !== D.stoi.q) { setSeg(root, "corpus", "names", ctl); load(null).then(run); } else run();
    }, { hold: 6800 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 780 : 400; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50 || !D || !R) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, M = Math.min(8, R.idx.length);
      ctx.clearRect(0, 0, W, H0);
      var z = R.n.map(function (n) { return S.a * (Math.log(n) + S.s); }), lz = lse(z), ex = z.map(function (v) { return Math.exp(v - lz); }), sumExp = Math.exp(lz), maxz = Math.max.apply(null, z);
      var cols = wide ? 3 : 1, pw = wide ? (W - 24) / 3 : W - 24, ph = wide ? H0 - 70 : (H0 - 30) / 3 - 44, titles = ["1. scores (logits)", "2. exponentials", "3. probabilities"];
      var lo = Math.min(0, Math.min.apply(null, z) - 0.4), hi = Math.max(maxz, lz) + 1.2;
      for (var pn = 0; pn < 3; pn++) {
        var px = 12 + (wide ? pn * pw : 0), py = wide ? 34 : 30 + pn * (ph + 62), al = 0.12 + 0.88 * S.pn[pn];
        ctx.save(); ctx.globalAlpha = al; ctx.fillStyle = C.text; ctx.font = "600 13.5px " + C.head; ctx.fillText(titles[pn], px + 6, py - 12);
        var bx = px + 44, bw = pw - 44 - (wide ? 24 : 36), rh = ph / M;
        var maxExp = Math.exp(Math.max.apply(null, z)), X = pn === 0 ? function (v) { return bx + bw * (v - lo) / (hi - lo); } : pn === 1 ? function (v) { return bx + bw * v / maxExp; } : function (v) { return bx + bw * v; };
        for (i = 0; i < M; i++) {
          var yy = py + i * rh, val = pn === 0 ? z[i] : pn === 1 ? Math.exp(z[i]) : ex[i], x0 = X(pn === 0 ? 0 : 0), x1 = X(pn === 0 ? val : pn === 1 ? val / 1 : val);
          var isTrue = i === TRUE && S.gap > 0.05;
          ctx.fillStyle = isTrue ? C.accent2 : Fig.alpha(C.accent3, 0.88); ctx.fillRect(Math.min(x0, x1), yy + 3, Math.abs(x1 - x0), rh - 7);
          ctx.fillStyle = C.text; ctx.font = "12.5px " + C.body; ctx.textAlign = "right"; ctx.fillText(show(D.chars[R.idx[i]]), bx - 8, yy + rh / 2 + 4); ctx.textAlign = "left";
          ctx.font = "11px " + C.mono; ctx.fillStyle = C.text2; var lab = pn === 0 ? val.toFixed(2) : pn === 1 ? num(val) : (val * 100).toFixed(1) + "%", lw0 = ctx.measureText(lab).width, lx = Math.max(x0, x1) + 5;
          if (pn === 0 && val < 0) lx = x0 + 5; else if ((lx + lw0 > px + pw - 2) || (pn === 0 && i === TRUE && S.gap > 0.3)) { lx = Math.max(x0, x1) - lw0 - 6; ctx.fillStyle = "#ffffff"; }
          ctx.fillText(lab, lx, yy + rh / 2 + 4);
        }
        ctx.strokeStyle = C.line2; ctx.beginPath(); ctx.moveTo(X(0), py - 2); ctx.lineTo(X(0), py + M * rh); ctx.stroke();
        ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono;
        if (R.idx.length > M) ctx.fillText("+ " + (R.idx.length - M) + " more", bx, py + M * rh + 14);
        if (pn === 0 && S.gap < 0.5) { ctx.fillText("score = " + (S.a === 1 ? "" : S.a.toFixed(2) + " × ") + "(ln count" + (S.s ? (S.s > 0 ? " + " : " − ") + Math.abs(S.s).toFixed(1) : "") + ")", bx, py + M * rh + 28); }
        if (pn === 0 && S.gap >= 0.5 && TRUE >= 0) { ctx.save(); ctx.globalAlpha = S.gap; ctx.fillStyle = C.accent2; ctx.font = "600 12px " + C.mono; ctx.fillText("loss = log Z − z = " + lz.toFixed(3) + " − " + z[TRUE].toFixed(3) + " = " + (lz - z[TRUE]).toFixed(3), bx - 30, py + M * rh + 30, pw - 20); ctx.restore(); }
        if (pn === 1) ctx.fillText("bars relative to the largest · total Z = " + num(sumExp), bx, py + M * rh + 28, pw - 60);
        if (pn === 2) ctx.fillText("total = 100%", bx, py + M * rh + 28);
        if (pn === 0) {   // log Z, the soft maximum, and the loss as a gap
          ctx.setLineDash([4, 4]); ctx.strokeStyle = C.accent; ctx.beginPath(); ctx.moveTo(X(lz), py - 2); ctx.lineTo(X(lz), py + M * rh); ctx.stroke(); ctx.setLineDash([]);
          ctx.font = "11px " + C.mono; tag(ctx, C, "log Z = " + lz.toFixed(2), Math.max(Math.min(X(lz) + 4, px + pw - 78), bx + 78), py + M * rh + 14, C.accent, "left");
          if (S.gap > 0.02 && TRUE >= 0 && TRUE < M) {
            var ty = py + TRUE * rh + rh / 2, xa = X(z[TRUE]), xb = X(lz); ctx.save(); ctx.globalAlpha = S.gap; ctx.strokeStyle = C.text; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(xa, ty); ctx.lineTo(xb, ty); ctx.stroke(); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(xa, ty - 8); ctx.lineTo(xa, ty + 8); ctx.moveTo(xb, ty - 8); ctx.lineTo(xb, ty + 8); ctx.stroke(); ctx.restore();
          }
        }
        ctx.restore();
      }
      var pT = ex[Math.max(0, TRUE)];
      ro.textContent = "after " + ctxName(D.chars[R.a]) + " · scores " + (S.a === 1 ? "" : S.a.toFixed(2) + " × ") + "(ln counts" + (S.s ? " + " + S.s.toFixed(1) : "") + ") · log Z = " + lz.toFixed(3) + " · top probability " + (Math.max.apply(null, ex) * 100).toFixed(1) + "% · true letter " + show(D.chars[R.idx[Math.max(0, TRUE)]]) + ": probability " + (pT * 100).toFixed(1) + "%, loss " + (-Math.log(pT)).toFixed(3) + " nats = log Z − score = " + (lz - z[Math.max(0, TRUE)]).toFixed(3);
    }
    load(null);
    return { redraw: draw };
  });

  /* ================================================================== 4. temperature, with real names */
  var TGRID = []; for (var gi = 0; gi < 25; gi++) TGRID.push(Math.pow(10, -0.5 + gi / 24));  // 0.32 .. 3.16, with T = 1 exactly in the middle
  Fig.register("sm-temp", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), selCtx = root.querySelector("select"), outT = null, D = null, cv = null, tw = null, quiet = false;
    var S = { u: 0 }, seed = 7, ctxIdx = 0, held = {}, names = [];
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "corpus") load(); else if (n === "u") { S.u = ctl.get("u"); label(); resample(); }
      else if (n === "action:again") { seed++; resample(); }
    });
    outT = root.querySelector('input[data-param="u"]').parentElement.querySelector("output");
    function T() { return Math.pow(10, S.u); }
    function label() { if (outT) outT.textContent = "T = " + T().toFixed(T() < 1 ? 2 : 1); }
    selCtx.addEventListener("change", function () { ctxIdx = +selCtx.value; draw(); });
    function load() {
      return corpus(ctl.get("corpus")).then(function (c) {
        D = c; var o = '<option value="0">next letter at the start</option>', a;
        for (a = 1; a < c.V; a++) if (c.R[a] > 40) o += '<option value="' + a + '">next letter after ' + Fig.esc(c.chars[a]) + "</option>";
        selCtx.innerHTML = o; ctxIdx = 0; selCtx.value = "0";
        if (!held[c.key]) {
          var V = c.V, rows = {}, curve = TGRID.map(function (t) {
            var tot = 0; c.test.forEach(function (p) {
              var a = p[0]; if (!rows[a + "|" + t]) { var z = []; for (var b = 0; b < V; b++) z.push(Math.log(c.Ntr[a * V + b] + 0.1)); rows[a + "|" + t] = softmax(z, t); }
              tot -= Math.log2(rows[a + "|" + t][p[1]]);
            }); return tot / c.test.length;
          });
          held[c.key] = curve;
        }
        resample();
      }).catch(function (e) { failed(root, e); });
    }
    function dist(a, t) { var z = [], b, V = D.V; for (b = 0; b < V; b++) z.push(D.N[a * V + b] > 0 ? Math.log(D.N[a * V + b]) : -Infinity); return softmax(z, t); }
    function resample() {
      if (!D) return; var rnd = Fig.rng(seed * 977 + 13), t = T(), rows = {}, V = D.V, k, MAXL = 16; names = [];
      for (k = 0; k < 14; k++) {
        var cur = 0, s = "", n = 0;
        for (; n < MAXL; n++) {
          var p = rows[cur] || (rows[cur] = dist(cur, t)), u = rnd(), c = 0, b;
          for (b = 0; b < V; b++) { c += p[b]; if (u < c) break; } if (b >= V) b = V - 1;
          if (b === 0) break; s += D.chars[b]; cur = b;
        }
        names.push(n >= MAXL ? s + "…" : s);
      }
      draw();
    }
    function setT(tt) { quiet = true; setRange(root, ctl, "u", Math.log10(tt)); S.u = Math.log10(tt); quiet = false; label(); }
    Fig.stepper(root, [
      "The names model, exactly as counted: temperature \\(T = 1\\). The left bars are the model's distribution for the first letter, and on the right are 14 names it made up by choosing every letter at random from its distribution. About 19 equally likely first letters would be as hard to choose among (perplexity 19.0). The names look like names.",
      "\\(T = 0.5\\): divide every score by \\(T\\) before the softmax. The distribution sharpens (perplexity 11.2), and the names get blander, closer to the most common patterns.",
      "\\(T = 0.02\\), almost zero. Division by a tiny \\(T\\) blows the differences between scores up, so the largest score takes all the probability: the model becomes the greedy one. The result is the joke from the first post: <b>every sample is the same single letter</b>. The model's favourite name is \"a\".",
      "\\(T = 2\\): scores get squeezed together and the distribution flattens (perplexity 23.5). More unusual letters appear. Many of the names are not great.",
      "\\(T = 10\\): all differences nearly vanish. The model approaches a uniform choice among every symbol that ever followed the previous one (for the first letter, perplexity close to 26: all 26 letters, but never \"end\", because a count of 0 has score \\(-\\infty\\) and stays at probability 0 at any temperature). Names run on until the cut-off, shown with an ellipsis. It is a random keyboard.",
      "And which \\(T\\) scores best on names the model has never seen? The curve at the bottom gives the held-out loss of the same model at each temperature. The minimum is at \\(T = 1.00\\) exactly. A model fitted by counting is already calibrated: neither too sure nor too vague."
    ], function (i) {
      var run = function () {
        var tt = [1, 0.5, 0.02, 2, 10, 1][i]; if (tw) tw.cancel(); var from = S.u, to = Math.log10(tt);
        tw = Fig.tween(900, function (x) { var v = x >= 1 ? to : Fig.lerp(from, to, Fig.ease(x)); setT(Math.pow(10, v)); resample(); });
      };
      if (!D || D.key !== "names") { setSeg(root, "corpus", "names", ctl); load().then(run); } else run();
    }, { hold: 6400 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 780 : 560; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50 || !D) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, t = T(), p = dist(ctxIdx, t), V = D.V, i;
      ctx.clearRect(0, 0, W, H0);
      var order = []; for (i = 0; i < V; i++) if (p[i] > 1e-12 || D.N[ctxIdx * V + i] > 0) order.push(i); order.sort(function (a, b) { return p[b] - p[a]; });
      var M = Math.min(10, order.length), ent = entropyBits(p), ppl = Math.pow(2, ent);
      // distribution
      var lx = 14, ly = 40, lw = wide ? W * 0.5 - 30 : W - 28, rh = wide ? 25 : 22, bx = lx + 40, bw = lw - 100;
      ctx.fillStyle = C.text; ctx.font = "600 13.5px " + C.head; ctx.fillText("what the model thinks comes next (T = " + t.toFixed(2) + ")", lx, 22);
      for (i = 0; i < M; i++) {
        var yy = ly + i * rh, v = p[order[i]];
        ctx.fillStyle = Fig.alpha(C.accent3, 0.9); ctx.fillRect(bx, yy + 3, Math.max(1, bw * v), rh - 7);
        ctx.fillStyle = C.text; ctx.font = "13px " + C.body; ctx.textAlign = "right"; ctx.fillText(show(D.chars[order[i]]), bx - 8, yy + rh / 2 + 4); ctx.textAlign = "left";
        ctx.fillStyle = C.text2; ctx.font = "11px " + C.mono; ctx.fillText((v * 100).toFixed(v < 0.1 ? 1 : 0) + "%", bx + Math.max(1, bw * v) + 6, yy + rh / 2 + 4);
      }
      var sy = ly + M * rh + 16;
      ctx.fillStyle = C.muted; ctx.font = "11.5px " + C.mono; ctx.fillText("entropy " + ent.toFixed(2) + " bits", lx, sy); ctx.fillText("perplexity " + ppl.toFixed(1) + " = effective number of choices", lx, sy + 17); ctx.fillText("most likely letter: " + (p[order[0]] * 100).toFixed(1) + "%", lx, sy + 34);
      // generated names
      var nx = wide ? W * 0.5 + 6 : 14, ny = wide ? 22 : sy + 70, nw = wide ? W * 0.5 - 20 : W - 28;
      ctx.fillStyle = C.text; ctx.font = "600 13.5px " + C.head; ctx.fillText("14 names generated at T = " + t.toFixed(2), nx, ny);
      ctx.font = "15px " + C.mono; var colw = nw / 2, per = 7;
      names.forEach(function (n, j) { var cx = nx + Math.floor(j / per) * colw, cy = ny + 28 + (j % per) * 25; ctx.fillStyle = Fig.alpha(C.accent, 0.95); ctx.fillText(n === "" ? "(empty)" : n, cx, cy); });
      var same = names.every(function (n) { return n === names[0]; });
      ctx.fillStyle = C.muted; ctx.font = "11.5px " + C.mono; ctx.fillText(same ? "all 14 identical" : "distinct names: " + Object.keys(names.reduce(function (o, n) { o[n] = 1; return o; }, {})).length + " of 14", nx, ny + 28 + per * 25 + 6);
      // held-out loss versus temperature
      var cyTop = wide ? Math.max(sy + 70, ny + 28 + per * 25 + 34) : ny + 28 + (per * 25) + 50, cyBot = H0 - 40, cL = 56, cR = W - 24, curve = held[D.key], lo = Math.min.apply(null, curve) - 0.15, hi = Math.min(Math.max.apply(null, curve), lo + 1.6);
      function CX(tt) { return cL + (cR - cL) * (Math.log10(tt) + 0.5); } function CY(v) { return cyBot - (cyBot - cyTop) * (Math.min(v, hi) - lo) / (hi - lo); }
      ctx.fillStyle = C.text; ctx.font = "600 13.5px " + C.head; ctx.fillText("loss on names the model never saw, by temperature (bits per symbol)", cL - 40, cyTop - 14);
      ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(cL, cyTop); ctx.lineTo(cL, cyBot); ctx.lineTo(cR, cyBot); ctx.stroke();
      ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "center"; [0.5, 1, 2, 3].forEach(function (tt) { ctx.fillText(String(tt), CX(tt), cyBot + 14); ctx.strokeStyle = Fig.alpha(C.line, 0.4); ctx.beginPath(); ctx.moveTo(CX(tt), cyTop); ctx.lineTo(CX(tt), cyBot); ctx.stroke(); }); ctx.fillText("temperature (log scale)", (cL + cR) / 2, cyBot + 30); ctx.textAlign = "left";
      ctx.strokeStyle = C.accent2; ctx.lineWidth = 2.4; ctx.beginPath(); TGRID.forEach(function (tt, j) { var x = CX(tt), y = CY(curve[j]); if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }); ctx.stroke(); ctx.lineWidth = 1;
      var best = 0; curve.forEach(function (v, j) { if (v < curve[best]) best = j; });
      ctx.fillStyle = C.accent; ctx.beginPath(); ctx.arc(CX(TGRID[best]), CY(curve[best]), 5, 0, 7); ctx.fill(); ctx.font = "11.5px " + C.mono; tag(ctx, C, "best: T = " + TGRID[best].toFixed(2) + ", " + curve[best].toFixed(3) + " bits", CX(TGRID[best]) + 10, CY(curve[best]) - 8, C.accent, "left");
      if (t >= TGRID[0] && t <= TGRID[24]) { ctx.setLineDash([3, 4]); ctx.strokeStyle = Fig.alpha(C.text, 0.6); ctx.beginPath(); ctx.moveTo(CX(t), cyTop); ctx.lineTo(CX(t), cyBot); ctx.stroke(); ctx.setLineDash([]); }
      ro.textContent = (D.key === "names" ? "English names" : "Kannada words") + " · T = " + t.toFixed(3) + " · " + (ctxIdx === 0 ? "first symbol" : "symbol after " + D.chars[ctxIdx]) + ": perplexity " + ppl.toFixed(2) + ", top probability " + (p[order[0]] * 100).toFixed(1) + "% · samples: " + names.slice(0, 6).join(", ") + " …";
    }
    label(); load();
    return { redraw: draw };
  });

  /* ================================================================== 5. big logits: overflow, underflow and the safe softmax */
  Fig.register("sm-big", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false;
    var S = { L: 3, g: 0, safe: 0 }, FMT = [
      { name: "float16", max: 65504, min: 5.96e-8, hi: Math.log(65504), lo: Math.log(5.96e-8) },
      { name: "float32", max: 3.4028235e38, min: 1.4e-45, hi: Math.log(3.4028235e38), lo: Math.log(1.4e-45) },
      { name: "float64", max: 1.7976931348623157e308, min: 4.94e-324, hi: Math.log(1.7976931348623157e308), lo: -744.44 }
    ];
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "L") { S.L = ctl.get("L"); draw(); } else if (n === "g") { S.g = ctl.get("g"); draw(); }
      else if (n === "action:safe") go({ safe: S.safe > 0.5 ? 0 : 1 }, 500); else if (n === "action:reset") go({ L: 3, g: 0, safe: 0 }, 600);
    });
    function sync() { quiet = true; setRange(root, ctl, "L", Math.round(S.L)); setRange(root, ctl, "g", Math.round(S.g)); quiet = false; }
    function go(t, ms) { tw = moveState(S, t, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); }
    function logits() { return [S.L, S.L - 1.5 - 0.0, S.L - 3, S.L - 5 - S.g]; }   // the last option is the "truth": the lower, the more wrong
    function naive(z, f) {     // exp, then divide, in a format with a limited range
      var e = z.map(function (v) { var x = Math.exp(v); return x > f.max ? Infinity : x < f.min / 2 ? 0 : x; }), s = 0, i; for (i = 0; i < e.length; i++) s += e[i];
      return { e: e, p: e.map(function (x) { return x / s; }) };
    }
    Fig.stepper(root, [
      "Four scores: 3, 1.5, 0, \\(-2\\). The naive softmax (exponentiate, then divide) works in every format, as the three rows show. The coloured band marks the scores whose exponential fits in each format: scores above its upper edge overflow to infinity, scores below its lower edge underflow to 0.",
      "Raise the largest score to 12. That is not a large number for a model, but \\(e^{12} = 162{,}755\\) is above the largest number that <b>half precision</b> (float16, often used in training) can hold, 65,504. It becomes infinity, infinity divided by infinity is NaN (not a number), and the whole answer is destroyed. float32 and float64 are fine.",
      "At 100, <b>float32</b> overflows too: its largest number is \\(3.4 \\times 10^{38}\\), and \\(e^{88.7}\\) already reaches it.",
      "At 800 even float64, Python's default, gives up (\\(e^{709.8} \\approx 1.8 \\times 10^{308}\\)). Plain Python does not even return infinity: <code>math.exp(710)</code> raises an <code>OverflowError</code>.",
      "The fix is almost embarrassingly small. Subtract the largest score from every score <b>before</b> exponentiating. Differences are all that matter (first figure), so the answer is identical, and the largest exponent is \\(e^0 = 1\\): nothing can overflow. Press the safe softmax button to see all three formats agree.",
      "The same trap exists at the other end. Let the correct answer have the lowest score, 120 below the top. In float32 its probability \\(e^{-120}\\) underflows to exactly 0, so \\(\\log 0 = -\\infty\\): an infinite loss for a mistake that costs 120 nats. Press the button: computing the loss as \\(\\log Z - z_{\\text{true}}\\) directly gives the right answer, 120.24 nats, with no probability ever formed. This is why libraries ask for scores, not probabilities."
    ], function (i) {
      if (i === 0) go({ L: 3, g: 0, safe: 0 }, 700); else if (i === 1) go({ L: 12, g: 0, safe: 0 }, 1000); else if (i === 2) go({ L: 100, g: 0, safe: 0 }, 1000);
      else if (i === 3) go({ L: 800, g: 0, safe: 0 }, 1000); else if (i === 4) go({ L: 800, g: 0, safe: 1 }, 800); else go({ L: 3, g: 115, safe: 0 }, 1100);
    }, { hold: 6800 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 640 : 336; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, z = logits(), f, k, i, safe = S.safe > 0.5;
      ctx.clearRect(0, 0, W, H0);
      var m = Math.max.apply(null, z), L2 = lse(z), pS = z.map(function (v) { return Math.exp(v - L2); }), trueIdx = 3;
      // the scale: scores from -760 to 820, drawn square-root-compressed so that 12, 100 and 800 are all visible
      var l = 24, r = W - 24, rulerY = 64;
      function Q(v) { return Math.sign(v) * Math.sqrt(Math.abs(v)); } var qlo = Q(-135), qhi = Q(840);
      function X(v) { return l + (r - l) * (Q(v) - qlo) / (qhi - qlo); }
      ctx.fillStyle = C.text; ctx.font = "600 13.5px " + C.head; ctx.fillText("which scores can each format exponentiate? (scale: square root of the score)", l, 14);
      FMT.forEach(function (fm, j) {
        var y = 44 + j * 24; ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText(fm.name, l, y + 12);
        var x0 = l + 60, x1 = r; ctx.fillStyle = Fig.alpha(C.danger, 0.22); ctx.fillRect(x0, y, x1 - x0, 16);
        var a = Math.max(x0, X(fm.lo)), b = Math.min(x1, X(fm.hi)); ctx.fillStyle = Fig.alpha(C.accent, 0.4); ctx.fillRect(a, y, b - a, 16);
        ctx.fillStyle = C.text2; ctx.font = "10.5px " + C.mono; ctx.textAlign = "center"; ctx.fillText(fm.hi.toFixed(1), Math.min(b, x1 - 16), y + 12); ctx.textAlign = "left";
      });
      var sx = X(Math.max(-135, Math.min(840, m))); ctx.strokeStyle = C.text; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx, 38); ctx.lineTo(sx, 44 + 3 * 24); ctx.stroke(); ctx.lineWidth = 1;
      ctx.font = "11.5px " + C.mono; tag(ctx, C, "largest score " + m.toFixed(0), Math.min(Math.max(sx, 90), r - 70), 36, C.text, "center");
      ctx.fillStyle = C.muted; ctx.textAlign = "center"; [[0, "0"], [12, "12"], [100, "100"], [400, "400"], [800, "800"]].forEach(function (t) { ctx.fillText(t[1], X(t[0]), 44 + 3 * 24 + 12); }); ctx.textAlign = "left";
      // the cards: one per format
      var cy0 = 44 + 3 * 24 + 34, cw = wide ? (W - 24 - 20) / 3 : W - 24, chh = wide ? H0 - cy0 - 10 : (H0 - cy0 - 10) / 3 - 8;
      FMT.forEach(function (fm, j) {
        var cx = 12 + (wide ? j * (cw + 10) : 0), cy = cy0 + (wide ? 0 : j * (chh + 8)), res = safe ? { e: z.map(function (v) { return Math.exp(v - m); }), p: pS } : naive(z, fm), ok = res.p.every(function (x) { return isFinite(x); });
        ctx.strokeStyle = ok ? C.line2 : C.danger; ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 1, chh - 1); ctx.fillStyle = Fig.alpha(C.bg3, 0.8); ctx.fillRect(cx + 1, cy + 1, cw - 2, chh - 2);
        ctx.fillStyle = C.text; ctx.font = "600 13px " + C.head; ctx.fillText(fm.name + (safe ? "  ·  safe softmax" : "  ·  naive softmax"), cx + 10, cy + 20);
        ctx.font = "11.5px " + C.mono; var yy = cy + 40;
        ctx.fillStyle = C.muted; ctx.fillText(safe ? "exp(score − max)" : "exp(score)", cx + 10, yy); yy += 17;
        ctx.fillStyle = C.text2; ctx.fillText(res.e.map(function (x) { return x === Infinity ? "inf" : num(x); }).join("  "), cx + 10, yy, cw - 20); yy += 22;
        ctx.fillStyle = C.muted; ctx.fillText("probabilities", cx + 10, yy); yy += 17;
        ctx.fillStyle = ok ? C.accent : C.danger; ctx.font = "600 12.5px " + C.mono; ctx.fillText(res.p.map(function (x) { return isNaN(x) ? "NaN" : x < 0.0005 && x > 0 ? x.toExponential(0) : (x * 100).toFixed(1) + "%"; }).join("  "), cx + 10, yy, cw - 20); yy += 26;
        // loss of the last option when it is the truth
        var pt = res.p[trueIdx], naiveLoss = -Math.log(pt), directLoss = L2 - z[trueIdx];
        ctx.fillStyle = C.muted; ctx.font = "11.5px " + C.mono; ctx.fillText("loss if the last option is right", cx + 10, yy); yy += 17;
        var l1 = safe ? directLoss : naiveLoss, bad = !isFinite(l1);
        ctx.fillStyle = bad ? C.danger : C.text; ctx.font = "600 13px " + C.mono; ctx.fillText((bad ? (isNaN(l1) ? "NaN" : "∞") : l1.toFixed(2)) + " nats" + (safe ? "  (log Z − score)" : "  (−log of its probability)"), cx + 10, yy, cw - 20);
      });
      ro.textContent = "scores " + z.map(function (v) { return v.toFixed(1); }).join(", ") + " · " + (safe ? "safe softmax (subtract the largest score)" : "naive softmax") + " · e^" + m.toFixed(0) + " fits in: " + FMT.filter(function (fm) { return Math.exp(m) <= fm.max; }).map(function (fm) { return fm.name; }).join(", ") + (Math.exp(m) > FMT[2].max ? "nothing" : "") + " · true loss " + (L2 - z[3]).toFixed(2) + " nats";
    }
    draw();
    return { redraw: draw };
  });
})();
