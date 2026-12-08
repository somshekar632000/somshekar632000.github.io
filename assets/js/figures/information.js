/* Figures for "Basics: Information".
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
      var next = new Float64Array(V); for (var a = 0; a < V; a++) for (var b = 0; b < V; b++) next[b] += N[a * V + b] / T;
      function row(a) { var p = new Float64Array(V); for (var b = 0; b < V; b++) p[b] = R[a] ? N[a * V + b] / R[a] : 0; return p; }
      return { key: key, chars: chars, V: V, stoi: stoi, N: N, R: R, T: T, next: next, row: row };
    });
    return cache[key];
  }
  function failed(root, e) { var s = root.querySelector(".fig-stage"); if (s) s.innerHTML = '<p style="padding:16px;color:var(--danger)">Could not load data: ' + Fig.esc(e.message) + "</p>"; }
  function show(c) { return c === "." ? "end" : c; }
  function hue(k, n) { return "hsl(" + Math.round((200 + k * 360 / n) % 360) + ",62%,56%)"; }
  function H(p) { var h = 0; for (var i = 0; i < p.length; i++) if (p[i] > 0) h -= p[i] * Math.log2(p[i]); return h; }
  function CE(p, q) { var h = 0; for (var i = 0; i < p.length; i++) if (p[i] > 0) h -= p[i] * Math.log2(q[i]); return h; }
  // Huffman code lengths: an optimal set of yes/no questions for a distribution
  function huffman(p) {
    var nodes = [], L = {};
    for (var i = 0; i < p.length; i++) if (p[i] > 0) { nodes.push({ p: p[i], ids: [i] }); L[i] = 0; }
    if (nodes.length === 1) { L[nodes[0].ids[0]] = 1; return L; }
    while (nodes.length > 1) {
      nodes.sort(function (a, b) { return a.p - b.p; });
      var a = nodes.shift(), b = nodes.shift();
      a.ids.concat(b.ids).forEach(function (k) { L[k]++; });
      nodes.push({ p: a.p + b.p, ids: a.ids.concat(b.ids) });
    }
    return L;
  }
  // codewords for display, in canonical order (shorter codes first)
  function codewords(L) {
    var ks = Object.keys(L).map(Number).sort(function (a, b) { return L[a] - L[b] || a - b; }), code = 0, prev = 0, out = {};
    ks.forEach(function (k, i) {
      if (i) code = (code + 1) << (L[k] - prev); else code = 0;
      prev = L[k]; var s = code.toString(2); while (s.length < L[k]) s = "0" + s; out[k] = s;
    });
    return out;
  }

  /* ================================================================== 1. twenty questions */
  var LETTERS = ["a", "b", "c", "d", "e", "f", "g", "h"];
  Fig.register("in-questions", function (root) {
    var canvas = root.querySelector("canvas"), table = root.querySelector(".in-code"), ro = root.querySelector(".readout"), sel = root.querySelector("select");
    var D = null, cv = null, tw = null, st = 0, secret = 5;          // secret = "f"
    var view = { split: 0, table: 0 };                                // split: 0..3 questions asked
    var ctl = Fig.bind(root, function (n) { if (n === "corpus") load(); });
    function load() {
      corpus(ctl.get("corpus")).then(function (c) {
        D = c;
        sel.innerHTML = c.chars.map(function (ch, i) { return c.R[i] ? '<option value="' + i + '">' + Fig.esc(ch === "." ? "start" : ch) + '</option>' : ""; }).join("");
        sel.value = String(c.key === "kannada" ? c.stoi["\u0C95"] : c.stoi.q); renderTable();
      }).catch(function (e) { failed(root, e); });
    }
    sel.addEventListener("change", renderTable);
    function animateTo(t) {
      var from = { split: view.split, table: view.table };
      if (tw) tw.cancel();
      tw = Fig.tween(1100, function (x) { var e = Fig.ease(x); view.split = Fig.lerp(from.split, t.split, e); view.table = Fig.lerp(from.table, t.table, e); draw(); table.style.opacity = view.table; table.style.display = view.table > 0.02 ? "" : "none"; });
    }
    Fig.stepper(root, [
      "Play 20 Questions. I am thinking of one of eight letters, <b>a</b> to <b>h</b>, all equally likely. You may only ask yes/no questions. What is your strategy?",
      "Ask a question that splits the possibilities in half: \"is it one of a, b, c, d?\" Whatever I answer, four letters are gone. One answer, half the uncertainty gone: that is <b>one bit</b>.",
      "Split again: \"is it e or f?\" Yes. Two letters left.",
      "\"Is it e?\" No: it is <b>f</b>. Three questions for eight equally likely letters, because \\(2^3 = 8\\). Each letter had probability 1/8, and \\(\\log_2 8 = 3\\). That count is the letter's <b>surprise</b>.",
      "Now a harder game: guess the letter that follows <b>q</b> in a name. Asking for halves of the alphabet would be silly. u has a 75.7% chance, so ask \"is it u?\" first. Three times out of four, you are done in one question.",
      "This table is the best possible list of questions for the letter after q (a Huffman code). On average it takes <b>1.60</b> questions. The <b>entropy</b> of the distribution is <b>1.38 bits</b>, and no strategy can average fewer questions than that."
    ], function (i) {
      st = i;
      if (D && i >= 4) {
        if (D.key !== "names") { var nb = root.querySelector('.seg[data-param="corpus"] button[data-value="names"]'); if (nb) nb.click(); }
        else { sel.value = String(D.stoi.q); renderTable(); }
      }
      animateTo([{ split: 0, table: 0 }, { split: 1, table: 0 }, { split: 2, table: 0 }, { split: 3, table: 0 }, { split: 3, table: 1 }, { split: 3, table: 1 }][i]);
    }, { hold: 4800 });
    cv = Fig.canvas(canvas, 170, function () { draw(); });
    function draw() {
      if (!cv) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h;
      ctx.clearRect(0, 0, W, H0);
      var cw = Math.min(64, (W - 40) / 8 - 8), gap = 8, x0 = (W - (8 * cw + 7 * gap)) / 2, y = 40;
      // which letters survive after k questions: a-d | e-h, then e-f | g-h, then e | f
      var alive = [[0, 8], [4, 8], [4, 6], [5, 6]], k = Math.floor(view.split), f = view.split - k;
      var Qs = ["", "is it one of a, b, c, d?  no", "is it e or f?  yes", "is it e?  no"];
      for (var i = 0; i < 8; i++) {
        var r0 = alive[k], r1 = alive[Math.min(3, k + 1)];
        var in0 = i >= r0[0] && i < r0[1], in1 = i >= r1[0] && i < r1[1], a = in0 ? (in1 ? 1 : 1 - f) : 0;
        var x = x0 + i * (cw + gap);
        ctx.globalAlpha = 0.18 + 0.82 * a;
        ctx.fillStyle = i === secret && view.split > 2.9 ? C.accent : C.bg3; Fig.roundRect(ctx, x, y, cw, cw * 1.25, 8); ctx.fill();
        ctx.strokeStyle = i === secret && view.split > 2.9 ? C.accent : C.line2; ctx.stroke();
        ctx.fillStyle = i === secret && view.split > 2.9 ? C.page : C.text; ctx.font = "600 24px " + C.head; ctx.textAlign = "center";
        ctx.fillText(LETTERS[i], x + cw / 2, y + cw * 0.78); ctx.textAlign = "left";
        ctx.fillStyle = C.muted; ctx.font = "10px " + C.mono; ctx.textAlign = "center"; ctx.fillText("1/8", x + cw / 2, y + cw * 1.25 + 14); ctx.textAlign = "left";
      }
      ctx.globalAlpha = 1;
      ctx.font = "13px " + C.mono; ctx.fillStyle = C.accent2;
      var q = Math.round(view.split);
      if (q > 0) ctx.fillText("question " + q + ": " + Qs[q], x0, 22);
      ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono;
      ctx.fillText(q + " question" + (q === 1 ? "" : "s") + " asked · " + (8 >> q) + " letter" + ((8 >> q) === 1 ? "" : "s") + " left", x0, H0 - 8);
      if (st < 4) ro.textContent = "eight equally likely letters need log2(8) = 3 yes/no questions";
    }
    function renderTable() {
      if (!D) return;
      var a = +sel.value, p = D.row(a), L = huffman(p), code = codewords(L), ids = Object.keys(L).map(Number).sort(function (x, y) { return p[y] - p[x]; });
      var avg = 0; ids.forEach(function (k) { avg += p[k] * L[k]; });
      var h = '<div class="table-wrap" style="margin:10px 14px 4px;max-height:320px;overflow:auto"><table class="nc-tab"><tr><th>next</th><th>probability</th><th>surprise \u2212log\u2082 p</th><th>questions (Huffman code)</th></tr>';
      var maxS = 0; ids.forEach(function (k) { maxS = Math.max(maxS, -Math.log2(p[k])); });
      ids.forEach(function (k) {
        var s = -Math.log2(p[k]);
        h += '<tr><td style="font-size:16px">' + Fig.esc(show(D.chars[k])) + '</td><td class="num">' + p[k].toFixed(4) + '</td>' +
          '<td><span style="display:inline-block;height:10px;width:' + (90 * s / Math.max(maxS, 1)).toFixed(0) + 'px;background:var(--accent-2);border-radius:3px;vertical-align:middle"></span> <span style="font-family:var(--font-mono);font-size:11.5px">' + s.toFixed(2) + '</span></td>' +
          '<td style="font-family:var(--font-mono);font-size:12px;letter-spacing:1px">' + code[k].split("").map(function (bit) { return '<span style="display:inline-block;width:14px;text-align:center;border-radius:3px;margin-right:1px;background:' + (bit === "1" ? 'color-mix(in srgb, var(--accent) 35%, var(--bg-3))' : 'var(--bg-3)') + '">' + bit + '</span>'; }).join("") + ' <span style="color:var(--muted)">(' + L[k] + ')</span></td></tr>';
      });
      table.innerHTML = h + '</table></div>';
      var ent = H(p);
      if (st >= 4 || view.table > 0.5) ro.textContent = "after " + (D.chars[a] === "." ? "start" : D.chars[a]) + ": " + ids.length + " possible next symbols · entropy " + ent.toFixed(3) + " bits · best question list averages " + avg.toFixed(3) + " questions (always between H and H + 1)";
    }
    table.style.display = "none"; table.style.transition = "opacity .2s";
    load();
    return { redraw: draw };
  });

  /* ================================================================== 2. entropy as area */
  Fig.register("in-area", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), D = null, cv = null, tw = null;
    var cur = null, label = "", base = {}, temp = 1;
    var ctl = Fig.bind(root, function (n) {
      if (n === "temp") { temp = Math.pow(10, ctl.get("temp")); tempLabel(); morphTo(withTemp(base.afterq, temp), "after q, temperature " + temp.toFixed(2)); }
      else if (n.indexOf("action:") === 0) { var k = n.slice(7); temp = 1; morphTo(base[k], NAMES[k]); }
    });
    function tempLabel() { var el = root.querySelector('input[data-param="temp"]'); if (el) el.parentElement.querySelector("output").textContent = "T = " + temp.toFixed(2); }
    var NAMES = { certain: "a certain outcome", coin: "a fair coin", afterq: "the letter after q", freq: "letter frequencies (any position)", uniform: "all 27 symbols equally likely" };
    function withTemp(p, T) { var out = new Float64Array(p.length), s = 0; for (var i = 0; i < p.length; i++) { out[i] = p[i] > 0 ? Math.pow(p[i], 1 / T) : 0; s += out[i]; } for (i = 0; i < p.length; i++) out[i] /= s; return out; }
    corpus("names").then(function (c) {
      D = c; var V = c.V, u = c.stoi.u;
      base.certain = new Float64Array(V); base.certain[u] = 1;
      base.coin = new Float64Array(V); base.coin[u] = 0.5; base.coin[0] = 0.5;
      base.afterq = c.row(c.stoi.q);
      base.freq = Float64Array.from(c.next);
      base.uniform = new Float64Array(V).fill(1 / V);
      cur = Float64Array.from(base.certain); label = NAMES.certain; tempLabel(); draw();
    }).catch(function (e) { failed(root, e); });
    function morphTo(target, name) {
      if (!cur) return;
      var from = Float64Array.from(cur); label = name;
      if (tw) tw.cancel();
      tw = Fig.tween(1300, function (t) { var e = Fig.ease(t); for (var i = 0; i < cur.length; i++) cur[i] = Fig.lerp(from[i], target[i], e); draw(); });
    }
    Fig.stepper(root, [
      "Draw every outcome as a rectangle: its <b>width</b> is its probability, its <b>height</b> is its surprise, \\(-\\log_2 p\\). The widths always add up to 1. A certain outcome is a rectangle of width 1 and height 0: no surprise, <b>entropy 0</b>.",
      "A fair coin: two rectangles, each half as wide, each one bit tall. The total area, \\(\\tfrac12 \\cdot 1 + \\tfrac12 \\cdot 1\\), is <b>1 bit</b>. <b>Entropy is the total area</b>: the average surprise.",
      "The letter after q. u is a wide, short rectangle (common, unsurprising); the rare letters are tall and thin (very surprising, but rare). The area is <b>1.38 bits</b>.",
      "The letter at any position in a name, with no context at all. Many letters, none dominant: the area grows to <b>4.07 bits</b>.",
      "All 27 symbols equally likely. Every rectangle has the same height, \\(\\log_2 27 = 4.75\\) bits, so the area is 4.75 bits. <b>No distribution over 27 outcomes has more entropy than the uniform one.</b>",
      "One more experiment for below: raise every probability to the power \\(1/T\\) and rescale so they add up to 1 again. Small \\(T\\) piles probability onto u and the area shrinks towards 0; large \\(T\\) flattens everything and the area grows. Chatbots have a setting called <b>temperature</b> that does exactly this, so it is really an entropy knob."
    ], function (i) {
      if (!D) return; temp = 1;
      var k = ["certain", "coin", "afterq", "freq", "uniform", "afterq"][i];
      if (i === 5) { temp = 2.5; morphTo(withTemp(base.afterq, 2.5), "after q, temperature 2.50"); var el = root.querySelector('input[data-param="temp"]'); el.value = Math.log10(2.5); tempLabel(); }
      else morphTo(base[k], NAMES[k]);
    }, { hold: 5200 });
    cv = Fig.canvas(canvas, 300, function () { draw(); });
    function draw() {
      if (!cv || !cur) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, l = 46, r = W - 14, t = 18, b = H0 - 28, cap = 8;
      ctx.clearRect(0, 0, W, H0);
      function Y(s) { return b - (b - t) * Math.min(s, cap) / cap; }
      ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(l, t); ctx.lineTo(l, b); ctx.lineTo(r, b); ctx.stroke();
      ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono;
      for (var s = 0; s <= cap; s += 2) ctx.fillText(s + " bits", 2, Y(s) + 4);
      ctx.fillText("probability (width) →", r - 150, H0 - 8); ctx.fillText("surprise", l + 4, t + 2);
      var x = l, area = 0, n = 0;
      for (var i = 0; i < cur.length; i++) {
        var p = cur[i]; if (p < 1e-6) continue;
        var w = (r - l) * p, sp = -Math.log2(p), y = Y(sp);
        area += p * sp; n++;
        ctx.fillStyle = Fig.alpha(hue(i, cur.length), 0.85); ctx.fillRect(x, y, Math.max(w - 0.6, 0.4), b - y);
        if (sp > cap) { ctx.fillStyle = C.text; ctx.fillRect(x, t - 4, Math.max(w - 0.6, 0.4), 2); }
        if (w > 18) { ctx.fillStyle = C.text; ctx.font = "13px " + C.body; ctx.textAlign = "center"; ctx.fillText(show(D.chars[i]), x + w / 2, Math.min(b - 6, y + 16)); ctx.textAlign = "left"; }
        x += w;
      }
      ctx.fillStyle = C.text; ctx.font = "600 18px " + C.head; ctx.fillText("entropy = area = " + area.toFixed(2) + " bits", Math.max(l + 10, r - 280), t + 14);
      ro.textContent = label + " · " + n + " outcome" + (n === 1 ? "" : "s") + " with non-zero probability · entropy " + area.toFixed(3) + " bits (maximum for 27 outcomes: " + Math.log2(27).toFixed(3) + ") · rectangles taller than 8 bits are cut off at the top";
    }
    return { redraw: draw };
  });

  /* ================================================================== 3. paying with the wrong code: cross-entropy */
  Fig.register("in-cross", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), D = null, cv = null, loop, R = Fig.rng(17);
    var p = null, models = {}, mk = "truth", hist = [], running = false, acc = 0, flash = [], keep = 0;
    var ctl = Fig.bind(root, function (n) {
      if (n === "model") { setModel(ctl.get("model")); }
      else if (n === "action:play") { running = !running; if (running) loop.start(); btn(); }
      else if (n === "action:reset") { hist = []; draw(); }
    });
    function btn() { var b = root.querySelector('[data-action="play"]'); if (b) b.textContent = running ? "pause" : "draw letters"; }
    corpus("names").then(function (c) {
      D = c; var V = c.V; p = c.row(c.stoi.q);
      models.truth = p;
      models.freq = Float64Array.from(c.next);
      models.uniform = new Float64Array(V).fill(1 / V);
      var oc = new Float64Array(V); for (var i = 0; i < V; i++) oc[i] = 0.01 / (V - 1); oc[c.stoi.u] = 0.99; models.confident = oc;
      var aa = c.row(c.stoi.a), sm = new Float64Array(V), s = 0; for (i = 0; i < V; i++) { sm[i] = aa[i] + 1e-4; s += sm[i]; } for (i = 0; i < V; i++) sm[i] /= s; models.aftera = sm;
      draw();
    }).catch(function (e) { failed(root, e); });
    var MLABEL = { truth: "the true distribution after q", freq: "letter frequencies (ignores the q)", uniform: "every symbol equally likely", confident: "99% sure it is u", aftera: "the distribution after a (wrong context)" };
    function setModel(k) {
      mk = k; hist = []; var seg = root.querySelectorAll('.seg[data-param="model"] button');
      seg.forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-value") === k); });
      draw();
    }
    function sample() { var u = R(), c = 0; for (var i = 0; i < p.length; i++) { c += p[i]; if (u < c) return i; } return p.length - 1; }
    function drawOne() { var x = sample(), cost = -Math.log2(models[mk][x]); hist.push(cost); flash.push({ x: x, cost: cost, t: 1 }); if (flash.length > 12) flash.shift(); }
    Fig.stepper(root, [
      "Letters after q, drawn one at a time from the real distribution. Each letter must be sent as yes/no answers, using a code built from some <b>model</b> of what to expect. A letter the model gives probability \\(q\\) costs \\(-\\log_2 q\\) bits.",
      "If the model is the truth itself, the average cost settles at the entropy, <b>1.38 bits</b> per letter. You cannot do better.",
      "Now use a model built from <b>letter frequencies in general</b>, which ignores that the previous letter was q. Overall, u is a rare letter (1.4%), so every u now costs <b>6.19 bits</b>. The average climbs to <b>5.52 bits</b>.",
      "That average is the <b>cross-entropy</b> \\(H(p, q)\\): the cost of data from \\(p\\) under a code built for \\(q\\). The gap above the entropy, 4.15 bits per letter, is the <b>KL divergence</b>: the price of ignoring the context.",
      "A model that is <b>99% sure</b> it will see u is nearly right most of the time, but each of the other letters now costs 11.3 bits. It is right three times out of four, and still averages <b>2.76 bits</b>, twice the entropy. Confident mistakes are expensive. Being exactly as confident as the data (75.7% on u) is what scores best.",
      "Building a language model means searching for probabilities that make this running average as small as possible. The average, usually computed with natural logarithms instead of base 2, is called the model's <b>loss</b>, and it can never go below the entropy."
    ], function (i) {
      setModel(["truth", "truth", "freq", "freq", "confident", "truth"][i]);
      if (i >= 1) { for (var k = 0; k < (i === 1 || i === 5 ? 400 : 400); k++) drawOne(); flash = []; draw(); }
      running = false; btn();
    }, { hold: 5200 });
    cv = Fig.canvas(canvas, function (w) { return w < 640 ? 470 : 300; }, function () { draw(); });
    function draw() {
      if (!cv || !p) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, narrow = W < 640, V = p.length, q = models[mk];
      ctx.clearRect(0, 0, W, H0);
      // left: truth vs model bars, for the outcomes that actually occur after q plus u
      var ids = []; for (var i = 0; i < V; i++) if (p[i] > 0) ids.push(i);
      ids.sort(function (a, b) { return p[b] - p[a]; });
      var pw = narrow ? W - 30 : W * 0.46, bh = narrow ? 150 : H0 - 74, x0 = 40, y0 = 20, bw = (pw - x0) / ids.length;
      ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText("truth p (blue) vs model q (orange)", x0, 12);
      ids.forEach(function (k, j) {
        var x = x0 + j * bw, hp = bh * Math.sqrt(p[k]), hq = bh * Math.sqrt(Math.min(1, q[k]));
        ctx.fillStyle = Fig.alpha(C.accent3, 0.85); ctx.fillRect(x + bw * 0.1, y0 + bh - hp, bw * 0.38, hp);
        ctx.fillStyle = Fig.alpha(C.accent2, 0.9); ctx.fillRect(x + bw * 0.52, y0 + bh - hq, bw * 0.38, hq);
        ctx.fillStyle = C.text; ctx.font = "12px " + C.body; ctx.textAlign = "center"; ctx.fillText(show(D.chars[k]), x + bw / 2, y0 + bh + 14);
        ctx.fillStyle = C.muted; ctx.font = "10px " + C.mono; ctx.fillText((-Math.log2(q[k])).toFixed(1), x + bw / 2, y0 + bh + 26); ctx.textAlign = "left";
      });
      ctx.fillStyle = C.muted; ctx.font = "10px " + C.mono; ctx.fillText("bits each costs under q (the number under each letter)", 2, y0 + bh + 42);
      // right: running average cost
      var ox = narrow ? 40 : x0 + pw + 40, oy = narrow ? y0 + bh + 62 : y0, ow = (narrow ? W - 50 : W - ox - 14), oh = narrow ? H0 - oy - 26 : bh, hp0 = H(p), ce = CE(p, q);
      var top = Math.max(7, ce + 1), n = hist.length;
      function Y(v) { return oy + oh - oh * Math.min(v, top) / top; }
      ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox, oy + oh); ctx.lineTo(ox + ow, oy + oh); ctx.stroke();
      ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText("average bits per letter so far", ox + 4, oy - 6);
      for (var v = 0; v <= top; v += 2) ctx.fillText(String(v), ox - 18, Y(v) + 4);
      ctx.fillStyle = Fig.alpha(C.danger, 0.12); ctx.fillRect(ox, Y(ce), ow, Y(hp0) - Y(ce));
      [[hp0, C.accent3, "entropy H(p) = " + hp0.toFixed(2)], [ce, C.accent2, "cross-entropy H(p,q) = " + (isFinite(ce) ? ce.toFixed(2) : "∞")]].forEach(function (g, gi) {
        ctx.strokeStyle = g[1]; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(ox, Y(g[0])); ctx.lineTo(ox + ow, Y(g[0])); ctx.stroke(); ctx.setLineDash([]);
        var dy = (gi === 1 && Math.abs(Y(ce) - Y(hp0)) < 18) ? 15 : -5;        // when the model matches the truth the two lines coincide: put the second label below its line
        ctx.fillStyle = g[1]; ctx.fillText(g[2], ox + ow - 200, Y(g[0]) + dy);
      });
      if (ce - hp0 > 0.3) { ctx.fillStyle = C.danger; ctx.fillText("KL = " + (ce - hp0).toFixed(2) + " bits wasted", ox + 8, (Y(ce) + Y(hp0)) / 2 + 4); }
      if (n) {
        var span = Math.max(100, n), cum = 0; ctx.strokeStyle = C.text; ctx.lineWidth = 2; ctx.beginPath();
        for (i = 0; i < n; i++) { cum += hist[i]; var xx = ox + ow * (i + 1) / span, yy = Y(cum / (i + 1)); if (i) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy); }
        ctx.stroke(); ctx.lineWidth = 1;
      }
      flash.forEach(function (f, k) {
        ctx.globalAlpha = Math.max(0, f.t); ctx.fillStyle = f.cost > 4 ? C.danger : C.accent;
        ctx.font = "13px " + C.mono; ctx.fillText(show(D.chars[f.x]) + " +" + f.cost.toFixed(1), ox + 8 + (k % 6) * 62, oy + oh - 10 - Math.floor(k / 6) * 16);
        ctx.globalAlpha = 1;
      });
      var avg = n ? hist.reduce(function (a, b) { return a + b; }, 0) / n : 0;
      ro.textContent = "model: " + MLABEL[mk] + " · " + n + " letters drawn" + (n ? ", average cost " + avg.toFixed(3) + " bits" : "") + " · cross-entropy " + (isFinite(ce) ? ce.toFixed(3) : "∞") + " = entropy " + hp0.toFixed(3) + " + KL " + (isFinite(ce) ? (ce - hp0).toFixed(3) : "∞");
    }
    loop = Fig.loop(root, function (dt) {
      flash.forEach(function (f) { f.t -= dt * 0.8; }); flash = flash.filter(function (f) { return f.t > 0; });
      if (running) { acc += dt * 40; while (acc >= 1) { drawOne(); acc -= 1; } }
      draw();
      if (!running && !flash.length) return false;
    });
    btn();
    return { redraw: draw };
  });

  /* ================================================================== 4. forward vs reverse KL */
  Fig.register("in-kl", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, loop;
    var X = [], DX = 0.05; for (var x = -10; x <= 10.0001; x += DX) X.push(x);
    var d = 3, P = null, mu = 1.5, ls = 0, dir = "fwd", running = false, iters = 0, trail = [];
    var ctl = Fig.bind(root, function (n) {
      if (n === "sep") { d = ctl.get("sep"); makeP(); draw(); }
      else if (n === "dir") { dir = ctl.get("dir"); iters = 0; trail = []; running = true; loop.start(); }
      else if (n === "action:restart") { mu = 1.5; ls = 0; iters = 0; trail = []; running = true; loop.start(); }
      else if (n === "action:wide") { mu = 0.2; ls = Math.log(3); iters = 0; trail = []; running = true; loop.start(); }
    });
    function gauss(m, s, x) { return Math.exp(-0.5 * Math.pow((x - m) / s, 2)) / (s * Math.sqrt(2 * Math.PI)); }
    function makeP() {
      P = X.map(function (x) { return 0.5 * gauss(-d, 1, x) + 0.5 * gauss(d, 1, x); });
      var s = 0; P.forEach(function (v) { s += v * DX; }); P = P.map(function (v) { return v / s; });
    }
    function Q(m, l) { var s = Math.exp(l), q = X.map(function (x) { return gauss(m, s, x); }), z = 0; q.forEach(function (v) { z += v * DX; }); return q.map(function (v) { return Math.max(v / z, 1e-300); }); }
    function kl(m, l, which) {
      var q = Q(m, l), k = 0;
      for (var i = 0; i < X.length; i++) { var p = Math.max(P[i], 1e-300); k += (which === "fwd" ? p * Math.log(p / q[i]) : q[i] * Math.log(q[i] / p)) * DX; }
      return k;
    }
    function step() {
      var e = 1e-4, lr = 0.05;
      var g1 = (kl(mu + e, ls, dir) - kl(mu - e, ls, dir)) / (2 * e), g2 = (kl(mu, ls + e, dir) - kl(mu, ls - e, dir)) / (2 * e);
      mu -= lr * g1; ls -= lr * g2; iters++;
      if (iters % 6 === 0) trail.push([mu, Math.exp(ls)]);
      return Math.abs(g1) + Math.abs(g2);
    }
    makeP();
    Fig.stepper(root, [
      "Here is a distribution \\(p\\) with two separate bumps, like a question with two quite different good answers. We want to approximate it with a single bell curve \\(q\\), with an adjustable centre and width. Which bell curve is \"closest\"? It depends on which KL divergence you minimize.",
      "Adjust \\(q\\) a little at a time, always nudging its centre and width in whichever direction lowers \\(D_{\\mathrm{KL}}(p \\,\\|\\, q)\\), the <b>forward</b> KL. It averages over \\(p\\), so it is huge wherever \\(p\\) has mass and \\(q\\) has almost none. To avoid that, \\(q\\) must <b>cover both bumps</b>: it settles in the middle, wide enough to reach both, and puts lots of probability on the empty valley between them.",
      "Now do the same for \\(D_{\\mathrm{KL}}(q \\,\\|\\, p)\\), the <b>reverse</b> KL, from the same start. It averages over \\(q\\), so it is huge wherever \\(q\\) has mass and \\(p\\) has almost none. To avoid that, \\(q\\) <b>picks one bump</b> and fits it snugly, ignoring the other completely.",
      "Start the reverse-KL fit wide and centred instead, and it gets stuck there, at a worse value (0.835 against 0.689 for one bump). The reverse KL has more than one valley; where you start decides where you end.",
      "So the direction is a choice about which mistake you prefer. Forward KL would rather be <b>vague</b> than miss anything: it covers both answers and wastes probability on the empty middle. Reverse KL would rather be <b>narrow</b> than wrong: it commits to one answer and acts as if the other did not exist. Language models make both kinds of mistake, as later posts will show."
    ], function (i) {
      d = 3; var el = root.querySelector('input[data-param="sep"]'); el.value = 3; el.parentElement.querySelector("output").textContent = "3.0";
      makeP();
      if (i === 0) { mu = 1.5; ls = 0; dir = "fwd"; running = false; trail = []; iters = 0; draw(); }
      if (i === 1) { mu = 1.5; ls = 0; dir = "fwd"; trail = []; iters = 0; running = true; loop.start(); }
      if (i === 2) { mu = 1.5; ls = 0; dir = "rev"; trail = []; iters = 0; running = true; loop.start(); }
      if (i === 3) { mu = 0.2; ls = Math.log(3); dir = "rev"; trail = []; iters = 0; running = true; loop.start(); }
      if (i === 4) { mu = 1.5; ls = 0; dir = "rev"; trail = []; iters = 0; running = true; loop.start(); }
      root.querySelectorAll('.seg[data-param="dir"] button').forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-value") === dir); });
    }, { hold: 6500 });
    cv = Fig.canvas(canvas, 280, function () { draw(); });
    function draw() {
      if (!cv) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, l = 20, r = W - 14, t = 30, b = H0 - 26, q = Q(mu, ls);
      ctx.clearRect(0, 0, W, H0);
      var mx = 0; P.forEach(function (v) { mx = Math.max(mx, v); }); q.forEach(function (v) { mx = Math.max(mx, v); }); mx *= 1.08;
      function XX(x) { return l + (r - l) * (x + 10) / 20; }
      function YY(v) { return b - (b - t) * v / mx; }
      ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(l, b); ctx.lineTo(r, b); ctx.stroke();
      // penalty shading: where the chosen direction is expensive
      for (var i = 0; i < X.length; i += 2) {
        var p = P[i], qq = q[i], cost = dir === "fwd" ? p * Math.log(Math.max(p, 1e-300) / qq) : qq * Math.log(qq / Math.max(p, 1e-300));
        if (cost > 0.002) { ctx.fillStyle = Fig.alpha(C.danger, Math.min(0.35, cost * 2)); ctx.fillRect(XX(X[i]), t, (r - l) / X.length * 2 + 0.5, b - t); }
      }
      ctx.fillStyle = Fig.alpha(C.accent3, 0.35); ctx.beginPath(); ctx.moveTo(XX(-10), b);
      X.forEach(function (x, k) { ctx.lineTo(XX(x), YY(P[k])); }); ctx.lineTo(XX(10), b); ctx.fill();
      ctx.strokeStyle = C.accent3; ctx.lineWidth = 2; ctx.beginPath(); X.forEach(function (x, k) { if (k) ctx.lineTo(XX(x), YY(P[k])); else ctx.moveTo(XX(x), YY(P[k])); }); ctx.stroke();
      ctx.strokeStyle = C.accent2; ctx.lineWidth = 3; ctx.beginPath(); X.forEach(function (x, k) { if (k) ctx.lineTo(XX(x), YY(q[k])); else ctx.moveTo(XX(x), YY(q[k])); }); ctx.stroke(); ctx.lineWidth = 1;
      trail.forEach(function (tr, k) { ctx.fillStyle = Fig.alpha(C.accent2, 0.15 + 0.6 * k / Math.max(1, trail.length)); ctx.beginPath(); ctx.arc(XX(tr[0]), b + 8, 2, 0, 7); ctx.fill(); });
      ctx.font = "12px " + C.mono; ctx.fillStyle = C.accent3; ctx.fillText("p: two bumps", l + 4, 14);
      ctx.fillStyle = C.accent2; ctx.fillText("q: one bell curve (centre " + mu.toFixed(2) + ", width " + Math.exp(ls).toFixed(2) + ")", l + 120, 14);
      ctx.fillStyle = C.danger; ctx.fillText("red: where " + (dir === "fwd" ? "D(p||q)" : "D(q||p)") + " is paying", r - 210, 14);
      var kf = kl(mu, ls, "fwd"), kr = kl(mu, ls, "rev");
      ro.textContent = "minimizing " + (dir === "fwd" ? "forward D(p‖q)" : "reverse D(q‖p)") + " · step " + iters + " · D(p‖q) = " + kf.toFixed(3) + " nats, D(q‖p) = " + kr.toFixed(3) + " nats · they differ: KL is not symmetric";
    }
    loop = Fig.loop(root, function () {
      if (!running) return false;
      var g = 0; for (var k = 0; k < 8; k++) g = step();
      draw();
      if (g < 1e-4 || iters > 4000) { running = false; return false; }
    });
    draw();
    return { redraw: draw };
  });
})();
