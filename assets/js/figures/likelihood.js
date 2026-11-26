/* Figures for "Basics: Likelihood and Loss Functions".
 * Data: 32,033 English names (Karpathy's makemore, MIT licence) and 28,425 Kannada words from FLORES-200 (CC BY-SA 4.0). */
(function () {
  "use strict";
  var Fig = window.Fig;
  var cache = {}, LN2 = Math.LN2, LOG10_2 = Math.log10(2);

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
      return { key: key, chars: chars, V: V, stoi: stoi, N: N, R: R, T: T };
    });
    return cache[key];
  }
  function failed(root, e) { var s = root.querySelector(".fig-stage"); if (s) s.innerHTML = '<p style="padding:16px;color:var(--danger)">Could not load data: ' + Fig.esc(e.message) + "</p>"; }
  function show(c) { return c === "." ? "end" : c; }
  function ctxName(c) { return c === "." ? "the start" : c; }
  function sci(l10) {            // a number given by its base-10 logarithm, written for people
    if (!isFinite(l10)) return "0";
    if (l10 > -4 && l10 < 6) return Math.pow(10, l10).toPrecision(3);
    if (l10 > -100 && l10 < 100) { var e = Math.floor(l10), m = Math.pow(10, l10 - e); return m.toFixed(2) + "e" + e; }
    return "10^" + l10.toFixed(1);
  }
  function setSeg(root, param, v, ctl) {
    root.querySelectorAll('.seg[data-param="' + param + '"] button').forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-value") === v); });
    if (ctl) ctl.values[param] = v;
  }
  function setRange(root, ctl, name, v) {
    var el = root.querySelector('input[data-param="' + name + '"]'); if (!el) return;
    el.value = v; var x = parseFloat(el.value); ctl.values[name] = x;
    var out = el.parentElement.querySelector("output"); if (out) out.textContent = Fig.fmt(x, el.getAttribute("data-format"));
  }
  function tag(ctx, C, txt, x, y, col, align) {   // text on a small background box so it stays readable over curves
    var w = ctx.measureText(txt).width, x0 = align === "right" ? x - w : align === "center" ? x - w / 2 : x;
    ctx.fillStyle = Fig.alpha(C.bg, 0.9); ctx.fillRect(x0 - 3, y - 11, w + 6, 15);
    ctx.fillStyle = col; ctx.textAlign = "left"; ctx.fillText(txt, x0, y);
  }

  /* ================================================================== 1-2. the likelihood of a coin's bias */
  function coinFig(root, mode) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null;
    var S = { h: mode === "smooth" ? 3 : 7, t: mode === "smooth" ? 0 : 3, k: 0, theta: 0.5, log: 0, reveal: mode === "coin" ? 0 : 1, trail: [] };
    var D = { h: mode === "smooth" ? 3 : 7, t: mode === "smooth" ? 0 : 3 }, strip = [], rnd = Fig.rng(5), geo = null, drag = false, quiet = false;
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "k") { S.k = ctl.get("k"); S.reveal = 1; draw(); }
      else if (n === "view") go({ log: ctl.get("view") === "log" ? 1 : 0 }, 700, true);
      else if (n.indexOf("action:") === 0) act(n.slice(7));
    });
    function makeStrip(h, t) {
      var n = h + t, m = Math.min(30, n), nh = Math.round(m * h / Math.max(n, 1)), a = [], i, r = Fig.rng(11);
      for (i = 0; i < m; i++) a.push(i < nh ? 1 : 0);
      for (i = m - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; }
      return a;
    }
    function act(a) {
      var h = Math.round(D.h), t = Math.round(D.t);
      if (a === "head") h++; else if (a === "tail") t++;
      else if (a === "x10") { h *= 10; t *= 10; }
      else if (a === "reset") { h = 7; t = 3; }
      else if (a === "flip10") { for (var i = 0; i < 10; i++) { if (rnd() < 0.7) h++; else t++; } }
      if (h + t > 1e6) return;
      go({ h: h, t: t, reveal: 1 }, 600);
    }
    function go(c, ms, fromUI) {
      var tg = {}, keys, from = {};
      if (c.h !== undefined) { D.h = c.h; D.t = c.t; strip = makeStrip(c.h, c.t); }
      ["h", "t", "k", "theta", "log", "reveal"].forEach(function (key) { if (c[key] !== undefined) tg[key] = c[key]; });
      if (c.trail) S.trail = c.trail;
      quiet = true;
      if (c.k !== undefined) setRange(root, ctl, "k", c.k);
      if (c.log !== undefined && !fromUI) setSeg(root, "view", c.log ? "log" : "lik", ctl);
      quiet = false;
      if (tw) tw.cancel();
      keys = Object.keys(tg); keys.forEach(function (key) { from[key] = S[key]; });
      if (!ms) { keys.forEach(function (key) { S[key] = tg[key]; }); draw(); return; }
      tw = Fig.tween(ms, function (x) { var e = Fig.ease(x); keys.forEach(function (key) { S[key] = x >= 1 ? tg[key] : Fig.lerp(from[key], tg[key], e); }); draw(); });
    }
    var steps, onStep;
    if (mode === "coin") {
      steps = [
        "Ten flips of a coin whose bias we do not know: 7 heads, 3 tails. Say the coin lands heads with probability \\(\\theta\\) (theta, a number between 0 and 1: the thing we want to find). If \\(\\theta = 0.5\\), the chance of seeing <b>exactly this sequence</b> is \\(0.5^7 \\times 0.5^3 = 0.00098\\). That number is the <b>likelihood</b> of \\(\\theta = 0.5\\) given the data.",
        "Try \\(\\theta = 0.9\\). Each head now multiplies the chance by 0.9 and each tail by 0.1, so the likelihood is \\(0.9^7 \\times 0.1^3 = 0.00048\\). Same data, a different \\(\\theta\\), about half as likely. The three tails hurt.",
        "Try \\(\\theta = 0.7\\): \\(0.7^7 \\times 0.3^3 = 0.0022\\), more than twice as likely as at 0.5. Notice what is fixed and what moves: the <b>data stays fixed</b> and we ask how well each candidate \\(\\theta\\) explains it.",
        "Now try every \\(\\theta\\) from 0 to 1. The curve is the <b>likelihood function</b>. Its peak is at \\(\\theta = 0.7\\), exactly the fraction of heads (7 of 10). Choosing the \\(\\theta\\) at the peak is called <b>maximum likelihood</b>: pick the parameter under which the data you actually saw is the least surprising.",
        "Take the logarithm, base 2, of every point, the same trick as in the previous posts: multiplying becomes adding. The curve is reshaped, but its peak stays at \\(\\theta = 0.7\\), because a logarithm never changes which of two numbers is bigger. The peak sits at \\(-8.81\\) bits, which is 0.881 bits per flip: exactly the entropy of a coin that lands heads 70% of the time."
      ];
      onStep = function (i) {
        var base = { h: 7, t: 3, k: 0 };
        if (i === 0) go({ h: 7, t: 3, k: 0, theta: 0.5, log: 0, reveal: 0, trail: [] }, 700);
        else if (i === 1) go({ h: 7, t: 3, k: 0, theta: 0.9, log: 0, reveal: 0, trail: [0.5] }, 800);
        else if (i === 2) go({ h: 7, t: 3, k: 0, theta: 0.7, log: 0, reveal: 0, trail: [0.5, 0.9] }, 800);
        else if (i === 3) go({ h: 7, t: 3, k: 0, theta: 0.7, log: 0, reveal: 1, trail: [] }, 1500);
        else go({ h: 7, t: 3, k: 0, theta: 0.7, log: 1, reveal: 1, trail: [] }, 1300);
      };
    } else if (mode === "data") {
      steps = [
        "Back to the ten flips, 7 heads and 3 tails. The curve now shows the likelihood <b>relative to its own peak</b> (the peak is 1). It is wide: every \\(\\theta\\) from about 0.42 to 0.90 is at least a fifth as likely as the best one. Ten flips cannot tell these apart.",
        "A hundred flips with the same proportion: 70 heads, 30 tails. The peak has not moved, but the curve is much narrower. Each flip is a little more evidence, the evidences multiply, and the curve closes in around 0.7.",
        "A thousand flips: 700 heads. A needle. But look at the number in the panel: the likelihood at the peak is about \\(10^{-265}\\). A 64-bit floating point number cannot go much below \\(10^{-308}\\).",
        "Ten thousand flips: the likelihood is about \\(10^{-2653}\\), and multiplying the flips one by one in a computer gives exactly <b>0</b>: underflow, as in the first post. In the log view nothing is wrong: the peak is at \\(-8{,}813\\) bits, and the curve is an ordinary hill. That is the practical reason for taking logarithms."
      ];
      onStep = function (i) {
        if (i === 0) go({ h: 7, t: 3, k: 0, theta: 0.7, log: 0, reveal: 1, trail: [] }, 900);
        else if (i === 1) go({ h: 70, t: 30, k: 0, theta: 0.7, log: 0, reveal: 1 }, 1200);
        else if (i === 2) go({ h: 700, t: 300, k: 0, theta: 0.7, log: 0, reveal: 1 }, 1200);
        else go({ h: 7000, t: 3000, k: 0, theta: 0.7, log: 1, reveal: 1 }, 1400);
      };
    } else {
      steps = [
        "Three flips, all heads. The likelihood is \\(\\theta^3\\), whose peak is at \\(\\theta = 1\\): maximum likelihood concludes that tails is <b>impossible</b>. The first tail it ever meets gets probability 0, which costs infinitely many bits.",
        "Pretend you had seen one extra head and one extra tail before counting (\\(k = 1\\)). The dashed curve is the likelihood multiplied by a small bump that favours \\(\\theta\\) near 0.5, and its peak moves to \\((3+1)/(3+2) = 0.8\\). This is add-one smoothing from the first post (Laplace's rule of succession) seen from the likelihood's side: a slightly different objective whose peak is not stuck at 0 or 1.",
        "With plenty of data the pretend flips hardly matter. Seventy heads in a hundred flips, with \\(k = 1\\): the peak moves from 0.700 to \\((70+1)/(100+2) = 0.696\\). The pretend flips matter when data is scarce and fade as it grows, which is what you want from a safety net."
      ];
      onStep = function (i) {
        if (i === 0) go({ h: 3, t: 0, k: 0, theta: 0.95, log: 0, reveal: 1, trail: [] }, 1100);
        else if (i === 1) go({ h: 3, t: 0, k: 1, theta: 0.8, log: 0, reveal: 1 }, 1100);
        else go({ h: 70, t: 30, k: 1, theta: 0.7, log: 0, reveal: 1 }, 1300);
      };
    }
    Fig.stepper(root, steps, onStep, { hold: 6600 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 500 : 360; }, function () { draw(); });
    strip = makeStrip(D.h, D.t);
    function lg(th, h, t) { return (h > 0 ? h * Math.log2(th) : 0) + (t > 0 ? t * Math.log2(1 - th) : 0); }
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, h = S.h, t = S.t, k = S.k, n = h + t, i;
      ctx.clearRect(0, 0, W, H0);
      // the flips
      var m = strip.length, sp = Math.min(20, (W - 24) / Math.max(m, 1)), rr = Math.max(3, sp * 0.4);
      for (i = 0; i < m; i++) {
        ctx.fillStyle = strip[i] ? C.accent : Fig.alpha(C.muted, 0.55); ctx.beginPath(); ctx.arc(14 + sp * i + rr, 16, rr, 0, 7); ctx.fill();
        if (rr >= 7) { ctx.fillStyle = C.page; ctx.font = "600 11px " + C.mono; ctx.textAlign = "center"; ctx.fillText(strip[i] ? "H" : "T", 14 + sp * i + rr, 20); ctx.textAlign = "left"; }
      }
      ctx.fillStyle = C.muted; ctx.font = "12px " + C.mono;
      ctx.fillText(Math.round(D.h + D.t).toLocaleString() + " flips: " + Math.round(D.h).toLocaleString() + " heads, " + Math.round(D.t).toLocaleString() + " tails" + (D.h + D.t > 30 ? "  (30 shown)" : ""), 14, 46);
      var th = S.theta, pk = n > 0 ? h / n : 0.5, lpk = lg(pk, h, t), lgv = lg(th, h, t), l10 = lgv * LOG10_2;
      var naive = Math.pow(th, h) * Math.pow(1 - th, t);
      // the numbers
      var rows = [["θ (drag on the curve)", th.toFixed(2)], ["likelihood of this sequence", sci(l10)],
        ["multiplying the flips directly", naive > 0 ? sci(Math.log10(naive)) : "0   underflow"], ["log₂ likelihood", lgv.toFixed(2) + " bits"],
        ["per flip", (-lgv / Math.max(n, 1)).toFixed(3) + " bits"], ["peak (best θ)", pk.toFixed(3)]];
      if (k > 0.01) rows.push(["peak with pretend flips", ((h + k) / (n + 2 * k)).toFixed(3)]);
      var top = 62, l = 56, r = W - 14, b = H0 - 38;
      if (wide) {
        r = W - 262; var x0 = W - 244, y0 = 74;
        rows.forEach(function (rw, j) {
          ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText(rw[0], x0, y0 + j * 40);
          var bad = rw[1].indexOf("underflow") >= 0;
          ctx.fillStyle = bad ? C.danger : C.text; ctx.font = (j === 1 || j === 2 ? "600 17px " : "15px ") + C.mono; ctx.fillText(rw[1], x0, y0 + 19 + j * 40);
        });
      } else {
        ctx.font = "11.5px " + C.mono;
        [[0, 1], [2, 3]].forEach(function (pr, j) {
          pr.forEach(function (ix, q) {
            var rw = rows[ix], bad = rw[1].indexOf("underflow") >= 0; ctx.fillStyle = C.muted; ctx.fillText(rw[0], 14 + q * (W / 2 - 4), 70 + j * 36);
            ctx.fillStyle = bad ? C.danger : C.text; ctx.font = "600 14px " + C.mono; ctx.fillText(rw[1], 14 + q * (W / 2 - 4), 87 + j * 36); ctx.font = "11.5px " + C.mono;
          });
        });
        top = 154;
      }
      // axes
      var span = 6 + Math.pow(Math.max(n, 1), 0.8);
      function X(v) { return l + (r - l) * v; }
      function Yv(d) { return b - (b - top) * Fig.lerp(Math.pow(2, d), 1 + d / span, S.log); }
      geo = { l: l, r: r, top: top, b: b, Yv: Yv, lg: function (v) { return lg(v, h, t) - lpk; } };
      ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(l, top); ctx.lineTo(l, b); ctx.lineTo(r, b); ctx.stroke();
      ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.textAlign = "center";
      [0, 0.25, 0.5, 0.75, 1].forEach(function (v) { ctx.fillText(v === 0 || v === 1 ? String(v) : v.toFixed(2), X(v), b + 15); });
      ctx.fillText("θ: the coin's chance of heads", (l + r) / 2, b + 31); ctx.textAlign = "left";
      ctx.save(); ctx.globalAlpha = 1 - S.log; ctx.fillStyle = C.muted;
      [0, 0.5, 1].forEach(function (v) { ctx.fillText(v.toFixed(1), 22, b - (b - top) * v + 4); ctx.strokeStyle = Fig.alpha(C.line, 0.45); ctx.beginPath(); ctx.moveTo(l, b - (b - top) * v); ctx.lineTo(r, b - (b - top) * v); ctx.stroke(); });
      ctx.fillText("relative", 4, top - 22); ctx.fillText("likelihood", 4, top - 10); ctx.restore();
      ctx.save(); ctx.globalAlpha = S.log; ctx.fillStyle = C.muted;
      var stp = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].filter(function (v) { return v >= span / 4; })[0] || 5000;
      for (var d = 0; d <= span; d += stp) { var yy = b - (b - top) * (1 - d / span); ctx.fillText(Math.round(lpk - d).toLocaleString(), 2, yy + 4); ctx.strokeStyle = Fig.alpha(C.line, 0.45); ctx.beginPath(); ctx.moveTo(l, yy); ctx.lineTo(r, yy); ctx.stroke(); }
      ctx.fillText("log₂ likelihood (bits)", 4, top - 10); ctx.restore();
      // curves
      var NS = 320, upto = Math.floor(NS * S.reveal);
      ctx.save(); ctx.beginPath(); ctx.rect(l, top - 3, r - l + 2, b - top + 6); ctx.clip();
      function curve(kk, col, dash, lw) {
        var hh = h + kk, tt = t + kk, pp = hh / Math.max(hh + tt, 1e-9), lp = lg(pp, hh, tt);
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(dash); ctx.beginPath();
        for (var j = 0; j <= upto; j++) { var v = (j + 0.5) / NS, y = Yv(lg(v, hh, tt) - lp); if (j === 0) ctx.moveTo(X(v), y); else ctx.lineTo(X(v), y); }
        ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
      }
      if (S.reveal > 0.01) { curve(0, C.accent, [], 2.6); if (k > 0.01) curve(k, C.accent2, [6, 4], 2.2); }
      ctx.restore();
      if (S.reveal > 0.99) {
        ctx.setLineDash([3, 4]); ctx.strokeStyle = Fig.alpha(C.accent, 0.7); ctx.beginPath(); ctx.moveTo(X(pk), top); ctx.lineTo(X(pk), b); ctx.stroke(); ctx.setLineDash([]);
        ctx.font = "11px " + C.mono; tag(ctx, C, "peak θ = " + pk.toFixed(2), X(pk) + (pk > 0.8 ? -6 : 6), top + 10, C.accent, pk > 0.8 ? "right" : "left");
        if (k > 0.01) { var ps = (h + k) / (n + 2 * k); ctx.strokeStyle = Fig.alpha(C.accent2, 0.8); ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(X(ps), top + 20); ctx.lineTo(X(ps), b); ctx.stroke(); ctx.setLineDash([]); tag(ctx, C, "with pretend flips: " + ps.toFixed(2), X(ps) - 6, top + 32, C.accent2, "right"); }
      }
      // trail and marker
      S.trail.forEach(function (v) { ctx.fillStyle = Fig.alpha(C.muted, 0.8); ctx.beginPath(); ctx.arc(X(v), Yv(lg(v, h, t) - lpk), 4, 0, 7); ctx.fill(); });
      var my = Yv(lgv - lpk);
      ctx.strokeStyle = Fig.alpha(C.text, 0.5); ctx.beginPath(); ctx.moveTo(X(th), b); ctx.lineTo(X(th), Math.max(my, top)); ctx.stroke();
      ctx.fillStyle = C.danger; ctx.beginPath(); ctx.arc(X(th), Math.min(Math.max(my, top), b), 5.5, 0, 7); ctx.fill();
      ctx.font = "11.5px " + C.mono;
      tag(ctx, C, S.log > 0.5 ? lgv.toFixed(2) + " bits" : "L = " + sci(l10), Math.min(Math.max(X(th), l + 40), r - 40), Math.min(Math.max(my, top + 24) - 12, b - 8), C.text, "center");
      ro.textContent = "θ = " + th.toFixed(2) + " · likelihood of this exact sequence " + sci(l10) + " · log₂ " + lgv.toFixed(2) + " bits · peak at " + pk.toFixed(3) + (k > 0.01 ? " · with " + k.toFixed(0) + " pretend head(s) and tail(s): " + ((h + k) / (n + 2 * k)).toFixed(3) : "");
    }
    function setTheta(e) {
      if (!geo) return; var rc = canvas.getBoundingClientRect(), v = (e.clientX - rc.left - geo.l) / (geo.r - geo.l);
      S.theta = Math.max(0.005, Math.min(0.995, v)); if (tw) tw.cancel(); draw();
    }
    canvas.addEventListener("pointerdown", function (e) { drag = true; canvas.setPointerCapture(e.pointerId); setTheta(e); });
    canvas.addEventListener("pointermove", function (e) { if (drag) setTheta(e); });
    canvas.addEventListener("pointerup", function () { drag = false; });
    canvas.style.touchAction = "none"; canvas.style.cursor = "ew-resize";
    onStep(0);
    return { redraw: draw };
  }
  Fig.register("ll-coin", function (root) { return coinFig(root, "coin"); });
  Fig.register("ll-data", function (root) { return coinFig(root, "data"); });
  Fig.register("ll-smooth", function (root) { return coinFig(root, "smooth"); });

  /* ================================================================== 3. counting maximizes the likelihood (real data) */
  Fig.register("ll-count", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), sel = root.querySelector("select"), D = null, R = null, cv = null, tw = null, quiet = false;
    var S = { s: 0 };
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "corpus") load(null); else if (n === "shift") { S.s = ctl.get("shift") / 100; draw(); }
    });
    sel.addEventListener("change", function () { pick(+sel.value); move(0, 500); });
    function load(want) {
      return corpus(ctl.get("corpus")).then(function (c) {
        D = c; var best = 1, o = "";
        for (var a = 0; a < c.V; a++) if (c.R[a] > 0) { o += '<option value="' + a + '">after ' + Fig.esc(ctxName(c.chars[a])) + " (" + c.R[a].toLocaleString() + ")</option>"; if (a !== 0 && c.R[a] > c.R[best]) best = a; }
        sel.innerHTML = o;
        var a0 = want !== null && want !== undefined ? want : (c.key === "names" ? c.stoi.a : best);
        sel.value = String(a0); pick(a0); move(S.s * 100, 0);
      }).catch(function (e) { failed(root, e); });
    }
    function pick(a) {
      var V = D.V, N = D.N, tot = D.R[a], idx = [], x;
      for (x = 0; x < V; x++) if (N[a * V + x] > 0) idx.push(x);
      idx.sort(function (u, v) { return N[a * V + v] - N[a * V + u]; });
      var b = idx[0], c = idx[1], nb = N[a * V + b], nc = N[a * V + c], qb = nb / tot, qc = nc / tot;
      R = { a: a, tot: tot, idx: idx, b: b, c: c, nb: nb, nc: nc, qb: qb, qc: qc, sMax: Math.min(0.05, 0.98 * Math.min(qb, qc)), cnt: function (x) { return N[a * V + x]; } };
      draw();
    }
    function extra(s) { return -R.nb * Math.log2(1 - s / R.qb) - R.nc * Math.log2(1 + s / R.qc); }
    function move(pp, ms) {
      quiet = true; setRange(root, ctl, "shift", pp); quiet = false;
      var to = pp / 100, from = S.s; if (tw) tw.cancel();
      if (!ms) { S.s = to; draw(); return; }
      tw = Fig.tween(ms, function (x) { S.s = x >= 1 ? to : Fig.lerp(from, to, Fig.ease(x)); draw(); });
    }
    function stepTo(i) {
      var go = function (pp) { move(pp, 900); };
      if (i < 4 && (ctl.get("corpus") !== "names" || !D || D.key !== "names" || !R || R.a !== D.stoi.a)) {
        setSeg(root, "corpus", "names", ctl);
        load(null).then(function () { go([0, 1, -1, 5][i]); }); return;
      }
      if (i === 4) { setSeg(root, "corpus", "kannada", ctl); load(null).then(function () { move(0, 600); }); return; }
      go([0, 1, -1, 5][i]);
    }
    Fig.stepper(root, [
      "Take every place in the 32,033 names where the letter <b>a</b> is followed by something: 33,885 of them. Counting gives the table: the name ends 19.6% of the time (6,640 cases), the next letter is n 16.1% of the time (5,438), r 9.6%, l 7.5%, h 6.9%. This is the bigram model's answer for \"what follows a\". Is it the best table there is?",
      "Test it. Move one percentage point of probability from <b>end</b> to <b>n</b> and score the same 33,885 cases again. They now cost 27.5 more bits: the data is \\(2^{27.5} \\approx 10^{8.3}\\) times <b>less</b> likely than under the counted table.",
      "Move it the other way, one point from n to end: 28.0 more bits, \\(10^{8.4}\\) times less likely. Worse in both directions. The counted table sits at the bottom of a bowl.",
      "Larger moves cost far more. Five points: 694 extra bits, which makes the data about \\(10^{209}\\) times less likely. The bowl is steep.",
      "This is not special to a, or to English. Fix any letter, in any language (here Kannada, after its most common letter) and move probability between any two outcomes: the counted table always wins. The next paragraphs of the post show why."
    ], function (i) { stepTo(i); }, { hold: 6200 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 560 : 330; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50 || !D || !R) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i;
      ctx.clearRect(0, 0, W, H0);
      var s = Math.max(-R.sMax, Math.min(R.sMax, S.s)), clamped = Math.abs(S.s) > R.sMax + 1e-12, ex = extra(s);
      var bw = wide ? (W - 60) * 0.5 : W - 40, ph = wide ? H0 - 110 : 170, ox = 20, oy = 44;
      // left (or top): the counted table and the nudged one
      var m = Math.min(8, R.idx.length), slot = bw / m, qmax = R.qb * 1.12;
      ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText("probability of each next symbol after " + ctxName(D.chars[R.a]) + " (" + R.tot.toLocaleString() + " cases)", ox, oy - 14);
      ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(ox, oy + ph); ctx.lineTo(ox + bw, oy + ph); ctx.stroke();
      for (i = 0; i < m; i++) {
        var x = R.idx[i], q = R.cnt(x) / R.tot, hh = ph * q / qmax, bx = ox + i * slot + slot * 0.15, wd = slot * 0.7;
        ctx.fillStyle = Fig.alpha(C.accent3, 0.85); ctx.fillRect(bx, oy + ph - hh, wd, hh);
        var q2 = x === R.b ? q - s : x === R.c ? q + s : q;
        if (Math.abs(s) > 1e-9 && (x === R.b || x === R.c)) { var h2 = ph * q2 / qmax; ctx.strokeStyle = C.accent2; ctx.lineWidth = 2.4; ctx.strokeRect(bx - 2, oy + ph - h2, wd + 4, h2); ctx.lineWidth = 1; }
        ctx.fillStyle = C.text; ctx.font = "12px " + C.mono; ctx.textAlign = "center";
        ctx.fillText((q2 * 100).toFixed(1) + "%", bx + wd / 2, Math.min(oy + ph - Math.max(hh, ph * q2 / qmax) - 6, oy + ph - 6));
        ctx.font = "14px " + C.body; ctx.fillText(show(D.chars[x]), bx + wd / 2, oy + ph + 18); ctx.textAlign = "left";
      }
      ctx.fillStyle = C.accent3; ctx.font = "11px " + C.mono; ctx.fillText("■ counted table", ox, oy + ph + 38); ctx.strokeStyle = C.accent2; ctx.strokeRect(ox + 118, oy + ph + 28, 12, 10); ctx.fillStyle = C.accent2; ctx.fillText("your nudged table", ox + 136, oy + ph + 38);
      // right (or bottom): extra bits vs the move
      var cx0 = wide ? ox + bw + 50 : ox + 30, cw = wide ? W - cx0 - 18 : W - cx0 - 18, cy0 = wide ? oy : oy + ph + 100, ch = wide ? ph : 150;
      var NS = 90, ymax = Math.max(extra(R.sMax * 0.999), extra(-R.sMax * 0.999)) * 1.05;
      function CX(v) { return cx0 + cw * (v + R.sMax) / (2 * R.sMax); }
      function CY(v) { return cy0 + ch - ch * Math.min(v, ymax) / ymax; }
      ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText("extra bits to write down all " + R.tot.toLocaleString() + " cases", cx0 - 24, cy0 - 14);
      ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(cx0, cy0); ctx.lineTo(cx0, cy0 + ch); ctx.lineTo(cx0 + cw, cy0 + ch); ctx.stroke();
      ctx.strokeStyle = C.accent; ctx.lineWidth = 2.4; ctx.beginPath();
      for (i = 0; i <= NS; i++) { var v = -R.sMax * 0.999 + 2 * R.sMax * 0.999 * i / NS, y = CY(extra(v)); if (i === 0) ctx.moveTo(CX(v), y); else ctx.lineTo(CX(v), y); }
      ctx.stroke(); ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]); ctx.strokeStyle = Fig.alpha(C.text, 0.4); ctx.beginPath(); ctx.moveTo(CX(0), cy0); ctx.lineTo(CX(0), cy0 + ch); ctx.stroke(); ctx.setLineDash([]);
      ctx.textAlign = "center"; ctx.fillStyle = C.muted;
      ctx.fillText("0: the counted table", CX(0), cy0 + ch + 15);
      ctx.fillText("← " + (R.sMax * 100).toFixed(1) + " points from " + show(D.chars[R.c]) + " to " + show(D.chars[R.b]), cx0 + cw * 0.22, cy0 + ch + 31);
      ctx.fillText("from " + show(D.chars[R.b]) + " to " + show(D.chars[R.c]) + " " + (R.sMax * 100).toFixed(1) + " points →", cx0 + cw * 0.78, cy0 + ch + 31); ctx.textAlign = "left";
      ctx.fillStyle = C.accent2; ctx.beginPath(); ctx.arc(CX(s), CY(ex), 6, 0, 7); ctx.fill();
      ctx.font = "12px " + C.mono; tag(ctx, C, ex.toFixed(1) + " bits worse", Math.min(Math.max(CX(s), cx0 + 70), cx0 + cw - 70), Math.max(CY(ex) - 12, cy0 + 12), C.text, "center");
      ro.textContent = "after " + ctxName(D.chars[R.a]) + ": moved " + (s * 100).toFixed(1) + " percentage points from " + show(D.chars[R.b]) + " to " + show(D.chars[R.c]) + (clamped ? " (limit: the smaller probability would reach 0)" : "") + " · " + ex.toFixed(2) + " extra bits · the data becomes 10^" + (ex * LOG10_2).toFixed(1) + " times less likely";
    }
    load(null);
    return { redraw: draw };
  });

  /* ================================================================== 4. which loss makes honesty the best policy? */
  Fig.register("ls-proper", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false;
    var S = { p: 0.7, a: [1, 0, 0, 0] };
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "p") { S.p = ctl.get("p"); draw(); } else if (n === "action:all") go({ a: [1, 1, 1, 1] }, 500);
    });
    var L = [
      { name: "accuracy (0/1 loss)", col: "danger", ymax: 1, f: function (p, q) { return p * (q < 0.5 ? 1 : q === 0.5 ? 0.5 : 0) + (1 - p) * (q > 0.5 ? 1 : q === 0.5 ? 0.5 : 0); } },
      { name: "absolute error", col: "accent2", ymax: 1, f: function (p, q) { return p * (1 - q) + (1 - p) * q; } },
      { name: "squared error", col: "accent3", ymax: 1, f: function (p, q) { return p * (1 - q) * (1 - q) + (1 - p) * q * q; } },
      { name: "log loss (bits)", col: "accent", ymax: 4, f: function (p, q) { q = Math.min(0.9975, Math.max(0.0025, q)); return -p * Math.log2(q) - (1 - p) * Math.log2(1 - q); } }
    ];
    var NQ = 200;
    function go(c, ms) {
      if (c.p !== undefined) { quiet = true; setRange(root, ctl, "p", c.p); quiet = false; }
      var from = { p: S.p, a: S.a.slice() }, to = { p: c.p !== undefined ? c.p : S.p, a: c.a || S.a.slice() };
      if (tw) tw.cancel();
      tw = Fig.tween(ms || 700, function (x) { var e = Fig.ease(x); S.p = x >= 1 ? to.p : Fig.lerp(from.p, to.p, e); S.a = to.a.map(function (v, j) { return x >= 1 ? v : Fig.lerp(from.a[j], v, e); }); draw(); });
    }
    Fig.stepper(root, [
      "A coin lands heads 70% of the time. A forecaster must announce a probability \\(q\\) for heads, then the coin is flipped, and the forecaster is charged a <b>loss</b>. First loss: <b>accuracy</b>, charge 1 if the forecast was on the wrong side of 0.5. The curve is the expected charge for each announcement \\(q\\). Any \\(q\\) above 0.5 gets the same 0.3. This loss cannot tell an honest 0.70 from a reckless 0.99.",
      "<b>Absolute error</b>: charge \\(|\\text{outcome} - q|\\), where the outcome is 1 for heads and 0 for tails. The expected charge falls in a straight line all the way to \\(q = 1\\). The best policy is to announce <b>certainty</b>: it costs 0.30, while the honest 0.70 costs 0.42. This loss rewards lying.",
      "<b>Squared error</b>: charge \\((\\text{outcome} - q)^2\\), proposed by Glenn Brier in 1950 for weather forecasts. A bowl whose bottom is exactly at \\(q = 0.7\\), the truth. The forecaster does best by being honest.",
      "<b>Log loss</b>: charge \\(-\\log_2\\) of the probability announced for what happened. Also a bowl with its bottom at \\(q = 0.7\\), at 0.881 bits, which is the entropy of the coin from the information post. It climbs to infinity as \\(q\\) approaches 0 or 1.",
      "Change the coin to 90% heads. The minima of squared error and log loss follow the truth to 0.9. Accuracy still accepts anything above 0.5, and absolute error still says \"announce 1\". A loss whose best announcement is the true probability is called a <b>proper</b> scoring rule.",
      "A fair coin. Accuracy and absolute error now see <b>no difference</b> between any two announcements: every \\(q\\) costs 0.5. Squared error and log loss still have a single best answer, \\(q = 0.5\\)."
    ], function (i) {
      if (i === 0) go({ p: 0.7, a: [1, 0, 0, 0] }); else if (i === 1) go({ p: 0.7, a: [1, 1, 0, 0] }); else if (i === 2) go({ p: 0.7, a: [1, 1, 1, 0] });
      else if (i === 3) go({ p: 0.7, a: [1, 1, 1, 1] }); else if (i === 4) go({ p: 0.9, a: [1, 1, 1, 1] }, 1200); else go({ p: 0.5, a: [1, 1, 1, 1] }, 1200);
    }, { hold: 6400 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 640 : 400; }, function () { draw(); });
    function best(l, p) {
      var vals = [], mn = Infinity, j;
      for (j = 0; j <= NQ; j++) { var v = L[l].f(p, j / NQ); vals.push(v); if (v < mn) mn = v; }
      var lo = -1, hi = -1; for (j = 0; j <= NQ; j++) if (vals[j] <= mn + 1e-9) { if (lo < 0) lo = j; hi = j; }
      return { vals: vals, mn: mn, lo: lo / NQ, hi: hi / NQ };
    }
    function bestText(l, bs, p) {
      if (bs.hi - bs.lo > 0.9) return "every q ties";
      if (bs.hi - bs.lo > 0.05) return "any q above 0.5 ties";
      return "best q = " + ((bs.lo + bs.hi) / 2).toFixed(2) + (Math.abs((bs.lo + bs.hi) / 2 - p) < 0.011 ? " = the truth" : "");
    }
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, p = S.p, out = [];
      ctx.clearRect(0, 0, W, H0);
      var cols = wide ? 2 : 1, rowsN = wide ? 2 : 4, gx = 52, pw = (W - 24 - gx * cols) / cols + 0, ph = (H0 - 30 - 56 * rowsN) / rowsN;
      L.forEach(function (ls, l) {
        var cI = wide ? l % 2 : 0, rI = wide ? Math.floor(l / 2) : l, ox = 12 + gx + cI * (pw + gx), oy = 34 + rI * (ph + 56), al = 0.1 + 0.9 * S.a[l];
        ctx.save(); ctx.globalAlpha = al;
        var bs = best(l, p), col = C[ls.col];
        function X(q) { return ox + pw * q; } function Y(v) { return oy + ph - ph * Math.min(v, ls.ymax) / ls.ymax; }
        ctx.fillStyle = C.text; ctx.font = "600 13px " + C.head; ctx.fillText(ls.name, ox, oy - 17);
        ctx.fillStyle = col; ctx.font = "11.5px " + C.mono; ctx.fillText(bestText(l, bs, p), ox + 160 + (wide ? 0 : 20), oy - 17);
        ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox, oy + ph); ctx.lineTo(ox + pw, oy + ph); ctx.stroke();
        ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "center";
        [0, 0.5, 1].forEach(function (v) { ctx.fillText(v === 0.5 ? "0.5" : String(v), X(v), oy + ph + 13); }); ctx.textAlign = "left";
        ctx.fillText(String(ls.ymax), ox - 16, oy + 8); ctx.fillText("0", ox - 10, oy + ph + 3);
        ctx.setLineDash([3, 4]); ctx.strokeStyle = Fig.alpha(C.text, 0.45); ctx.beginPath(); ctx.moveTo(X(p), oy); ctx.lineTo(X(p), oy + ph); ctx.stroke(); ctx.setLineDash([]);
        ctx.save(); ctx.beginPath(); ctx.rect(ox, oy - 2, pw, ph + 4); ctx.clip();
        ctx.strokeStyle = col; ctx.lineWidth = 2.4; ctx.beginPath();
        bs.vals.forEach(function (v, j) { var x = X(j / NQ), y = Y(v); if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }); ctx.stroke(); ctx.lineWidth = 1; ctx.restore();
        ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(X(bs.lo), oy + ph + 0.5); ctx.lineTo(X(bs.hi), oy + ph + 0.5); ctx.stroke(); ctx.lineWidth = 1; ctx.lineCap = "butt";
        var hv = ls.f(p, p); ctx.strokeStyle = C.text; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(X(p), Y(hv), 5, 0, 7); ctx.stroke(); ctx.lineWidth = 1;
        ctx.restore();
        out.push(ls.name + ": " + bestText(l, bs, p) + ", honest report costs " + hv.toFixed(3));
      });
      ro.textContent = "true chance of heads " + p.toFixed(2) + " · " + out.join(" · ");
    }
    draw();
    return { redraw: draw };
  });

  /* ================================================================== 5. the price of being wrong */
  Fig.register("ls-price", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, geo = null, drag = false;
    var S = { x: 0.25, mark: 0, tan: 0, focus: [1, 1, 1, 1], gap: 0 };
    var ctl = Fig.bind(root, function (n) { if (n.indexOf("action:") === 0) go({ x: parseFloat(n.slice(7)), mark: 1, tan: 1 }, 700); });
    var F = [
      { name: "log loss (bits)", col: "accent", f: function (x) { return -Math.log2(x); } },
      { name: "squared error", col: "accent3", f: function (x) { return (1 - x) * (1 - x); } },
      { name: "absolute error", col: "accent2", f: function (x) { return 1 - x; } },
      { name: "accuracy (0/1)", col: "danger", f: function (x) { return x < 0.5 ? 1 : 0; } }
    ];
    var YMAX = 7;
    function go(c, ms) {
      var keys = ["x", "mark", "tan", "gap"], from = {}, to = {}, fo0 = S.focus.slice();
      keys.forEach(function (k) { from[k] = S[k]; to[k] = c[k] !== undefined ? c[k] : S[k]; });
      var ft = c.focus || S.focus.slice(); if (tw) tw.cancel();
      tw = Fig.tween(ms || 800, function (t) { var e = Fig.ease(t); keys.forEach(function (k) { S[k] = t >= 1 ? to[k] : Fig.lerp(from[k], to[k], e); }); S.focus = ft.map(function (v, j) { return t >= 1 ? v : Fig.lerp(fo0[j], v, e); }); draw(); });
    }
    Fig.stepper(root, [
      "Now the other side of the same question. The model gave probability \\(p\\) to what actually happened. How much does each loss charge, as a function of \\(p\\)? Here are four, with the same names as before. (Squared error here is \\((1-p)^2\\); Brier's original adds the same term for every wrong option, which for two options doubles it and changes nothing below.)",
      "At \\(p = 0.25\\) the model gave the true outcome one chance in four. Log loss charges 2 bits, squared error 0.56, absolute error 0.75, accuracy 1 (wrong).",
      "Now a model that was <b>confident and wrong</b>: it gave the true outcome \\(p = 0.01\\). Log loss: 6.64 bits. Squared error 0.98, absolute error 0.99, accuracy 1. Three of the four losses have stopped growing; they are capped at 1. Only log loss keeps climbing, without limit, as \\(p\\) goes to 0.",
      "Slope is how a loss pushes. Raise \\(p\\) from 0.01 to 0.02 and the loss falls by: log loss <b>1.00</b> bit, squared error 0.020, absolute error 0.010, accuracy 0. The lines show these slopes. Log loss pushes about 50 times harder than squared error exactly where the model is most wrong.",
      "At \\(p = 0.9\\) the model is mostly right and the pushes shrink: log loss 0.016 per point, squared error 0.0019 (almost flat), absolute error still 0.010. Log loss asks for less and less as the model improves, but never stops asking.",
      "Look at accuracy alone. It is flat everywhere except for one jump at 0.5. Raise \\(p\\) from 0.01 to 0.02 and it changes by exactly 0: no hint of which way to go. A model cannot be improved step by step by a loss that is flat, which is why nobody trains directly on accuracy.",
      "One more fact about log loss in bits. A wrong answer means the true outcome had probability at most 1/2, so it costs at least 1 bit. The log-loss curve therefore lies on or above the accuracy curve everywhere. Lowering log loss lowers the error rate too: log loss is a smooth stand-in for accuracy, a <b>surrogate</b>."
    ], function (i) {
      if (i === 0) go({ x: 0.25, mark: 0, tan: 0, gap: 0, focus: [1, 1, 1, 1] });
      else if (i === 1) go({ x: 0.25, mark: 1, tan: 0, gap: 0, focus: [1, 1, 1, 1] });
      else if (i === 2) go({ x: 0.01, mark: 1, tan: 0, gap: 0, focus: [1, 1, 1, 1] });
      else if (i === 3) go({ x: 0.01, mark: 1, tan: 1, gap: 0, focus: [1, 1, 1, 1] });
      else if (i === 4) go({ x: 0.9, mark: 1, tan: 1, gap: 0, focus: [1, 1, 1, 1] });
      else if (i === 5) go({ x: 0.01, mark: 1, tan: 1, gap: 0, focus: [0.15, 0.15, 0.15, 1] });
      else go({ x: 0.3, mark: 1, tan: 0, focus: [1, 0.15, 0.15, 1], gap: 1 });
    }, { hold: 6600 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 520 : 380; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, x = Math.max(0.003, Math.min(0.997, S.x));
      ctx.clearRect(0, 0, W, H0);
      var l = 44, r = wide ? W - 290 : W - 14, t = 18, b = wide ? H0 - 40 : 300 - 40 + 18;
      function X(v) { return l + (r - l) * v; } function Y(v) { return b - (b - t) * Math.min(v, YMAX) / YMAX; }
      geo = { l: l, r: r };
      ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(l, t); ctx.lineTo(l, b); ctx.lineTo(r, b); ctx.stroke();
      ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.textAlign = "center";
      [0, 0.25, 0.5, 0.75, 1].forEach(function (v) { ctx.fillText(v === 0 || v === 1 ? String(v) : v.toFixed(2), X(v), b + 15); });
      ctx.fillText("probability the model gave to what actually happened", (l + r) / 2, b + 31); ctx.textAlign = "left";
      for (var v = 0; v <= YMAX; v++) { ctx.fillText(String(v), 24, Y(v) + 4); ctx.strokeStyle = Fig.alpha(C.line, 0.4); ctx.beginPath(); ctx.moveTo(l, Y(v)); ctx.lineTo(r, Y(v)); ctx.stroke(); }
      ctx.fillText("loss", 4, t - 4);
      if (S.gap > 0.01) {   // shade between log loss and the 0/1 loss
        ctx.fillStyle = Fig.alpha(C.accent, 0.13 * S.gap); ctx.beginPath(); ctx.moveTo(X(0.0055), Y(YMAX));
        for (var j = 0; j <= 200; j++) { var q = 0.0055 + 0.9945 * j / 200; ctx.lineTo(X(q), Y(F[0].f(q))); }
        for (j = 200; j >= 0; j--) { q = 0.0055 + 0.9945 * j / 200; ctx.lineTo(X(q), Y(F[3].f(q))); } ctx.closePath(); ctx.fill();
      }
      ctx.save(); ctx.beginPath(); ctx.rect(l, t - 2, r - l + 2, b - t + 4); ctx.clip();
      F.forEach(function (fn, k) {
        var col = C[fn.col]; ctx.globalAlpha = S.focus[k]; ctx.strokeStyle = col; ctx.lineWidth = 2.6; ctx.beginPath();
        var first = true;
        for (var j = 0; j <= 400; j++) { var q = 0.003 + 0.997 * j / 400, y = Y(fn.f(q)); if (k === 3 && j > 0 && Math.abs(fn.f(q) - fn.f(0.003 + 0.997 * (j - 1) / 400)) > 0.5) { ctx.lineTo(X(q), Y(fn.f(q - 0.0001))); ctx.moveTo(X(q), y); continue; } if (first) { ctx.moveTo(X(q), y); first = false; } else ctx.lineTo(X(q), y); }
        ctx.stroke(); ctx.lineWidth = 1;
        if (S.mark > 0.02 && S.tan > 0.02) {   // the push: a secant over +0.01, extended so the slope is visible
          var d = 0.01, sl = (fn.f(Math.min(x + d, 0.999)) - fn.f(x)) / d, y0 = fn.f(x);
          ctx.globalAlpha = S.focus[k] * S.tan; ctx.strokeStyle = col; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(X(x - 0.06), Y(y0 - sl * 0.06)); ctx.lineTo(X(x + 0.06), Y(y0 + sl * 0.06)); ctx.stroke(); ctx.lineWidth = 1;
        }
        ctx.globalAlpha = 1;
      });
      ctx.restore();
      if (S.mark > 0.02) {
        ctx.globalAlpha = S.mark; ctx.setLineDash([3, 4]); ctx.strokeStyle = Fig.alpha(C.text, 0.5); ctx.beginPath(); ctx.moveTo(X(x), t); ctx.lineTo(X(x), b); ctx.stroke(); ctx.setLineDash([]);
        F.forEach(function (fn, k) { ctx.fillStyle = C[fn.col]; ctx.globalAlpha = S.mark * Math.max(S.focus[k], 0.3); ctx.beginPath(); ctx.arc(X(x), Y(fn.f(x)), 5, 0, 7); ctx.fill(); });
        ctx.globalAlpha = 1;
      }
      // legend / table
      var tx = wide ? r + 24 : l, ty = wide ? t + 6 : b + 50;
      ctx.font = "11px " + C.mono; ctx.fillStyle = C.muted;
      ctx.fillText("p = " + x.toFixed(3) + (S.mark < 0.5 ? "   (drag the curve)" : ""), tx, ty + 4);
      ctx.fillText("loss", tx + (wide ? 130 : 150), ty + 4); ctx.fillText("drop for +0.01", tx + (wide ? 178 : 196), ty + 4);
      F.forEach(function (fn, k) {
        var yy = ty + 30 + k * 30, d = 0.01, v0 = fn.f(x), drop = v0 - fn.f(Math.min(x + d, 0.999));
        ctx.globalAlpha = Math.max(S.focus[k], 0.35); ctx.fillStyle = C[fn.col]; ctx.fillRect(tx, yy - 11, 12, 12);
        ctx.fillStyle = C.text; ctx.font = "12px " + C.body; ctx.fillText(fn.name, tx + 20, yy);
        ctx.font = "13px " + C.mono; ctx.fillText(v0 < 10 ? v0.toFixed(3) : v0.toFixed(1), tx + (wide ? 130 : 150), yy); ctx.fillText(drop.toFixed(4), tx + (wide ? 180 : 198), yy);
        ctx.globalAlpha = 1;
      });
      ro.textContent = "model gave p = " + x.toFixed(3) + " to what happened · " + F.map(function (fn) { return fn.name + " " + fn.f(x).toFixed(3) + " (drops " + (fn.f(x) - fn.f(Math.min(x + 0.01, 0.999))).toFixed(4) + " for +0.01)"; }).join(" · ");
    }
    function setX(e) { if (!geo) return; var rc = canvas.getBoundingClientRect(); var v = (e.clientX - rc.left - geo.l) / (geo.r - geo.l); S.x = Math.max(0.003, Math.min(0.997, v)); S.mark = 1; if (tw) tw.cancel(); draw(); }
    canvas.addEventListener("pointerdown", function (e) { drag = true; canvas.setPointerCapture(e.pointerId); setX(e); });
    canvas.addEventListener("pointermove", function (e) { if (drag) setX(e); });
    canvas.addEventListener("pointerup", function () { drag = false; });
    canvas.style.touchAction = "none"; canvas.style.cursor = "ew-resize";
    draw();
    return { redraw: draw };
  });

  /* ================================================================== 6. reading a loss number */
  Fig.register("ll-units", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false;
    var S = { L: Math.log(27), d: 0.1 }, TT = 1000;
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "L") { S.L = ctl.get("L"); draw(); } else if (n === "d") { S.d = ctl.get("d"); draw(); } else if (n === "len") { TT = +ctl.get("len"); draw(); }
    });
    function go(c, ms) {
      quiet = true; if (c.L !== undefined) setRange(root, ctl, "L", c.L); if (c.d !== undefined) setRange(root, ctl, "d", c.d); if (c.len) { TT = c.len; setSeg(root, "len", String(c.len), ctl); } quiet = false;
      var from = { L: S.L, d: S.d }, to = { L: c.L !== undefined ? c.L : S.L, d: c.d !== undefined ? c.d : S.d }; if (tw) tw.cancel();
      tw = Fig.tween(ms || 900, function (x) { var e = Fig.ease(x); S.L = x >= 1 ? to.L : Fig.lerp(from.L, to.L, e); S.d = x >= 1 ? to.d : Fig.lerp(from.d, to.d, e); draw(); });
    }
    Fig.stepper(root, [
      "A model that knows nothing about the 27 symbols of the names gives each one \\(1/27\\). Its loss, the average of \\(-\\ln q\\) over the data, is \\(\\ln 27 = 3.30\\) <b>nats</b> (natural-log units; 4.75 bits), a perplexity of 27. This is the baseline: a model scoring worse than this is doing worse than knowing nothing.",
      "A model of letter frequencies: 2.82 nats, which is 4.07 bits and a perplexity of 16.8. Each step down the ruler is a model that knows something more.",
      "The bigram model, 2.454 nats = 3.540 bits. The card on the right: perplexity \\(e^{2.454} = 11.6\\). The one next to it says that the probability the model typically gave to the real next letter is \\(e^{-2.454} = 8.6\\%\\), which is one over the perplexity: the geometric mean of Basics 3.",
      "Small steps are bigger than they look. A model at 3.0 nats improves to 2.9. Perplexity falls from 20.1 to 18.2, 9.5% fewer effective choices. For a text of 1,000 symbols, though, the better model finds it \\(e^{100} \\approx 10^{43}\\) times more probable.",
      "A loss of exactly 1 nat is a perplexity of \\(e = 2.72\\), a typical probability of 37%, and 1.443 bits. The conversion is always the same: <b>bits = nats / ln 2 = nats × 1.4427</b>. Always say which unit and per what (symbol, byte, word), as in Basics 3."
    ], function (i) {
      if (i === 0) go({ L: Math.log(27), d: 0.1 }); else if (i === 1) go({ L: 2.8227 }); else if (i === 2) go({ L: 2.454 });
      else if (i === 3) go({ L: 3.0, d: 0.1, len: 1000 }); else go({ L: 1.0, d: 0.1 });
    }, { hold: 6400 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 520 : 330; }, function () { draw(); });
    var MARKS = [[0, "perfect: 0", 4], [2.454, "bigram on names: 2.45", 3], [2.8227, "letter frequencies: 2.82", 2], [Math.log(27), "uniform over 27: 3.30", 1], [Math.log(64), "uniform over 64 (Kannada): 4.16", 0]];
    function big(l10) { return l10 < 6 ? Math.pow(10, l10).toLocaleString(undefined, { maximumFractionDigits: 0 }) : "10^" + l10.toFixed(1); }
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, L = S.L, d = S.d, LMAX = 6;
      ctx.clearRect(0, 0, W, H0);
      var l = 24, r = W - 24, base = 136;
      function X(v) { return l + (r - l) * v / LMAX; }
      ctx.strokeStyle = C.text; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(l, base); ctx.lineTo(r, base); ctx.stroke(); ctx.lineWidth = 1;
      ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.textAlign = "center";
      for (var v = 0; v <= LMAX; v++) { ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(X(v), base - 4); ctx.lineTo(X(v), base + 5); ctx.stroke(); ctx.fillText(String(v), X(v), base + 18); }
      ctx.fillText("loss in nats  (lower is better)", (l + r) / 2, base + 34); ctx.textAlign = "left";
      MARKS.forEach(function (m) { ctx.strokeStyle = Fig.alpha(C.muted, 0.7); ctx.beginPath(); ctx.moveTo(X(m[0]), base); ctx.lineTo(X(m[0]), 20 + m[2] * 22); ctx.stroke(); });
      ctx.font = "11px " + C.mono;
      MARKS.forEach(function (m) { var txt = m[1], w = ctx.measureText(txt).width, x0 = Math.min(X(m[0]) + 4, W - w - 8); tag(ctx, C, txt, x0, 20 + m[2] * 22 + 4, C.text, "left"); });
      // the model and its improved version
      ctx.fillStyle = C.accent2; ctx.beginPath(); ctx.moveTo(X(Math.max(L - d, 0)), base); ctx.lineTo(X(Math.max(L - d, 0)) - 6, base + 11); ctx.lineTo(X(Math.max(L - d, 0)) + 6, base + 11); ctx.fill();
      ctx.fillStyle = C.danger; ctx.beginPath(); ctx.arc(X(L), base, 7, 0, 7); ctx.fill();
      // cards
      var ppl = Math.exp(L), p1 = Math.exp(-L), l10t = L * TT / Math.log(10), Lb = Math.max(L - d, 0), ppl2 = Math.exp(Lb), gain = d * TT / Math.log(10);
      var cards = [
        ["the loss, two ways", L.toFixed(3) + " nats", "= " + (L / LN2).toFixed(3) + " bits"],
        ["perplexity", ppl < 1000 ? ppl.toFixed(2) : Math.round(ppl).toLocaleString(), "sides of the equivalent die"],
        ["typical probability of the truth", (p1 * 100 < 0.1 ? (p1 * 100).toExponential(1) : (p1 * 100).toFixed(1)) + "%", "= 1 / perplexity"],
        ["probability of a " + TT.toLocaleString() + "-symbol text", "1 in " + big(l10t), "= e^(−loss × " + TT.toLocaleString() + ")"],
        ["a model " + d.toFixed(2) + " nats better", "perplexity " + ppl2.toFixed(2), "finds that text 10^" + gain.toFixed(1) + " times more likely (" + (100 * (1 - ppl2 / ppl)).toFixed(1) + "% fewer choices)"]
      ];
      var cw = wide ? (W - 24 - 4 * 10) / 5 : (W - 24 - 10) / 2, ch = wide ? 120 : 96, y0 = base + 54;
      cards.forEach(function (cd, i) {
        var cx = wide ? 12 + i * (cw + 10) : 12 + (i % 2) * (cw + 10), cy = wide ? y0 : y0 + Math.floor(i / 2) * (ch + 8);
        if (!wide && i === 4) { cx = 12; }
        var wd = !wide && i === 4 ? W - 24 : cw;
        ctx.fillStyle = Fig.alpha(C.bg3, 0.9); ctx.fillRect(cx, cy, wd, ch); ctx.strokeStyle = C.line; ctx.strokeRect(cx + 0.5, cy + 0.5, wd - 1, ch - 1);
        ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.fillText(cd[0], cx + 8, cy + 16, wd - 14);
        ctx.fillStyle = i === 4 ? C.accent2 : C.text; ctx.font = "600 " + (wide ? 18 : 16) + "px " + C.mono; ctx.fillText(cd[1], cx + 8, cy + 46, wd - 14);
        ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono;
        var words = cd[2].split(" "), line = "", yy = cy + 68;
        words.forEach(function (w) { var t2 = line ? line + " " + w : w; if (ctx.measureText(t2).width > wd - 16) { ctx.fillText(line, cx + 8, yy); yy += 14; line = w; } else line = t2; });
        ctx.fillText(line, cx + 8, yy);
      });
      ro.textContent = "loss " + L.toFixed(3) + " nats = " + (L / LN2).toFixed(3) + " bits · perplexity " + ppl.toFixed(2) + " · typical probability of the truth " + (p1 * 100).toFixed(2) + "% · a " + TT.toLocaleString() + "-symbol text has probability 10^-" + l10t.toFixed(1) + " · improving by " + d.toFixed(2) + " nats makes it 10^" + gain.toFixed(1) + " times more likely";
    }
    draw();
    return { redraw: draw };
  });
})();
