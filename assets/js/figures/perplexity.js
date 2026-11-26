/* Figures for "Basics: Perplexity".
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
      var seqs = words.map(function (w) { var s = [0]; Array.from(w).forEach(function (c) { s.push(stoi[c]); }); s.push(0); return s; });
      var N = new Float64Array(V * V), R = new Float64Array(V), T = 0;
      seqs.forEach(function (s) { for (var i = 0; i + 1 < s.length; i++) { N[s[i] * V + s[i + 1]]++; R[s[i]]++; T++; } });
      var next = new Float64Array(V); for (var a = 0; a < V; a++) for (var b = 0; b < V; b++) next[b] += N[a * V + b] / T;
      var enc = typeof TextEncoder !== "undefined" ? new TextEncoder() : null;
      var bytes = 0; words.forEach(function (w) { bytes += (enc ? enc.encode(w).length : w.length) + 1; });
      function row(a) { var p = new Float64Array(V); for (var b = 0; b < V; b++) p[b] = R[a] ? N[a * V + b] / R[a] : 0; return p; }
      return { key: key, words: words, seqs: seqs, chars: chars, V: V, stoi: stoi, N: N, R: R, T: T, next: next, row: row, bytes: bytes, enc: enc };
    });
    return cache[key];
  }
  function failed(root, e) { var s = root.querySelector(".fig-stage"); if (s) s.innerHTML = '<p style="padding:16px;color:var(--danger)">Could not load data: ' + Fig.esc(e.message) + "</p>"; }
  function show(c) { return c === "." ? "end" : c; }
  function hue(k, n) { return "hsl(" + Math.round((200 + k * 360 / n) % 360) + ",62%,56%)"; }
  function H(p) { var h = 0; for (var i = 0; i < p.length; i++) if (p[i] > 0) h -= p[i] * Math.log2(p[i]); return h; }
  function big(x) {
    if (!isFinite(x)) return "∞";
    if (x < 1000) return x.toFixed(x < 10 ? 2 : 1);
    if (x < 1e6) return Math.round(x).toLocaleString();
    var e = Math.floor(Math.log10(x)); return (x / Math.pow(10, e)).toFixed(1) + "×10^" + e;
  }

  /* ================================================================== 1. the equivalent fair die */
  Fig.register("pp-die", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), sel = root.querySelector("select"), D = null, cv = null, tw = null;
    var dist = null, labels = null, name = "", view = { die: 0 }, cur = null;
    var ctl = Fig.bind(root, function (n) {
      if (n.indexOf("action:") === 0) set(n.slice(7));
      else if (n === "corpus") load(true);
    });
    var PRESET = {
      fair6: { name: "a fair six-sided die", p: [1, 1, 1, 1, 1, 1].map(function () { return 1 / 6; }), labels: ["1", "2", "3", "4", "5", "6"] },
      loaded: { name: "a loaded die (6 comes up half the time)", p: [0.1, 0.1, 0.1, 0.1, 0.1, 0.5], labels: ["1", "2", "3", "4", "5", "6"] }
    };
    function load(useSel) {
      return corpus(ctl.get("corpus") || "names").then(function (c) {
        D = c;
        sel.innerHTML = '<option value="any">any position</option>' + c.chars.map(function (ch, i) { return c.R[i] ? '<option value="' + i + '">after ' + Fig.esc(ch === "." ? "start" : ch) + '</option>' : ""; }).join("");
        sel.value = String(c.key === "kannada" ? c.stoi["\u0C95"] : c.stoi.q);
        if (useSel) fromSel(); else draw();
      }).catch(function (e) { failed(root, e); });
    }
    sel.addEventListener("change", fromSel);
    function fromSel() {
      if (!D) return;
      var p = sel.value === "any" ? D.next : D.row(+sel.value), items = [];
      for (var i = 0; i < p.length; i++) if (p[i] > 0) items.push([p[i], show(D.chars[i])]);
      items.sort(function (a, b) { return b[0] - a[0]; });
      apply(items.map(function (x) { return x[0]; }), items.map(function (x) { return x[1]; }), (D.key === "names" ? "names: " : "Kannada: ") + (sel.value === "any" ? "the symbol at any position" : "the symbol " + sel.options[sel.selectedIndex].text));
    }
    function set(k) {
      if (PRESET[k]) apply(PRESET[k].p, PRESET[k].labels, PRESET[k].name);
      else if (k === "afterq" && D) { sel.value = String(D.stoi.q); fromSel(); }
      else if (k === "any" && D) { sel.value = "any"; fromSel(); }
      else if (k === "uniform" && D) { var u = []; for (var i = 0; i < D.V; i++) u.push(1 / D.V); apply(u, D.chars.map(show), "all " + D.V + " symbols equally likely"); }
    }
    function apply(p, lab, nm) {
      dist = p; labels = lab; name = nm; view.die = 0;
      if (tw) tw.cancel();
      tw = Fig.tween(1700, function (t) { view.die = Fig.ease(Math.max(0, (t - 0.25) / 0.75)); draw(); });
    }
    Fig.stepper(root, [
      "A fair six-sided die. Draw each face as a rectangle, as in the previous post: width = its probability (1/6), height = its surprise (\\(\\log_2 6 = 2.58\\) bits). The area is the entropy, 2.58 bits. How unpredictable is this die? As unpredictable as a die with <b>6</b> sides. Obviously.",
      "Now a loaded die that shows 6 half the time. Its entropy is 2.16 bits, lower: it is easier to guess. Which <b>fair</b> die has exactly that entropy? Solve \\(\\log_2 k = 2.16\\): a die with <b>4.47</b> sides. The loaded six-sided die is as unpredictable as a fair 4.47-sided one.",
      "That number is the <b>perplexity</b>: \\(2^{H}\\), the number of sides of the fair die with the same entropy. Now the letter after q in the names: entropy 1.38 bits, so perplexity \\(2^{1.38} = 2.60\\). After q, choosing the next letter is like rolling a fair die with about two and a half sides.",
      "The letter at any position of a name, with no context: entropy 4.07 bits, perplexity <b>16.8</b>. There are 27 possible symbols, but because some are far more common than others, the choice is as hard as one among about 17 equally likely ones.",
      "All 27 symbols equally likely: perplexity <b>27</b>, the most possible. Perplexity always lies between 1 (certain) and the number of possible outcomes (uniform). It is the <b>effective number of choices</b>."
    ], function (i) {
      var k = ["fair6", "loaded", "afterq", "any", "uniform"][i];
      if (i < 2) { set(k); return; }
      // the narration is about the English names: switch back to them if needed, then wait for the data
      if (ctl.values.corpus !== "names" || !D) {
        root.querySelectorAll('.seg[data-param="corpus"] button').forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-value") === "names"); });
        ctl.values.corpus = "names";
        load(false).then(function () { set(k); });
      } else set(k);
    }, { hold: 5600 });
    cv = Fig.canvas(canvas, function (w) { return w < 640 ? 470 : 280; }, function () { draw(); });
    function rects(ctx, C, ox, oy, w, h, ps, labs, cap, colorFn, title) {
      function Y(s) { return oy + h - h * Math.min(s, cap) / cap; }
      ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox, oy + h); ctx.lineTo(ox + w, oy + h); ctx.stroke();
      ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText(title, ox, oy - 8);
      var x = ox;
      ps.forEach(function (p, k) {
        var ww = w * p, s = -Math.log2(p), y = Y(s);
        ctx.fillStyle = colorFn(k); ctx.fillRect(x, y, Math.max(ww - 0.8, 0.4), oy + h - y);
        if (ww > 16 && labs) { ctx.fillStyle = C.text; ctx.font = "12px " + C.body; ctx.textAlign = "center"; ctx.fillText(labs[k], x + ww / 2, Math.min(oy + h - 5, y + 15)); ctx.textAlign = "left"; }
        x += ww;
      });
    }
    function draw() {
      if (!cv || !dist) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, narrow = W < 640, ent = H(dist), k = Math.pow(2, ent);
      ctx.clearRect(0, 0, W, H0);
      var cap = Math.max(5.2, Math.log2(Math.max(dist.length, 6)) + 0.6);
      var pw = narrow ? W - 50 : (W - 110) / 2, ph = narrow ? (H0 - 110) / 2 : H0 - 70, ox = 36, oy = 28;
      rects(ctx, C, ox, oy, pw, ph, dist, labels, cap, function (j) { return Fig.alpha(hue(j * 7, dist.length * 7 + 1), 0.85); }, "the real distribution");
      // equivalent fair die: k rectangles of width 1/k (the last one fractional), all of height log2 k; grows in with view.die
      var ox2 = narrow ? ox : ox + pw + 70, oy2 = narrow ? oy + ph + 60 : oy, shown = view.die, kk = 1 + (k - 1) * shown, full = Math.floor(kk), frac = kk - full;
      var ps = []; for (var j = 0; j < full; j++) ps.push(1 / kk); if (frac > 1e-6) ps.push(frac / kk);
      function Y2(s) { return oy2 + ph - ph * Math.min(s, cap) / cap; }
      ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(ox2, oy2); ctx.lineTo(ox2, oy2 + ph); ctx.lineTo(ox2 + pw, oy2 + ph); ctx.stroke();
      ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText("the fair die with the same entropy", ox2, oy2 - 8);
      var x = ox2, yh = Y2(Math.log2(kk));
      ps.forEach(function (p, j) { var ww = pw * p; ctx.fillStyle = j === ps.length - 1 && frac > 1e-6 ? Fig.alpha(C.accent, 0.45) : Fig.alpha(C.accent, 0.85); ctx.fillRect(x, yh, Math.max(ww - 0.8, 0.4), oy2 + ph - yh); x += ww; });
      ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono;
      for (var s = 0; s <= cap; s += 2) { ctx.fillText(s + "", ox - 14, oy + ph - ph * s / cap + 4); ctx.fillText(s + "", ox2 - 14, oy2 + ph - ph * s / cap + 4); }
      ctx.fillText("bits", 4, oy + 8);
      if (!narrow) { ctx.fillStyle = C.text; ctx.font = "22px " + C.head; ctx.fillText("=", ox + pw + 26, oy + ph / 2); ctx.font = "10.5px " + C.mono; ctx.fillStyle = C.muted; ctx.fillText("same area", ox + pw + 12, oy + ph / 2 + 18); }
      ctx.fillStyle = C.text; ctx.font = "600 18px " + C.head;
      ctx.fillText("perplexity = 2^" + ent.toFixed(2) + " = " + kk.toFixed(2) + " sides", ox2 + 6, oy2 + 18);
      ro.textContent = name + " · " + dist.length + " outcomes · entropy " + ent.toFixed(3) + " bits · perplexity " + k.toFixed(3) + " (between 1 and " + dist.length + ")";
    }
    load(false);
    set("fair6");
    return { redraw: draw };
  });

  /* ================================================================== 2. ten predictions: geometric mean */
  Fig.register("pp-geo", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, ps = [0.5, 0.25, 0.125], drag = -1, geo = null, tw = null;
    var ctl = Fig.bind(root, function (n) {
      if (n === "action:half") animate([0.5, 0.25, 0.125]);
      else if (n === "action:good") animate(fill(10, 0.9));
      else if (n === "action:disaster") { var a = fill(10, 0.9); a[6] = 0.001; animate(a); }
      else if (n === "action:zero") { var b = fill(10, 0.9); b[6] = 0; animate(b); }
      else if (n === "action:mixed") animate([0.6, 0.3, 0.05, 0.8, 0.2, 0.45, 0.1, 0.7, 0.35, 0.9]);
    });
    function fill(n, v) { var a = []; for (var i = 0; i < n; i++) a.push(v); return a; }
    function animate(target) {
      var from = ps.slice(); while (from.length < target.length) from.push(target[from.length]); from = from.slice(0, target.length);
      if (tw) tw.cancel();
      tw = Fig.tween(900, function (t) { var e = Fig.ease(t); ps = target.map(function (v, i) { return Fig.lerp(from[i], v, e); }); if (t >= 1) ps = target.slice(); draw(); });
    }
    Fig.stepper(root, [
      "A model makes three predictions, and gives the outcomes that actually happened probabilities <b>1/2</b>, <b>1/4</b> and <b>1/8</b>. The probability of all three happening is the product: \\(\\tfrac12 \\cdot \\tfrac14 \\cdot \\tfrac18 = \\tfrac{1}{64}\\).",
      "What <b>single</b> probability, used three times, gives the same product? \\(\\sqrt[3]{1/64} = 1/4\\). That is the <b>geometric mean</b>, and its inverse, <b>4</b>, is the perplexity: on average, the model behaved as if it were choosing among 4 equally likely options.",
      "Ten predictions, each giving the true outcome probability 0.9: perplexity \\(1/0.9 = 1.11\\). A very good model is almost never perplexed.",
      "Now make <b>one</b> of the ten a disaster: probability 0.001. The ordinary average of the ten probabilities barely moves (0.90 to 0.81). The geometric mean collapses, and the perplexity doubles to <b>2.19</b>. One confident mistake costs as much as dozens of good guesses.",
      "Make it exactly 0 and the product is 0: perplexity is <b>infinite</b>. That is why every model must keep a little probability for everything, as smoothing did in the first post. Now drag the bars yourself."
    ], function (i) {
      if (i <= 1) animate([0.5, 0.25, 0.125]);
      if (i === 2) animate(fill(10, 0.9));
      if (i === 3) { var a = fill(10, 0.9); a[6] = 0.001; animate(a); }
      if (i === 4) { var b = fill(10, 0.9); b[6] = 0; animate(b); }
    }, { hold: 5600 });
    cv = Fig.canvas(canvas, 290, function () { draw(); });
    function stats() {
      var n = ps.length, ar = 0, lg = 0, zero = false;
      ps.forEach(function (p) { ar += p; if (p <= 0) zero = true; else lg += Math.log2(p); });
      return { n: n, ar: ar / n, geo: zero ? 0 : Math.pow(2, lg / n), ppl: zero ? Infinity : Math.pow(2, -lg / n), bits: zero ? Infinity : -lg / n, prod: zero ? 0 : Math.pow(2, lg) };
    }
    function draw() {
      if (!cv) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, n = ps.length, l = 44, r = W - (W > 640 ? 250 : 14), t = 20, b = H0 - 40, bw = (r - l) / n, s = stats();
      ctx.clearRect(0, 0, W, H0);
      geo = { l: l, bw: bw, t: t, b: b };
      ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(l, t); ctx.lineTo(l, b); ctx.lineTo(r, b); ctx.stroke();
      ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono;
      [0, 0.25, 0.5, 0.75, 1].forEach(function (v) { ctx.fillText(v.toFixed(2), 6, b - (b - t) * v + 4); });
      ctx.fillText("probability given to what actually happened (drag)", l, H0 - 6);
      ps.forEach(function (p, i) {
        var x = l + i * bw + bw * 0.18, w = bw * 0.64, y = b - (b - t) * p;
        ctx.fillStyle = p < 0.01 ? C.danger : Fig.alpha(C.accent3, 0.85); ctx.fillRect(x, y, w, b - y);
        if (p < 0.01) { ctx.fillStyle = C.danger; ctx.fillRect(x, b - 3, w, 3); }
        ctx.fillStyle = C.text; ctx.font = "11px " + C.mono; ctx.textAlign = "center"; ctx.fillText(p < 0.01 ? (p === 0 ? "0" : p.toExponential(0)) : p.toFixed(2), x + w / 2, y - 5); ctx.textAlign = "left";
      });
      function hline(v, col, lab, dy) {
        var y = b - (b - t) * v, ly = y - 5 + (dy || 0), tw0 = ctx.measureText(lab).width, lx = r - tw0 - 4;
        ctx.strokeStyle = col; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(l, y); ctx.lineTo(r, y); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = Fig.alpha(C.bg, 0.92); ctx.fillRect(lx - 4, ly - 11, tw0 + 8, 15);  // keep the label readable over the bars
        ctx.fillStyle = col; ctx.fillText(lab, lx, ly);
      }
      ctx.font = "11px " + C.mono;
      hline(s.ar, C.accent2, "ordinary average " + s.ar.toFixed(3), s.ar - s.geo < 0.06 ? -10 : 0);
      hline(s.geo, C.accent, "geometric mean " + s.geo.toFixed(3), 0);
      var tx = W > 640 ? r + 24 : l, ty = W > 640 ? t + 10 : t + 2;
      if (W > 640) {
        ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono;
        ctx.fillText("product of all " + n, tx, ty + 8); ctx.fillStyle = C.text; ctx.font = "15px " + C.mono; ctx.fillText(s.prod === 0 ? "0" : s.prod < 1e-3 ? s.prod.toExponential(2) : s.prod.toPrecision(3), tx, ty + 28);
        ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText("average surprise", tx, ty + 60); ctx.fillStyle = C.text; ctx.font = "15px " + C.mono; ctx.fillText(isFinite(s.bits) ? s.bits.toFixed(3) + " bits" : "∞", tx, ty + 80);
        ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText("perplexity = 1 / geometric mean", tx, ty + 112);
        ctx.fillStyle = isFinite(s.ppl) ? C.accent : C.danger; ctx.font = "600 34px " + C.head; ctx.fillText(isFinite(s.ppl) ? s.ppl.toFixed(2) : "∞", tx, ty + 150);
      }
      ro.textContent = n + " predictions · product " + (s.prod === 0 ? "0" : s.prod.toExponential(3)) + " · ordinary average " + s.ar.toFixed(3) + " · geometric mean " + s.geo.toFixed(4) + " · average surprise " + (isFinite(s.bits) ? s.bits.toFixed(3) + " bits" : "∞") + " · perplexity " + (isFinite(s.ppl) ? s.ppl.toFixed(3) : "∞");
    }
    function at(e) { var rc = canvas.getBoundingClientRect(); return { i: Math.floor((e.clientX - rc.left - geo.l) / geo.bw), y: e.clientY - rc.top }; }
    function move(e) { if (drag < 0) return; var a = at(e), v = (geo.b - a.y) / (geo.b - geo.t); ps[drag] = Math.max(0, Math.min(1, Math.round(v * 1000) / 1000)); draw(); }
    canvas.addEventListener("pointerdown", function (e) { if (!geo) return; var a = at(e); if (a.i >= 0 && a.i < ps.length) { drag = a.i; canvas.setPointerCapture(e.pointerId); move(e); } });
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", function () { drag = -1; });
    canvas.style.touchAction = "none"; canvas.style.cursor = "ns-resize";
    draw();
    return { redraw: draw };
  });

  /* ================================================================== 3. same predictions, different units */
  Fig.register("pp-units", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), tbl = root.querySelector(".pp-table"), D = null, cv = null, tw = null;
    var view = { group: 0, bytes: 0 }, unit = "symbol";
    var ctl = Fig.bind(root, function (n) {
      if (n === "corpus") load(); else if (n === "model") { draw(); table(); }
      else if (n === "unit") { unit = ctl.get("unit"); animateTo({ group: unit === "word" ? 1 : 0, bytes: unit === "byte" ? 1 : 0 }); table(); }
    });
    function load() { corpus(ctl.get("corpus")).then(function (c) { D = c; draw(); table(); }).catch(function (e) { failed(root, e); }); }
    function prob(kind, a, b) { if (kind === "uniform") return 1 / D.V; if (kind === "freq") return D.next[b]; return D.N[a * D.V + b] / D.R[a]; }
    function totalBits(kind) { var s = 0; for (var a = 0; a < D.V; a++) for (var b = 0; b < D.V; b++) { var n = D.N[a * D.V + b]; if (n) s -= n * Math.log2(prob(kind, a, b)); } return s; }
    function animateTo(t) { var from = { group: view.group, bytes: view.bytes }; if (tw) tw.cancel(); tw = Fig.tween(1200, function (x) { var e = Fig.ease(x); view.group = Fig.lerp(from.group, t.group, e); view.bytes = Fig.lerp(from.bytes, t.bytes, e); draw(); }); }
    function setSeg(param, v) { root.querySelectorAll('.seg[data-param="' + param + '"] button').forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-value") === v); }); }
    function table() {
      if (!D) return;
      var narrow = root.clientWidth < 560, kinds = [["uniform", "uniform"], ["freq", narrow ? "frequencies" : "letter frequencies"], ["bigram", "bigram"]], nw = D.words.length;
      var h = '<div class="table-wrap" style="margin:8px 14px' + (narrow ? ';font-size:13px' : '') + '"><table class="nc-tab"><tr><th>model</th>' + (narrow ? '' : '<th>bits in total</th>') + '<th>per symbol</th><th>per byte</th><th>per ' + (D.key === "names" ? "name" : "word") + '</th></tr>';
      kinds.forEach(function (k) {
        var tb = totalBits(k[0]);
        h += '<tr' + (k[0] === ctl.get("model") ? ' style="background:color-mix(in srgb, var(--accent) 10%, transparent)"' : '') + '><td>' + k[1] + '</td>' + (narrow ? '' : '<td class="num">' + Math.round(tb).toLocaleString() + '</td>') + '<td class="num">' + big(Math.pow(2, tb / D.T)) + '</td><td class="num">' + big(Math.pow(2, tb / D.bytes)) + '</td><td class="num">' + big(Math.pow(2, tb / nw)) + '</td></tr>';
      });
      tbl.innerHTML = h + '</table></div><p style="margin:0 16px 6px;font-size:12.5px;color:var(--muted)">perplexity in each unit, from the same total: ' + D.T.toLocaleString() + ' symbols, ' + D.bytes.toLocaleString() + ' bytes, ' + nw.toLocaleString() + (D.key === "names" ? ' names' : ' words') + '</p>';
    }
    Fig.stepper(root, [
      "Here are the first few names, scored letter by letter by the bigram model. Each letter is a segment whose length is its surprise in bits. The whole dataset is one long ribbon like this, 807,727 bits long.",
      "Cut the ribbon at every symbol: 228,146 pieces averaging 3.54 bits, so the perplexity <b>per symbol</b> is \\(2^{3.54} = 11.6\\).",
      "Now cut the same ribbon only at the end of each name: 32,033 pieces averaging 25.2 bits, so the perplexity <b>per name</b> is \\(2^{25.2}\\): about <b>39 million</b>. Same model, same predictions, same total. As if choosing one name among 39 million equally likely ones.",
      "Kannada is written with three bytes per code point. The bigram model's perplexity is 12.8 <b>per code point</b>, 2.52 <b>per byte</b> and 1.4 billion <b>per word</b>, all from one ribbon.",
      "So a perplexity means nothing without its unit, and two perplexities can only be compared on the <b>same text</b>, cut the <b>same way</b>. Switch the unit and the model below to see every combination."
    ], function (i) {
      var c = i === 3 ? "kannada" : "names", u = ["symbol", "symbol", "word", "byte", "symbol"][i];
      setSeg("corpus", c); setSeg("model", "bigram"); setSeg("unit", u);
      if (ctl.values) { ctl.values.corpus = c; ctl.values.model = "bigram"; ctl.values.unit = u; }
      unit = u;
      corpus(c).then(function (d) { D = d; animateTo({ group: u === "word" ? 1 : 0, bytes: u === "byte" ? 1 : 0 }); table(); });
    }, { hold: 5600 });
    cv = Fig.canvas(canvas, 170, function () { draw(); table(); });
    function draw() {
      if (!cv || !D) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, kind = ctl.get("model") || "bigram";
      ctx.clearRect(0, 0, W, H0);
      // ribbon: first words until the width is filled; scale 9 px per bit
      var x = 10, y = 50, sc = Math.max(4, Math.min(9, (W - 20) / 70)), wi = 0, segs = [];
      while (x < W - 10 && wi < D.seqs.length) {
        var s = D.seqs[wi], start = x;
        for (var i = 0; i + 1 < s.length; i++) { var p = prob(kind, s[i], s[i + 1]), bits = -Math.log2(p); segs.push({ x: x, w: bits * sc, sym: s[i + 1], word: wi, bits: bits }); x += bits * sc; }
        segs.push({ end: true, x0: start, x1: x, word: wi }); wi++;
      }
      segs.forEach(function (g) {
        if (g.end) return;
        ctx.fillStyle = Fig.alpha(hue(g.sym * 5, D.V * 5), 0.85); ctx.fillRect(g.x, y, Math.max(g.w - 0.7, 0.5), 34);
        if (g.w > 14) { ctx.fillStyle = C.page; ctx.font = "13px " + C.body; ctx.textAlign = "center"; ctx.fillText(show(D.chars[g.sym]), g.x + g.w / 2, y + 22); ctx.textAlign = "left"; }
        // symbol cuts fade out when grouping by word
        ctx.strokeStyle = Fig.alpha(C.text, 0.9 * (1 - view.group)); ctx.beginPath(); ctx.moveTo(g.x, y - 6); ctx.lineTo(g.x, y + 40); ctx.stroke();
        // byte cuts: three per Kannada code point (one per letter for English names)
        if (view.bytes > 0.01) {
          var nb = D.enc && D.chars[g.sym] !== "." ? D.enc.encode(D.chars[g.sym]).length : 1;
          for (var k = 1; k < nb; k++) { ctx.strokeStyle = Fig.alpha(C.accent2, view.bytes); ctx.beginPath(); ctx.moveTo(g.x + g.w * k / nb, y + 4); ctx.lineTo(g.x + g.w * k / nb, y + 30); ctx.stroke(); }
        }
      });
      segs.forEach(function (g) {
        if (!g.end) return;
        ctx.strokeStyle = Fig.alpha(C.accent, 0.35 + 0.65 * view.group); ctx.lineWidth = 1 + 2 * view.group; ctx.beginPath(); ctx.moveTo(g.x1, y - 12); ctx.lineTo(g.x1, y + 46); ctx.stroke(); ctx.lineWidth = 1;
        if (view.group > 0.5 && g.x1 - g.x0 > 40) {
          var bitsW = 0; segs.forEach(function (h) { if (!h.end && h.word === g.word) bitsW += h.bits; });
          ctx.fillStyle = C.accent; ctx.font = "11px " + C.mono; ctx.textAlign = "center"; ctx.fillText(bitsW.toFixed(1) + " bits", (g.x0 + g.x1) / 2, y + 62); ctx.textAlign = "left";
        }
        ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText(D.words[g.word], g.x0 + 2, y - 16);
      });
      var tb = totalBits(kind), per = unit === "word" ? D.words.length : unit === "byte" ? D.bytes : D.T;
      ctx.fillStyle = C.text; ctx.font = "12px " + C.mono;
      var l1 = "cut per " + (unit === "word" ? (D.key === "names" ? "name" : "word") : unit) + ": " + per.toLocaleString() + " pieces × " + (tb / per).toFixed(2) + " bits",
        l2 = "= " + Math.round(tb).toLocaleString() + " bits → perplexity 2^" + (tb / per).toFixed(2) + " = " + big(Math.pow(2, tb / per));
      if (ctx.measureText(l1 + " " + l2).width > W - 20) { ctx.font = "11px " + C.mono; ctx.fillText(l1, 10, H0 - 28); ctx.fillText(l2, 10, H0 - 10); }
      else ctx.fillText(l1 + " " + l2, 10, H0 - 12);
      ro.textContent = (D.key === "names" ? "English names" : "Kannada words") + " · " + ({ uniform: "uniform model", freq: "letter-frequency model", bigram: "bigram model" })[kind] + " · segment length = surprise of each symbol in bits" + (unit === "byte" ? " · orange ticks: byte boundaries inside each symbol" : "");
    }
    load();
    return { redraw: draw };
  });

  /* ================================================================== 4. perplexity on held-out text */
  var KS = [0, 0.01, 0.1, 1, 10];
  Fig.register("pp-heldout", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), D = null, cv = null, tables = {}, NMAX = 7, sel = 2, busy = false, reveal = 7, stepping = false;
    var ctl = Fig.bind(root, function (n) {
      if (!stepping) reveal = 7;  // touching a control shows every curve
      if (n === "corpus") load(); else if (n === "k") { label(); draw(); }
      else if (n === "n") { sel = ctl.get("n"); draw(); }
    });
    function k() { return KS[ctl.get("k")]; }
    function f2(x) { return isFinite(x) ? x.toFixed(2) : "∞"; }
    function label() { var o = root.querySelector('input[data-param="k"]').parentElement.querySelector("output"); o.textContent = String(k()); }
    function load() {
      corpus(ctl.get("corpus")).then(function (c) {
        D = c;
        if (tables[c.key]) { draw(); return; }
        busy = true; var res = []; tables[c.key] = res; var n = 1;
        (function next() {
          res.push(build(c, n)); draw(); n++;
          if (n <= NMAX) setTimeout(next, 0); else { busy = false; draw(); }
        })();
      }).catch(function (e) { failed(root, e); });
    }
    function build(c, n) {
      var V = c.V, cnt = new Map(), ctx = new Map(), test = new Map();
      c.seqs.forEach(function (s0, w) {
        var s = []; for (var i = 0; i < n - 1; i++) s.push(0); s = s.concat(s0.slice(1));
        for (i = n - 1; i < s.length; i++) {
          var h = 0; for (var j = i - n + 1; j < i; j++) h = h * V + s[j];
          var key = h * V + s[i];
          if (w % 10 === 0) test.set(key, (test.get(key) || 0) + 1);
          else { cnt.set(key, (cnt.get(key) || 0) + 1); ctx.set(h, (ctx.get(h) || 0) + 1); }
        }
      });
      return { n: n, cnt: cnt, ctx: ctx, test: test };
    }
    function ppl(tb, which, kk) {
      var V = D.V, src = which === "train" ? tb.cnt : tb.test, L = 0, m = 0, inf = false;
      src.forEach(function (num, key) {
        var h = Math.floor(key / V), c = tb.cnt.get(key) || 0, cx = tb.ctx.get(h) || 0, p = (c + kk) / (cx + kk * V);
        if (cx + kk * V === 0) p = 0;
        if (p <= 0) inf = true; else L -= num * Math.log(p);
        m += num;
      });
      return inf ? Infinity : Math.exp(L / m);
    }
    Fig.stepper(root, [
      "A fair test needs text the model has <b>never seen</b>. So split the names: build the model from 9 of every 10 names, and hide every tenth name, the <b>held-out</b> set (3,204 names), until the end.",
      "One letter of context (n = 2). On the names it was built from, perplexity 11.63; on the hidden names, 11.66. Almost no difference: the model learned something that carries over.",
      "Give it more context. On the names it was built from, perplexity falls and falls, to 5.7 with five letters of context. On the hidden names it falls only until three letters of context (8.10), then <b>rises</b> again, to 11.5. The model has started memorizing its own names instead of learning patterns.",
      "Remove the smoothing (k = 0) and the held-out perplexity becomes <b>infinite</b> for every n above 1: seven letter pairs, eight occurrences in all, appear in the hidden names but never in the others, and each gets probability 0.",
      "So the perplexity that matters is the one measured on held-out text. Perplexity on text the model was built from mostly measures how much it memorized."
    ], function (i) {
      var kEl = root.querySelector('input[data-param="k"]'), nEl = root.querySelector('input[data-param="n"]');
      if (ctl.values.corpus !== "names") {
        root.querySelectorAll('.seg[data-param="corpus"] button').forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-value") === "names"); });
        ctl.values.corpus = "names"; load();
      }
      reveal = i === 0 ? 0 : i === 1 ? 2 : 7;
      stepping = true;
      kEl.value = i === 3 ? 0 : 2; kEl.dispatchEvent(new Event("input"));
      nEl.value = [2, 2, 7, 2, 4][i]; nEl.dispatchEvent(new Event("input"));
      stepping = false;
      draw();
    }, { hold: 5600 });
    cv = Fig.canvas(canvas, function (w) { return w < 640 ? 300 : 300; }, function () { draw(); });
    function draw() {
      if (!cv || !D) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, res = tables[D.key] || [], kk = k();
      ctx.clearRect(0, 0, W, H0);
      var narrow = W < 640, l = 52, r = W - (narrow ? 20 : 44), t = 20, b = H0 - (narrow ? 44 : 34), top = Math.log(D.key === "names" ? 30 : 70), bot = Math.log(D.key === "names" ? 4 : 2);
      function X(n) { return l + (r - l) * (n - 1) / (NMAX - 1); }
      function Y(p) { return isFinite(p) ? b - (b - t) * (Math.log(p) - bot) / (top - bot) : t - 6; }
      ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(l, t); ctx.lineTo(l, b); ctx.lineTo(r, b); ctx.stroke();
      ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono;
      (D.key === "names" ? [4, 6, 8, 12, 16, 24] : [2, 4, 8, 16, 32, 64]).forEach(function (v) { ctx.fillText(String(v), 14, Y(v) + 4); ctx.strokeStyle = Fig.alpha(C.line, 0.4); ctx.beginPath(); ctx.moveTo(l, Y(v)); ctx.lineTo(r, Y(v)); ctx.stroke(); });
      ctx.fillText("perplexity per symbol (log scale)", l + 4, t - 6);
      for (var n = 1; n <= NMAX; n++) { ctx.fillStyle = n === sel ? C.text : C.muted; ctx.textAlign = "center"; ctx.fillText(narrow ? String(n - 1) : n === 1 ? "no context" : (n - 1) + " letter" + (n > 2 ? "s" : ""), X(n), b + 16); ctx.textAlign = "left"; }
      if (narrow) { ctx.fillStyle = C.muted; ctx.textAlign = "center"; ctx.fillText("letters of context", (l + r) / 2, b + 34); ctx.textAlign = "left"; }
      ctx.fillStyle = Fig.alpha(C.accent2, 0.12); ctx.fillRect(X(sel) - 18, t, 36, b - t);
      var vals = res.map(function (tb) { return { n: tb.n, tr: ppl(tb, "train", kk), te: ppl(tb, "test", kk) }; }).filter(function (v) { return v.n <= Math.max(1, reveal); });
      [["tr", C.accent, "names the model was built from"], ["te", C.danger, "held-out names"]].forEach(function (sr, j) {
        ctx.strokeStyle = sr[1]; ctx.lineWidth = 2.4; ctx.beginPath(); var started = false;
        vals.forEach(function (v) { var y = Y(v[sr[0]]); if (!isFinite(v[sr[0]])) { started = false; return; } if (!started) { ctx.moveTo(X(v.n), y); started = true; } else ctx.lineTo(X(v.n), y); });
        ctx.stroke(); ctx.lineWidth = 1;
        vals.forEach(function (v) {
          var p = v[sr[0]]; ctx.fillStyle = sr[1];
          if (isFinite(p)) { ctx.beginPath(); ctx.arc(X(v.n), Y(p), 4, 0, 7); ctx.fill(); }
          else { ctx.font = "13px " + C.mono; ctx.textAlign = "center"; ctx.fillText("∞", X(v.n), t + 10 + j * 14); ctx.textAlign = "left"; }
        });
        ctx.fillStyle = sr[1]; ctx.font = "11px " + C.mono; ctx.fillText(sr[2], l + 12, b - 26 + 15 * j);
      });
      var cur = vals.filter(function (v) { return v.n === sel; })[0];
      if (cur) {
        var best = vals.reduce(function (a, v) { return v.te < a.te ? v : a; }, vals[0]);
        ro.textContent = (sel === 1 ? "no context" : (sel - 1) + " symbol" + (sel > 2 ? "s" : "") + " of context") + ", smoothing k = " + kk + " · perplexity on the names it was built from " + f2(cur.tr) + ", on held-out names " + f2(cur.te) +
          (busy ? " · counting…" : isFinite(best.te) ? " · lowest held-out perplexity " + (best.n === 1 ? "with no context" : "with " + (best.n - 1) + " symbol" + (best.n === 2 ? "" : "s") + " of context") : " · held-out perplexity is infinite: some held-out pairs were never seen");
      } else ro.textContent = busy ? "counting n-grams in your browser…" : (D.key === "names" ? "names" : "words") + ": " + (D.words.length - Math.ceil(D.words.length / 10)).toLocaleString() + " to build the model from, " + Math.ceil(D.words.length / 10).toLocaleString() + " held out";
    }
    label(); load();
    return { redraw: draw };
  });
})();
