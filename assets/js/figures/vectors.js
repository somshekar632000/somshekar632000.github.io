/* Figures for "Basics: Vectors, Dot Products and Norms".
 * Real data: 32,033 English names (Karpathy's makemore, MIT licence) and 28,425 Kannada words from FLORES-200 (CC BY-SA 4.0).
 * Figures 1-3 are geometric toys, and say so. Figures 4 and 5 compute on the real data in the browser. */
(function () {
  "use strict";
  var Fig = window.Fig, cache = {};

  /* ---------------------------------------------------------------- helpers */
  function fetchText(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error(url + " " + r.status); return r.text(); }); }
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
  function arrow(ctx, x0, y0, x1, y1, col, lw, dash) {
    var dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy); if (L < 1) return;
    var ux = dx / L, uy = dy / L, hs = Math.min(11, L * 0.45);
    ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = lw || 2.4; if (dash) ctx.setLineDash(dash);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - ux * hs * 0.6, y1 - uy * hs * 0.6); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - ux * hs - uy * hs * 0.5, y1 - uy * hs + ux * hs * 0.5); ctx.lineTo(x1 - ux * hs + uy * hs * 0.5, y1 - uy * hs - ux * hs * 0.5); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function dot2(a, b) { return a[0] * b[0] + a[1] * b[1]; }
  function len2(a) { return Math.hypot(a[0], a[1]); }
  function f1(x) { var r = Math.round(x * 100) / 100; return (Object.is(r, -0) ? 0 : r).toString(); }
  function sm(z) { var m = Math.max.apply(null, z), e = z.map(function (v) { return Math.exp(v - m); }), s = e.reduce(function (a, b) { return a + b; }, 0); return e.map(function (v) { return v / s; }); }
  function plane(ctx, C, ox, oy, u, xr, yr, labels) {      // axes with a light grid; xr and yr are [min, max]
    ctx.strokeStyle = Fig.alpha(C.line, 0.55); ctx.lineWidth = 1; ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "center";
    for (var gx = Math.ceil(xr[0]); gx <= xr[1]; gx++) { ctx.beginPath(); ctx.moveTo(ox + gx * u, oy - yr[0] * u); ctx.lineTo(ox + gx * u, oy - yr[1] * u); ctx.stroke(); if (labels && gx !== 0) ctx.fillText(String(gx), ox + gx * u, oy + 14); }
    ctx.textAlign = "right";
    for (var gy = Math.ceil(yr[0]); gy <= yr[1]; gy++) { ctx.beginPath(); ctx.moveTo(ox + xr[0] * u, oy - gy * u); ctx.lineTo(ox + xr[1] * u, oy - gy * u); ctx.stroke(); if (labels && gy !== 0) ctx.fillText(String(gy), ox - 6, oy - gy * u + 4); }
    ctx.textAlign = "left"; ctx.strokeStyle = C.line2; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(ox + xr[0] * u, oy); ctx.lineTo(ox + xr[1] * u, oy); ctx.moveTo(ox, oy - yr[0] * u); ctx.lineTo(ox, oy - yr[1] * u); ctx.stroke(); ctx.lineWidth = 1;
  }

  /* ================================================================== 1. vectors as arrows, the dot product as shadow */
  Fig.register("vc-arrows", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, drag = null, geo = null;
    var S = { a: [3, 1], b: [1, 2], sb: 0, ssum: 0, k: 1, sk: 0, sdot: 0, sproj: 0, sang: 0 };
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "k") { S.k = ctl.get("k"); S.sk = 1; draw(); }
      else if (n.indexOf("action:") === 0) {
        var rel = { agree: 30, ortho: 90, oppose: 150, reset: null }[n.slice(7)];
        if (n === "action:reset") go({ a: [3, 1], b: [1, 2], sb: 1, ssum: 0, k: 1, sk: 0, sdot: 1, sproj: 1, sang: 1 }, 600);
        else { var ang = Math.atan2(S.a[1], S.a[0]) + rel * Math.PI / 180, L = Math.max(1, len2(S.b)); go({ b: [L * Math.cos(ang), L * Math.sin(ang)], sb: 1, sdot: 1, sproj: 1, sang: 1 }, 700); }
      }
    });
    function sync() { quiet = true; setRange(root, ctl, "k", Math.round(S.k * 10) / 10); quiet = false; }
    function go(t, ms) { tw = moveState(S, t, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); }
    Fig.stepper(root, [
      "A <b>vector</b> is a list of numbers. This one is \\([3, 1]\\). Drawn as an arrow, the first number says how far across to go, the second how far up: the arrow runs from the origin to the point 3 across, 1 up. A list of 2 numbers is a vector in the plane; a list of 4,096 numbers is a vector in a space we cannot draw, and everything below works the same way. (You can drag the arrow tips.)",
      "A second vector, \\(b = [1, 2]\\). Nothing about the numbers says they are arrows. What makes them vectors is that two operations are defined on them, and both are done one position at a time.",
      "<b>Adding</b> vectors adds matching positions: \\([3, 1] + [1, 2] = [4, 3]\\). As arrows: walk along \\(a\\), then along \\(b\\) from where you ended up. The result is the diagonal of the parallelogram the two arrows span.",
      "<b>Scaling</b> multiplies every position by one number. \\(2a = [6, 2]\\) points the same way and is twice as long; \\(-a = [-3, -1]\\) is the same length pointing the opposite way. Drag the slider to see it. A scaled vector keeps its direction and changes its size, which is exactly the split that norms and unit vectors make precise below.",
      "The <b>dot product</b> multiplies matching positions and adds them up: \\(a \\cdot b = 3 \\times 1 + 1 \\times 2 = 5\\). It takes two vectors and returns one number. No angles are involved yet, only multiplying and adding.",
      "It has a picture, though. Drop a perpendicular from the tip of \\(b\\) onto the line of \\(a\\): the point where it lands is \\(b\\)'s <b>shadow</b> on \\(a\\), of length \\(|b| \\cos\\theta = 1.58\\). The dot product is \\(a\\)'s length times that shadow: \\(3.16 \\times 1.58 = 5\\). So \\(a \\cdot b = |a|\\,|b|\\cos\\theta\\), where \\(\\theta\\) is the angle between them (here 45°). The same number, computed two ways.",
      "Turn \\(b\\) until it is <b>perpendicular</b> to \\(a\\): \\(b = [-1, 3]\\). Its shadow on \\(a\\) is a single point, and the dot product is \\(3 \\times (-1) + 1 \\times 3 = 0\\). A dot product of zero means the vectors share nothing: they are <b>orthogonal</b>.",
      "Turn \\(b\\) to point against \\(a\\): \\(b = [-2, 1]\\). The shadow falls behind the origin, and the dot product is \\(-6 + 1 = -5\\). Positive: they point the same way. Zero: unrelated. Negative: opposed. That is why the dot product is the standard measure of <b>agreement</b>."
    ], function (i) {
      var A = [3, 1];
      if (i === 0) go({ a: A, b: [1, 2], sb: 0, ssum: 0, k: 1, sk: 0, sdot: 0, sproj: 0, sang: 0 }, 700);
      else if (i === 1) go({ a: A, b: [1, 2], sb: 1, ssum: 0, k: 1, sk: 0, sdot: 0, sproj: 0, sang: 0 }, 700);
      else if (i === 2) go({ a: A, b: [1, 2], sb: 1, ssum: 1, k: 1, sk: 0, sdot: 0, sproj: 0, sang: 0 }, 800);
      else if (i === 3) go({ a: A, b: [1, 2], sb: 1, ssum: 0, k: 2, sk: 1, sdot: 0, sproj: 0, sang: 0 }, 900);
      else if (i === 4) go({ a: A, b: [1, 2], sb: 1, ssum: 0, k: 1, sk: 0, sdot: 1, sproj: 0, sang: 0 }, 700);
      else if (i === 5) go({ a: A, b: [1, 2], sb: 1, ssum: 0, k: 1, sk: 0, sdot: 1, sproj: 1, sang: 1 }, 800);
      else if (i === 6) go({ a: A, b: [-1, 3], sb: 1, ssum: 0, k: 1, sk: 0, sdot: 1, sproj: 1, sang: 1 }, 1100);
      else go({ a: A, b: [-2, 1], sb: 1, ssum: 0, k: 1, sk: 0, sdot: 1, sproj: 1, sang: 1 }, 1100);
    }, { hold: 7000 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 600 : 430; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, a = S.a, b = S.b;
      ctx.clearRect(0, 0, W, H0);
      var pw = wide ? W * 0.58 : W, ph = wide ? H0 : H0 - 200, u = Math.min(pw / 11.5, ph / 8.2), ox = pw / 2 - 0.5 * u, oy = ph * 0.58;
      geo = { ox: ox, oy: oy, u: u };
      plane(ctx, C, ox, oy, u, [-5, 5], [-3, 4], true);
      function P(v) { return [ox + v[0] * u, oy - v[1] * u]; }
      var pa = P(a), pb = P(b), o = P([0, 0]), ka = [a[0] * S.k, a[1] * S.k];
      if (S.ssum > 0.01) {   // the parallelogram
        ctx.save(); ctx.globalAlpha = S.ssum; var ps = P([a[0] + b[0], a[1] + b[1]]); ctx.setLineDash([4, 4]); ctx.strokeStyle = C.muted; ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.lineTo(ps[0], ps[1]); ctx.lineTo(pb[0], pb[1]); ctx.stroke(); ctx.setLineDash([]);
        arrow(ctx, o[0], o[1], ps[0], ps[1], C.accent, 3.2); ctx.fillStyle = C.accent; ctx.font = "600 13px " + C.mono; ctx.textAlign = "left"; ctx.fillText("a + b = [" + f1(a[0] + b[0]) + ", " + f1(a[1] + b[1]) + "]", ps[0] + 8, ps[1] - 6); ctx.restore();
      }
      if (S.sproj > 0.01 && S.sb > 0.01) {   // the shadow of b on a
        var la = len2(a), t = dot2(a, b) / (la * la), foot = [a[0] * t, a[1] * t], pf = P(foot);
        ctx.save(); ctx.globalAlpha = S.sproj; ctx.setLineDash([4, 4]); ctx.strokeStyle = C.accent4; ctx.beginPath(); ctx.moveTo(pb[0], pb[1]); ctx.lineTo(pf[0], pf[1]); ctx.stroke(); ctx.setLineDash([]);
        ctx.strokeStyle = C.accent4; ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(o[0], o[1]); ctx.lineTo(pf[0], pf[1]); ctx.stroke(); ctx.lineWidth = 1; ctx.lineCap = "butt";
        ctx.fillStyle = C.accent4; ctx.beginPath(); ctx.arc(pf[0], pf[1], 4.5, 0, 7); ctx.fill(); ctx.restore();
      }
      if (S.sk > 0.01) { ctx.save(); ctx.globalAlpha = S.sk; var pk = P(ka); arrow(ctx, o[0], o[1], pk[0], pk[1], C.accent3, 3, [6, 4]); ctx.fillStyle = C.accent3; ctx.font = "600 13px " + C.mono; ctx.textAlign = "left"; ctx.fillText(f1(S.k) + " × a = [" + f1(ka[0]) + ", " + f1(ka[1]) + "]", pk[0] + 8, pk[1] + (ka[1] < 0 ? 14 : -8)); ctx.restore(); }
      if (S.sang > 0.01 && S.sb > 0.01) {   // the angle between a and b
        var aa = Math.atan2(-pa[1] + o[1], pa[0] - o[0]), bb = Math.atan2(-pb[1] + o[1], pb[0] - o[0]), d = bb - aa; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        ctx.save(); ctx.globalAlpha = S.sang; ctx.strokeStyle = C.text2; ctx.beginPath(); ctx.arc(o[0], o[1], 30, -aa, -aa - d, d > 0); ctx.stroke(); ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.mono; var mid = aa + d / 2; ctx.fillText(Math.abs(d * 180 / Math.PI).toFixed(0) + "°", o[0] + 38 * Math.cos(mid), o[1] - 38 * Math.sin(mid) + 4); ctx.restore();
      }
      arrow(ctx, o[0], o[1], pa[0], pa[1], C.accent3, 3.4); ctx.fillStyle = C.accent3; ctx.font = "600 14px " + C.mono; ctx.textAlign = "left"; ctx.fillText("a = [" + f1(a[0]) + ", " + f1(a[1]) + "]", pa[0] + 8, pa[1] - 8);
      ctx.fillStyle = C.accent3; ctx.beginPath(); ctx.arc(pa[0], pa[1], 6, 0, 7); ctx.fill();
      if (S.sb > 0.01) { ctx.save(); ctx.globalAlpha = S.sb; arrow(ctx, o[0], o[1], pb[0], pb[1], C.accent2, 3.4); ctx.fillStyle = C.accent2; ctx.font = "600 14px " + C.mono; ctx.fillText("b = [" + f1(b[0]) + ", " + f1(b[1]) + "]", pb[0] + 8, pb[1] - 8); ctx.beginPath(); ctx.arc(pb[0], pb[1], 6, 0, 7); ctx.fill(); ctx.restore(); }
      // the numbers
      var tx = wide ? pw + 14 : 18, ty = wide ? 40 : ph + 18, dp = dot2(a, b), la2 = len2(a), lb = len2(b), cs = dp / (la2 * lb || 1), lines = [];
      ctx.font = "12px " + C.mono; ctx.textAlign = "left";
      function row(label, val, col, y) { ctx.fillStyle = C.muted; ctx.fillText(label, tx, y); ctx.fillStyle = col || C.text; ctx.font = "600 13.5px " + C.mono; ctx.fillText(val, tx, y + 18); ctx.font = "12px " + C.mono; }
      if (S.sdot > 0.01) {
        ctx.save(); ctx.globalAlpha = S.sdot; row("multiply matching positions, then add", f1(a[0]) + " × " + f1(b[0]) + " + " + f1(a[1]) + " × " + f1(b[1]) + " = " + f1(dp), dp > 0.01 ? C.accent : dp < -0.01 ? C.danger : C.text, ty); ctx.restore();
        ctx.save(); ctx.globalAlpha = S.sdot * S.sproj; row("same number from the picture", "|a| × shadow = " + la2.toFixed(2) + " × " + (dp / la2).toFixed(2) + " = " + f1(dp), C.accent4, ty + 52); ctx.restore();
        ctx.save(); ctx.globalAlpha = S.sdot * S.sang; row("angle, and cos θ = a·b / (|a||b|)", Math.acos(Math.max(-1, Math.min(1, cs))) * 180 / Math.PI < 180 ? (Math.acos(Math.max(-1, Math.min(1, cs))) * 180 / Math.PI).toFixed(0) + "°,  cos θ = " + cs.toFixed(3) : "", C.text, ty + 104); ctx.restore();
        ctx.save(); ctx.globalAlpha = S.sdot * S.sang; ctx.fillStyle = dp > 0.05 ? C.accent : dp < -0.05 ? C.danger : C.text2; ctx.font = "600 13px " + C.head; ctx.fillText(dp > 0.05 ? "they agree" : dp < -0.05 ? "they oppose" : "they are orthogonal: no overlap", tx, ty + 156); ctx.restore();
      } else { ctx.fillStyle = C.muted; ctx.fillText("lengths: |a| = " + la2.toFixed(2) + (S.sb > 0.5 ? ",  |b| = " + lb.toFixed(2) : ""), tx, ty); }
      ro.textContent = "a = [" + f1(a[0]) + ", " + f1(a[1]) + "], b = [" + f1(b[0]) + ", " + f1(b[1]) + "] · a + b = [" + f1(a[0] + b[0]) + ", " + f1(a[1] + b[1]) + "] · " + f1(S.k) + "a = [" + f1(ka[0]) + ", " + f1(ka[1]) + "] · a·b = " + f1(dp) + " · |a| = " + la2.toFixed(3) + ", |b| = " + lb.toFixed(3) + " · cos θ = " + cs.toFixed(3);
    }
    function at(e) { var rc = canvas.getBoundingClientRect(); return [(e.clientX - rc.left - geo.ox) / geo.u, -(e.clientY - rc.top - geo.oy) / geo.u]; }
    canvas.addEventListener("pointerdown", function (e) {
      if (!geo) return; var p = at(e), da = Math.hypot(p[0] - S.a[0], p[1] - S.a[1]), db = Math.hypot(p[0] - S.b[0], p[1] - S.b[1]);
      if (Math.min(da, db) * geo.u < 24) { drag = da <= db || S.sb < 0.5 ? "a" : "b"; if (tw) tw.cancel(); canvas.setPointerCapture(e.pointerId); }
    });
    canvas.addEventListener("pointermove", function (e) { if (!drag) return; var p = at(e), v = [Math.max(-5, Math.min(5, Math.round(p[0] * 10) / 10)), Math.max(-3, Math.min(4, Math.round(p[1] * 10) / 10))]; if (drag === "a") S.a = v; else S.b = v; draw(); });
    canvas.addEventListener("pointerup", function () { drag = null; });
    canvas.style.touchAction = "none"; canvas.style.cursor = "grab";
    draw();
    return { redraw: draw };
  });

  /* ================================================================== 2. a score is a dot product (toy) */
  Fig.register("vc-score", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, drag = false, geo = null;
    var S = { ang: 30, len: 1 };
    var OPT = [0, 90, 180, 270].map(function (d) { return [Math.cos(d * Math.PI / 180), Math.sin(d * Math.PI / 180)]; }), NAMES = ["A", "B", "C", "D"], COL = ["accent3", "accent", "accent2", "accent4"];
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "ang") { S.ang = ctl.get("ang"); draw(); } else if (n === "len") { S.len = ctl.get("len"); draw(); } else if (n === "action:reset") go({ ang: 30, len: 1 }, 600);
    });
    function sync() { quiet = true; setRange(root, ctl, "ang", Math.round(((S.ang % 360) + 360) % 360)); setRange(root, ctl, "len", Math.round(S.len * 20) / 20); quiet = false; }
    function go(t, ms) { tw = moveState(S, t, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); }
    Fig.stepper(root, [
      "A toy model with four options, A to D, each represented by an arrow of length 1 (at 0°, 90°, 180° and 270°). The model's <b>context</b> is also a vector, the red arrow (30°, length 1). To score an option, take the dot product of the context with it. The dots on each option's axis mark that score: the context's shadow on the axis. Scores: A 0.87, B 0.50, C \\(-0.87\\), D \\(-0.50\\).",
      "Those four numbers are the <b>logits</b> of the previous post. Put them through the softmax and you get probabilities: A 47%, B 33%, C 8%, D 12%. <b>The direction of the context chose the favourite</b>: it points mostly at A, a little towards B, away from C and D.",
      "Now keep the direction and make the context vector <b>three times longer</b>. Every dot product triples: 2.6, 1.5, \\(-2.6\\), \\(-1.5\\). The ranking is the same, but the probabilities are far more decided: A 74%, B 25%, C 0.4%, D 1.2%. A longer vector is a more confident one.",
      "Shrink it to length 0.3 and the scores all collapse towards zero: 32%, 28%, 19%, 21%. A very short vector expresses no preference. <b>Length acts as an inverse temperature</b>: scaling the context by \\(\\lambda\\) is dividing the scores by \\(T = 1/\\lambda\\) in the temperature formula of the last post, so what that post did to scores directly, a vector's size does implicitly.",
      "Point the context at 135°, between B and C. Their dot products are equal, \\(1.41\\) each, so they tie at 47%, and A and D drop to 3%. Direction is what the model is saying. Length is how firmly. A real model's context vector has thousands of positions and the options are the vocabulary, but the arithmetic is this: one dot product per option, then softmax. (This figure is a toy, with options placed by hand; it is not a trained model.)"
    ], function (i) {
      if (i === 0) go({ ang: 30, len: 1 }, 700); else if (i === 1) go({ ang: 30, len: 1 }, 400); else if (i === 2) go({ ang: 30, len: 3 }, 1000); else if (i === 3) go({ ang: 30, len: 0.3 }, 1000); else go({ ang: 135, len: 2 }, 1100);
    }, { hold: 7000 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 720 : 400; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i;
      ctx.clearRect(0, 0, W, H0);
      var pw = wide ? W * 0.5 : W, ph = wide ? H0 : H0 - 380, u = Math.min(pw / 8.6, ph / 6.3), ox = pw / 2, oy = ph * 0.52; geo = { ox: ox, oy: oy, u: u };
      plane(ctx, C, ox, oy, u, [-3.5, 3.5], [-2.5, 2.5], false);
      ctx.strokeStyle = Fig.alpha(C.muted, 0.6); ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.arc(ox, oy, u, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      var cvec = [S.len * Math.cos(S.ang * Math.PI / 180), S.len * Math.sin(S.ang * Math.PI / 180)], z = OPT.map(function (o) { return dot2(cvec, o); }), p = sm(z);
      OPT.forEach(function (o, k) {
        var col = C[COL[k]]; ctx.strokeStyle = Fig.alpha(col, 0.35); ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(ox - o[0] * u * 3.3, oy + o[1] * u * 3.3); ctx.lineTo(ox + o[0] * u * 3.3, oy - o[1] * u * 3.3); ctx.stroke(); ctx.setLineDash([]);
        arrow(ctx, ox, oy, ox + o[0] * u, oy - o[1] * u, col, 3.2); ctx.fillStyle = col; ctx.font = "700 15px " + C.head; ctx.textAlign = "center"; ctx.fillText(NAMES[k], ox + o[0] * u * 1.28, oy - o[1] * u * 1.28 + 5);
        var sx = ox + o[0] * z[k] * u, sy = oy - o[1] * z[k] * u;   // the shadow of the context on this axis
        ctx.strokeStyle = Fig.alpha(C.danger, 0.4); ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(ox + cvec[0] * u, oy - cvec[1] * u); ctx.lineTo(sx, sy); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(sx, sy, 5, 0, 7); ctx.fill();
      });
      var hx = ox + cvec[0] * u, hy = oy - cvec[1] * u; arrow(ctx, ox, oy, hx, hy, C.danger, 3.8); ctx.fillStyle = C.danger; ctx.beginPath(); ctx.arc(hx, hy, 7, 0, 7); ctx.fill();
      ctx.textAlign = "left"; ctx.font = "600 12.5px " + C.mono; tag(ctx, C, "context: " + S.len.toFixed(2) + " long, " + (((S.ang % 360) + 360) % 360).toFixed(0) + "°", Math.min(hx + 12, pw - 185), Math.max(hy - 12, 16), C.danger, "left");
      // bars: scores and probabilities
      var bx = wide ? pw + 24 : 24, by = wide ? 36 : ph + 10, bw = wide ? W - bx - 24 : W - 48, rh = 56;
      ctx.fillStyle = C.text; ctx.font = "600 13px " + C.head; ctx.fillText("score = dot product with the option", bx, by - 12); ctx.fillText("probability = softmax of the four scores", bx, by + 4 * rh * 0.88 + 20);
      var zmax = Math.max(3, Math.max.apply(null, z.map(Math.abs))), half = (bw - 70) / 2, cx = bx + 36 + half;
      ctx.strokeStyle = C.line2; ctx.beginPath(); ctx.moveTo(cx, by - 4); ctx.lineTo(cx, by + 4 * rh - 8); ctx.stroke();
      for (i = 0; i < 4; i++) {
        var yy = by + i * rh * 0.88, col = C[COL[i]]; ctx.fillStyle = col; ctx.font = "700 14px " + C.head; ctx.textAlign = "right"; ctx.fillText(NAMES[i], bx + 22, yy + 17); ctx.textAlign = "left";
        var wz = half * z[i] / zmax; ctx.fillStyle = Fig.alpha(col, 0.9); ctx.fillRect(Math.min(cx, cx + wz), yy + 4, Math.abs(wz), 20); ctx.fillStyle = C.text; ctx.font = "12px " + C.mono; ctx.fillText(f1(z[i]), z[i] >= 0 ? cx + wz + 6 : cx + 6, yy + 19);
        var py = by + 4 * rh * 0.88 + 32 + i * 28; ctx.fillStyle = col; ctx.font = "700 14px " + C.head; ctx.textAlign = "right"; ctx.fillText(NAMES[i], bx + 22, py + 14); ctx.textAlign = "left";
        ctx.fillStyle = Fig.alpha(col, 0.9); ctx.fillRect(bx + 36, py + 2, (bw - 120) * p[i], 17); ctx.fillStyle = C.text; ctx.font = "12px " + C.mono; ctx.fillText((p[i] * 100).toFixed(p[i] < 0.01 ? 1 : 0) + "%", bx + 36 + (bw - 120) * p[i] + 6, py + 15);
      }
      ro.textContent = "context vector: length " + S.len.toFixed(2) + ", angle " + (((S.ang % 360) + 360) % 360).toFixed(0) + "° · scores " + z.map(function (v, k) { return NAMES[k] + " " + f1(v); }).join(", ") + " · probabilities " + p.map(function (v, k) { return NAMES[k] + " " + (v * 100).toFixed(1) + "%"; }).join(", ");
    }
    function setFrom(e) { var rc = canvas.getBoundingClientRect(), x = (e.clientX - rc.left - geo.ox) / geo.u, y = -(e.clientY - rc.top - geo.oy) / geo.u; if (tw) tw.cancel(); S.ang = Math.atan2(y, x) * 180 / Math.PI; S.len = Math.min(5, Math.max(0, Math.round(Math.hypot(x, y) * 20) / 20)); sync(); draw(); }
    canvas.addEventListener("pointerdown", function (e) { if (!geo) return; var rc = canvas.getBoundingClientRect(); if (e.clientX - rc.left < (cv.w >= 700 ? cv.w * 0.5 : cv.w) && e.clientY - rc.top < (cv.w >= 700 ? cv.h : cv.h - 380)) { drag = true; canvas.setPointerCapture(e.pointerId); setFrom(e); } });
    canvas.addEventListener("pointermove", function (e) { if (drag) setFrom(e); });
    canvas.addEventListener("pointerup", function () { drag = false; });
    canvas.style.touchAction = "none"; canvas.style.cursor = "crosshair";
    draw();
    return { redraw: draw };
  });

  /* ================================================================== 3. norms: the unit balls, and the nearest point on a line */
  function pnorm(x, y, p) { x = Math.abs(x); y = Math.abs(y); return p === Infinity || p > 60 ? Math.max(x, y) : p === 1 ? x + y : Math.pow(Math.pow(x, p) + Math.pow(y, p), 1 / p); }
  Fig.register("vc-norms", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, drag = false, geo = null;
    var S = { q: 0.5, x: 1.2, y: -0.9, line: 0 };     // q = 1/p, so that p = infinity is q = 0
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "p") { var pv = ctl.get("p"); S.q = pv >= 12 ? 0 : 1 / pv; draw(); }
      else if (n === "action:l1") go({ q: 1 }, 800); else if (n === "action:l2") go({ q: 0.5 }, 800); else if (n === "action:linf") go({ q: 0 }, 800);
    });
    function P() { return S.q < 0.012 ? Infinity : 1 / S.q; }
    function sync() { quiet = true; setRange(root, ctl, "p", Math.min(12, Math.round(P() * 10) / 10)); quiet = false; }
    function go(t, ms) { tw = moveState(S, t, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); }
    Fig.stepper(root, [
      "A <b>norm</b> turns a vector into one number meaning its size. The everyday one is the <b>L2 norm</b>, the straight-line length: \\(\\lVert x \\rVert_2 = \\sqrt{x_1^2 + x_2^2}\\). For the red point \\([1.2, -0.9]\\) that is \\(\\sqrt{1.44 + 0.81} = 1.5\\). The red curve is every point with the same norm as that point, and the shaded region is the <b>unit ball</b>, the points of norm exactly 1: for L2, a circle.",
      "The <b>L1 norm</b> adds the absolute values of the coordinates: \\(\\lVert x \\rVert_1 = |x_1| + |x_2|\\), the distance you would walk along streets laid out as a grid. The same point has L1 norm \\(1.2 + 0.9 = 2.1\\). Its unit ball is a <b>diamond</b>. Since a norm is a different ruler, the shape of \"same size\" changes with it.",
      "The <b>L-infinity norm</b> is just the largest absolute coordinate: \\(\\lVert x \\rVert_\\infty = \\max(|x_1|, |x_2|) = 1.2\\) here. Its unit ball is a <b>square</b>. Taking only the largest coordinate means a vector is judged by its single biggest entry.",
      "These are one family, the <b>p-norms</b>: \\(\\lVert x \\rVert_p = (|x_1|^p + |x_2|^p)^{1/p}\\). \\(p = 1\\) gives the diamond, \\(p = 2\\) the circle, and as \\(p\\) grows the ball swells into the square. Drag the slider through \\(p = 4\\) and \\(p = 8\\) to watch it happen. (The count of non-zero entries is sometimes called the L0 \"norm\", but it breaks the rules for norms, which require scaling a vector by 2 to double its norm.)",
      "Why the shape matters. Take the line \\(x + 2y = 2\\) and ask: which point on it has the <b>smallest norm</b>? Blow the ball up from the origin until it just touches the line. With L2 it touches at \\([0.4, 0.8]\\), where the norm is 0.894.",
      "With L1 the diamond touches the line at its <b>corner</b>, at \\([0, 1]\\). The answer has a zero in it. Corners of the L1 ball lie on the axes, so minimising L1 tends to land on points where some coordinates are exactly zero, which is why an L1 penalty is used to get <b>sparse</b> answers.",
      "With L-infinity the square touches at \\([2/3, 2/3]\\): both coordinates are equal. Minimising the largest entry spreads the size evenly. Same line, same question, three different answers, because the ruler is different. Which norm a paper uses is a modelling choice, and this is what the choice does."
    ], function (i) {
      if (i === 0) go({ q: 0.5, x: 1.2, y: -0.9, line: 0 }, 800); else if (i === 1) go({ q: 1, line: 0 }, 900); else if (i === 2) go({ q: 0, line: 0 }, 900); else if (i === 3) go({ q: 0.25, line: 0 }, 900);
      else if (i === 4) go({ q: 0.5, line: 1 }, 900); else if (i === 5) go({ q: 1, line: 1 }, 1000); else go({ q: 0, line: 1 }, 1000);
    }, { hold: 7000 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 800 : 420; }, function () { draw(); });
    function ball(ctx, ox, oy, u, p, r, fill, stroke, lw) {
      ctx.beginPath(); var n = 240;
      for (var i = 0; i <= n; i++) {
        var th = 2 * Math.PI * i / n, c = Math.cos(th), s = Math.sin(th), k = pnorm(c, s, p), x = r * c / k, y = r * s / k;
        if (i === 0) ctx.moveTo(ox + x * u, oy - y * u); else ctx.lineTo(ox + x * u, oy - y * u);
      }
      ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); ctx.lineWidth = 1;
    }
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, p = P(), pe = p === Infinity ? 80 : p;
      ctx.clearRect(0, 0, W, H0);
      var half = wide ? W / 2 : W, ph = wide ? H0 : (H0 - 130) / 2;
      // left: unit ball and the norms of a point
      var u1 = Math.min(half / 5.4, (ph - (wide ? 56 : 84)) / 5.2), ox = half / 2, oy = ph * 0.5 + 2; geo = { ox: ox, oy: oy, u: u1 };
      ctx.fillStyle = C.text; ctx.font = "600 13.5px " + C.head; ctx.textAlign = "left"; ctx.fillText("the unit ball of the " + (p === Infinity ? "L∞" : "L" + (Math.abs(p - Math.round(p)) < 0.05 ? Math.round(p) : p.toFixed(1))) + " norm, and one point", 14, 22);
      ctx.save(); ctx.beginPath(); ctx.rect(2, 32, half - 4, ph - (wide ? 62 : 90)); ctx.clip();
      plane(ctx, C, ox, oy, u1, [-2.5, 2.5], [-2.5, 2.5], true);
      ball(ctx, ox, oy, u1, pe, 1, Fig.alpha(C.accent3, 0.12), C.accent3, 2.4);
      var nx = pnorm(S.x, S.y, pe); if (nx > 0.02) ball(ctx, ox, oy, u1, pe, nx, null, Fig.alpha(C.danger, 0.8), 2);
      var px = ox + S.x * u1, py = oy - S.y * u1; ctx.strokeStyle = Fig.alpha(C.danger, 0.5); ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(px, py); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = C.danger; ctx.beginPath(); ctx.arc(px, py, 7, 0, 7); ctx.fill(); ctx.restore();
      var n1 = Math.abs(S.x) + Math.abs(S.y), n2 = Math.hypot(S.x, S.y), ni = Math.max(Math.abs(S.x), Math.abs(S.y));
      ctx.font = "12px " + C.mono; ctx.textAlign = "left"; var ty = H0 > 500 && !wide ? ph + 6 : 0; void ty;
      var tx = 14, tyy = wide ? ph - 26 : ph - 40, odd = !(p === Infinity || Math.abs(p - 1) < 0.05 || Math.abs(p - 2) < 0.05); ctx.fillStyle = C.muted;
      if (wide) { ctx.fillText("point [" + f1(S.x) + ", " + f1(S.y) + "]:  L1 = " + n1.toFixed(2) + "   L2 = " + n2.toFixed(2) + "   L∞ = " + ni.toFixed(2), tx, tyy); tyy += 16; }
      else { ctx.fillText("point [" + f1(S.x) + ", " + f1(S.y) + "]", tx, tyy); ctx.fillText("L1 = " + n1.toFixed(2) + "   L2 = " + n2.toFixed(2) + "   L∞ = " + ni.toFixed(2), tx, tyy + 16); tyy += 32; }
      if (odd) ctx.fillText("the norm being drawn, L" + p.toFixed(1) + " = " + nx.toFixed(2), tx, tyy);
      // right: the closest point on a line
      var l0 = wide ? half + 10 : 0, t0 = wide ? 0 : ph + 6, uw = wide ? half - 20 : W, uh = wide ? H0 : ph;
      var u2 = Math.min(uw / 3.9, (uh - 40) / 2.8), ox2 = l0 + 1.1 * u2 + 8, oy2 = t0 + 38 + 1.7 * u2;
      ctx.save(); ctx.globalAlpha = 0.25 + 0.75 * S.line;
      ctx.fillStyle = C.text; ctx.font = "600 13.5px " + C.head; ctx.fillText("smallest norm on the line x + 2y = 2", l0 + 14, t0 + 22);
      plane(ctx, C, ox2, oy2, u2, [-1.1, 2.6], [-1.1, 1.7], true);
      ctx.strokeStyle = C.accent2; ctx.lineWidth = 2.8; ctx.beginPath(); ctx.moveTo(ox2 + (-1.1) * u2, oy2 - ((2 + 1.1) / 2) * u2); ctx.lineTo(ox2 + 2.6 * u2, oy2 - ((2 - 2.6) / 2) * u2); ctx.stroke(); ctx.lineWidth = 1;
      var best = null, bn = 1e9, i; for (i = -3000; i <= 3000; i++) { var x = i / 1000, y = (2 - x) / 2, nv = pnorm(x, y, pe); if (nv < bn - 1e-12) { bn = nv; best = [x, y]; } }
      if (pe >= 79) { best = [2 / 3, 2 / 3]; bn = 2 / 3; } else if (Math.abs(pe - 2) < 1e-9) { best = [0.4, 0.8]; bn = Math.hypot(0.4, 0.8); } else if (Math.abs(pe - 1) < 1e-9) { best = [0, 1]; bn = 1; }
      ball(ctx, ox2, oy2, u2, pe, bn, Fig.alpha(C.accent3, 0.12), C.accent3, 2.2);
      ctx.fillStyle = C.danger; ctx.beginPath(); ctx.arc(ox2 + best[0] * u2, oy2 - best[1] * u2, 6.5, 0, 7); ctx.fill();
      ctx.font = "600 12.5px " + C.mono; tag(ctx, C, (W < 600 ? "" : "closest: ") + "[" + best[0].toFixed(2) + ", " + best[1].toFixed(2) + "], norm " + bn.toFixed(3), Math.min(ox2 + best[0] * u2 + 12, l0 + uw - (W < 600 ? 190 : 190)), oy2 - best[1] * u2 - 14, C.danger, "left");
      ctx.restore();
      ro.textContent = "p = " + (p === Infinity ? "∞" : p.toFixed(2)) + " · point [" + f1(S.x) + ", " + f1(S.y) + "] has L1 " + n1.toFixed(3) + ", L2 " + n2.toFixed(3) + ", L∞ " + ni.toFixed(3) + " · closest point to the origin on x + 2y = 2: [" + best[0].toFixed(3) + ", " + best[1].toFixed(3) + "] with norm " + bn.toFixed(4);
    }
    function setPt(e) { var rc = canvas.getBoundingClientRect(), x = (e.clientX - rc.left - geo.ox) / geo.u, y = -(e.clientY - rc.top - geo.oy) / geo.u; S.x = Math.max(-2, Math.min(2, Math.round(x * 20) / 20)); S.y = Math.max(-2, Math.min(2, Math.round(y * 20) / 20)); draw(); }
    canvas.addEventListener("pointerdown", function (e) { if (!geo) return; var rc = canvas.getBoundingClientRect(), x = e.clientX - rc.left, y = e.clientY - rc.top, half = cv.w >= 700 ? cv.w / 2 : cv.w, ph = cv.w >= 700 ? cv.h : (cv.h - 130) / 2; if (x < half && y < ph) { drag = true; if (tw) tw.cancel(); canvas.setPointerCapture(e.pointerId); setPt(e); } });
    canvas.addEventListener("pointermove", function (e) { if (drag) setPt(e); });
    canvas.addEventListener("pointerup", function () { drag = false; });
    canvas.style.touchAction = "none"; canvas.style.cursor = "crosshair";
    draw();
    return { redraw: draw };
  });

  /* ================================================================== 4. names as vectors: which metric finds which neighbour (real data) */
  function nameVectors(key) {
    var k = "nv" + key;
    if (!cache[k]) cache[k] = fetchText(key === "kannada" ? "/assets/data/kannada-words.txt" : "/assets/data/names.txt").then(function (t) {
      var set = {}, list = [], seen = {};
      t.split(/\s+/).filter(Boolean).forEach(function (w) { set[w] = (set[w] || 0) + 1; });
      Object.keys(set).sort().forEach(function (w) { list.push(vec(w)); list[list.length - 1].w = w; });
      var chars = {}; list.forEach(function (v) { Array.from(v.w).forEach(function (c) { chars[c] = 1; }); }); void seen;
      return { key: key, list: list, V: Object.keys(chars).length + 1, n: list.length };
    });
    return cache[k];
  }
  function vec(w) {            // a word as a vector of letter-pair counts, with start (^) and end ($) markers
    var s = "^" + w + "$", m = {}, i, k = Array.from(s); for (i = 0; i + 1 < k.length; i++) { var p = k[i] + k[i + 1]; m[p] = (m[p] || 0) + 1; }
    var keys = Object.keys(m), sq = 0, s1 = 0; keys.forEach(function (q) { sq += m[q] * m[q]; s1 += m[q]; });
    return { w: w, m: m, keys: keys, sq: sq, n2: Math.sqrt(sq), s1: s1 };
  }
  var METRICS = { dot: { name: "dot product", up: true }, cos: { name: "cosine similarity", up: true }, l2: { name: "Euclidean (L2) distance", up: false }, l1: { name: "L1 distance", up: false } };
  Fig.register("vc-names", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), input = root.querySelector("input.nc-text"), D = null, cv = null, res = [], qv = null, quiet = false;
    var ctl = Fig.bind(root, function (n) { if (quiet) return; if (n === "corpus") { load().then(function () { var kn = ctl.get("corpus") === "kannada", has = /[\u0C80-\u0CFF]/.test(input.value); if (!input.value || kn !== has) input.value = kn ? "ಮತ್ತು" : "emma"; run(); }); } else if (n === "metric") run(); });
    input.addEventListener("input", run);
    function load() { return nameVectors(ctl.get("corpus")).then(function (d) { D = d; }).catch(function (e) { failed(root, e); }); }
    function run() {
      if (!D) return; var q = input.value.trim(); if (D.key === "names") q = q.toLowerCase(); if (!q) { res = []; qv = null; draw(); return; }
      qv = vec(q); var met = ctl.get("metric"), out = [], i, j;
      for (i = 0; i < D.list.length; i++) {
        var c = D.list[i]; if (c.w === q) continue;
        var dot = 0, mn = 0; for (j = 0; j < qv.keys.length; j++) { var kk = qv.keys[j], cv2 = c.m[kk]; if (cv2) { dot += qv.m[kk] * cv2; mn += Math.min(qv.m[kk], cv2); } }
        var score = met === "dot" ? dot : met === "cos" ? dot / (qv.n2 * c.n2) : met === "l2" ? Math.sqrt(qv.sq + c.sq - 2 * dot) : qv.s1 + c.s1 - 2 * mn;
        out.push({ w: c.w, score: score, dot: dot, len: Array.from(c.w).length });
      }
      var up = METRICS[met].up; var rk = function (x) { return Math.round(x * 1e9); }; out.sort(function (a, b) { return (up ? rk(b.score) - rk(a.score) : rk(a.score) - rk(b.score)) || (a.w < b.w ? -1 : 1); }); res = out.slice(0, 8); draw();
    }
    Fig.stepper(root, [
      "A name can be turned into a vector. Count its <b>letter pairs</b>, with ^ for the start and $ for the end: <i>emma</i> is ^e, em, mm, ma, a$, one each. The vector has one position for every possible pair (729 for names), almost all zeros. Now ask: which of the 29,494 distinct names is <b>closest</b> to <i>emma</i>, and what does closest mean? First try the <b>dot product</b>: the top results are <i>emmalea, emmalia, emmalina</i>, all with a score of 5. Each contains all five of emma's pairs. They are longer names that happen to contain emma.",
      "Same query, <b>cosine similarity</b>: the dot product divided by the two vectors' lengths, which compares directions and ignores size (defined in the section above). The top result is now <i>ema</i> (0.89), a name with nearly the same pairs and nothing extra. <i>emmalea</i> drops to 0.79. The dot product prefers names with more of everything; cosine prefers names with the same <em>proportions</em>.",
      "<b>Euclidean (L2) distance</b>, the straight-line distance between the two vectors, agrees with cosine on the winner: <i>ema</i> at distance 1.00. After it comes a long tie at 1.73, \\(\\sqrt{3}\\), between every name that differs from <i>emma</i> by exactly three letter pairs (<i>emara, emmah, emmalea, gemma, jemma</i> and more). Smaller is closer. The <b>L1 distance</b> (add up the absolute differences, position by position) gives the same top eight here. That is a coincidence of this example: when every entry is 0 or 1, the L1 distance is just the square of the L2 distance (3 against \\(\\sqrt{3}\\)), so the two cannot disagree. With counts of 2 or more they can.",
      "A name that is not in the data makes a good test: <i>somshekar</i>. By cosine, the nearest neighbours are <i>shemar, sher, shankar, omkar, solar</i>. They match on shared letter pairs (sh, he, ar, om, the ending r$) and on nothing else, because a vector of letter pairs knows spelling and no more. <i>solar</i> is as close as <i>omkar</i>.",
      "The same construction on Kannada, for the word <i>ಮತ್ತು</i> (\"and\", the commonest word in the passages: 852 of 28,425 words). Its nearest neighbours by cosine include <i>ಮೂವತ್ತು</i> (\"thirty\"), <i>ಮತ್ತೊಂದು</i> (\"another\") and <i>ಮಾಡುತ್ತಿತ್ತು</i>. They share letter pairs with \"and\", but not meaning. This is a plain limit of the vectors, not of vectors in general: <b>a vector can only encode the features you give it</b>, and the learned vectors of later posts exist precisely to encode more than spelling."
    ], function (i) {
      var set = function (corpus, q, met) { quiet = true; setSeg(root, "corpus", corpus, ctl); setSeg(root, "metric", met, ctl); quiet = false; input.value = q; };
      var need = i === 4 ? "kannada" : "names", doit = function () { if (i === 0) set(need, "emma", "dot"); else if (i === 1) set(need, "emma", "cos"); else if (i === 2) set(need, "emma", "l2"); else if (i === 3) set(need, "somshekar", "cos"); else set(need, "ಮತ್ತು", "cos"); run(); };
      if (!D || D.key !== need) { quiet = true; setSeg(root, "corpus", need, ctl); quiet = false; load().then(doit); } else doit();
    }, { hold: 7600 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 420 : 390; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, met = ctl.get("metric"), i;
      ctx.clearRect(0, 0, W, H0);
      if (!D) { ctx.fillStyle = C.muted; ctx.font = "13px " + C.mono; ctx.fillText("loading…", 20, 30); return; }
      ctx.fillStyle = C.text; ctx.font = "600 13.5px " + C.head; ctx.textAlign = "left";
      if (!qv) { ctx.fillStyle = C.muted; ctx.font = "13px " + C.mono; ctx.fillText("type a name above", 20, 30); return; }
      ctx.fillText("the query as a vector: " + qv.keys.length + " non-zero entries out of " + (D.V * D.V).toLocaleString() + " possible", 16, 24);
      var cx = 16, cy = 44; ctx.font = "13px " + C.mono;
      qv.keys.slice(0, 22).forEach(function (k) { var txt = k.replace("^", "^").replace("$", "$") + (qv.m[k] > 1 ? "×" + qv.m[k] : ""), w = ctx.measureText(txt).width + 14; if (cx + w > W - 12) { cx = 16; cy += 26; } ctx.fillStyle = Fig.alpha(C.accent3, 0.16); ctx.fillRect(cx, cy - 15, w, 21); ctx.strokeStyle = Fig.alpha(C.accent3, 0.6); ctx.strokeRect(cx + 0.5, cy - 14.5, w - 1, 20); ctx.fillStyle = C.text; ctx.fillText(txt, cx + 7, cy); cx += w + 6; });
      var y0 = cy + 40; ctx.fillStyle = C.text; ctx.font = "600 13.5px " + C.head;
      var ttl1 = "the 8 nearest of " + D.n.toLocaleString() + " distinct words", ttl2 = "by " + METRICS[met].name + (METRICS[met].up ? " (higher is closer)" : " (lower is closer)");
      if (W < 600) { ctx.fillText(ttl1, 16, y0); ctx.fillText(ttl2, 16, y0 + 17); y0 += 17; } else ctx.fillText(ttl1 + " " + ttl2, 16, y0);
      var best = res.length ? res[0].score : 1, worst = res.length ? res[res.length - 1].score : 0, rh = 29, bx = Math.min(250, W * 0.42), bw = W - bx - (W < 600 ? 66 : 130);
      ctx.font = "11px " + C.mono; ctx.fillStyle = C.muted; ctx.fillText("name", 16, y0 + 22); ctx.fillText("letters", bx - 62, y0 + 22); ctx.fillText("score", bx, y0 + 22);
      res.forEach(function (r, k) {
        var yy = y0 + 40 + k * rh; ctx.fillStyle = C.text; ctx.font = "14px " + C.body; ctx.fillText(r.w, 16, yy + 5); ctx.fillStyle = C.muted; ctx.font = "12px " + C.mono; ctx.fillText(String(r.len), bx - 50, yy + 5);
        var frac = METRICS[met].up ? (met === "dot" ? r.score / Math.max(best, 1) : r.score) : Math.max(0.04, 1 - (r.score - best) / (Math.max(worst, best + 1e-9) - best + 1.5)); ctx.fillStyle = Fig.alpha(met === "dot" ? C.accent2 : C.accent, 0.85); ctx.fillRect(bx, yy - 8, Math.max(2, bw * frac), 17);
        ctx.fillStyle = C.text; ctx.fillText(met === "cos" ? r.score.toFixed(3) : met === "dot" ? String(r.score) : r.score.toFixed(2), bx + Math.max(2, bw * frac) + 8, yy + 5);
      });
      var meanLen = res.length ? res.reduce(function (a, r) { return a + r.len; }, 0) / res.length : 0;
      ro.textContent = (D.key === "names" ? "English names" : "Kannada words") + " · query " + input.value + " (" + Array.from(input.value).length + " symbols) · by " + METRICS[met].name + ": " + res.map(function (r) { return r.w + " " + (met === "dot" ? r.score : r.score.toFixed(met === "cos" ? 3 : 2)) + " (" + r.len + ")"; }).join(", ") + " · average length of the 8: " + meanLen.toFixed(1);
    }
    load().then(function () { input.value = "emma"; run(); });
    return { redraw: draw };
  });

  /* ================================================================== 5. letters as vectors: the rows of the count table */
  function letterRows(key) {
    var k = "lr" + key;
    if (!cache[k]) cache[k] = fetchText(key === "kannada" ? "/assets/data/kannada-words.txt" : "/assets/data/names.txt").then(function (t) {
      var words = t.split(/\s+/).filter(Boolean), set = {}; words.forEach(function (w) { Array.from(w).forEach(function (c) { set[c] = 1; }); });
      var chars = ["."].concat(Object.keys(set).sort()), V = chars.length, stoi = {}; chars.forEach(function (c, i) { stoi[c] = i; });
      var N = new Float64Array(V * V), R = new Float64Array(V);
      words.forEach(function (w) { var s = [0]; Array.from(w).forEach(function (c) { s.push(stoi[c]); }); s.push(0); for (var i = 0; i + 1 < s.length; i++) { N[s[i] * V + s[i + 1]]++; R[s[i]]++; } });
      return { key: key, chars: chars, V: V, stoi: stoi, N: N, R: R };
    });
    return cache[k];
  }
  Fig.register("vc-letters", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, D = null, tw = null, quiet = false, geo = null;
    var S = { sel: 0, heat: 0, who: 0 };
    var ctl = Fig.bind(root, function (n) { if (quiet) return; if (n === "corpus") load(); });
    var syms = [], cosm = null;
    function load() {
      return letterRows(ctl.get("corpus")).then(function (d) {
        D = d; var vow = "aeiou", all = d.chars.map(function (c, i) { return i; }).filter(function (i) { return i > 0 && d.R[i] >= (d.key === "names" ? 1 : 500); });
        if (d.key === "names") all.sort(function (a, b) { var va = vow.indexOf(d.chars[a]) >= 0 ? 0 : 1, vb = vow.indexOf(d.chars[b]) >= 0 ? 0 : 1; return va - vb || (d.chars[a] < d.chars[b] ? -1 : 1); });
        else all.sort(function (a, b) { return d.chars[a].charCodeAt(0) - d.chars[b].charCodeAt(0); });
        syms = all; var V = d.V; cosm = {};
        syms.forEach(function (a) { var na = 0, j; for (j = 0; j < V; j++) na += d.N[a * V + j] * d.N[a * V + j]; na = Math.sqrt(na); syms.forEach(function (b) { var dd = 0, nb = 0; for (j = 0; j < V; j++) { dd += d.N[a * V + j] * d.N[b * V + j]; nb += d.N[b * V + j] * d.N[b * V + j]; } cosm[a + "," + b] = dd / (na * Math.sqrt(nb)); }); });
        S.sel = d.key === "names" ? d.stoi.a : syms[0]; draw();
      }).catch(function (e) { failed(root, e); });
    }
    function go(t, ms) { tw = moveState(S, t, ms, draw, tw); }
    Fig.stepper(root, [
      "Letters can be vectors too. Take the table of counts from the first posts: for the letter <b>a</b>, the row says how many times each possible letter came next. That row, 27 numbers, <b>is</b> a vector, one position per next-letter. Here it is as bars (probabilities, which is the row divided by its total). It describes how a behaves: what tends to follow it.",
      "Now put two rows side by side. The letter <b>e</b> has a very similar row: n, r, l and the end of the name are all common after both. Their <b>cosine similarity</b>, which measures how closely two vectors point the same way (defined earlier in this post), is <b>0.93</b>. The ranking below lists every letter by this number, from most to least like the chosen one.",
      "Pick a letter that behaves differently, like <b>q</b>, which is followed by u in 206 of its 272 appearances. No letter's row looks much like it: the highest cosine is 0.20, with g. A vector can say \"unlike everything else\" as clearly as \"like these\".",
      "Compare all pairs at once: the grid shows the cosine between every two letters' rows, with the five vowels first. A <b>block of high values</b> appears at the top left, since vowels behave alike: the average cosine between two vowels is 0.79, against 0.45 between a vowel and a consonant (two consonants: 0.69). The grid was not told what a vowel is. It found them from counts.",
      "This is the main idea of an <b>embedding</b>, in miniature: represent something by a vector, built from the contexts in which it occurs, so that things used alike get similar vectors and a dot product or cosine becomes a similarity measure. The embeddings of the later posts use richer contexts and learned numbers, but the rows of this table are already one."
    ], function (i) {
      var need = "names", run = function () {
        var a = D.stoi.a, e = D.stoi.e, q = D.stoi.q;
        if (i === 0) go({ sel: a, heat: 0, who: 0 }, 600); else if (i === 1) go({ sel: a, heat: 0, who: 1 }, 600); else if (i === 2) go({ sel: q, heat: 0, who: 1 }, 600); else if (i === 3) go({ sel: a, heat: 1, who: 1 }, 800); else go({ sel: a, heat: 1, who: 1 }, 400);
        quiet = false;
      };
      if (!D || D.key !== need) { quiet = true; setSeg(root, "corpus", need, ctl); load().then(run); } else run();
    }, { hold: 7200 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 1010 : 520; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50 || !D || !cosm) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, V = D.V, sel = Math.round(S.sel), i, j, selc = D.chars[sel];
      if (!(sel in D.chars) || D.R[sel] === 0) return;
      ctx.clearRect(0, 0, W, H0);
      function show(ch) { return ch === "." ? "end" : ch; }
      // left: the row of the selected letter, as bars
      var lw = wide ? W * 0.34 : W - 24, top = 36, order = []; for (j = 0; j < V; j++) if (D.N[sel * V + j] > 0) order.push(j); order.sort(function (a, b) { return D.N[sel * V + b] - D.N[sel * V + a]; });
      var M = Math.min(12, order.length), rh = Math.min(26, (wide ? H0 - 80 : 300) / M), bx = 56, tot = D.R[sel], maxp = D.N[sel * V + order[0]] / tot;
      ctx.fillStyle = C.text; ctx.font = "600 13.5px " + C.head; ctx.textAlign = "left"; ctx.fillText("the vector for “" + show(selc) + "”: what follows it", 14, 22);
      for (i = 0; i < M; i++) { var p = D.N[sel * V + order[i]] / tot, yy = top + i * rh; ctx.fillStyle = C.text; ctx.font = "13px " + C.body; ctx.textAlign = "right"; ctx.fillText(show(D.chars[order[i]]), bx - 10, yy + rh * 0.62); ctx.textAlign = "left"; ctx.fillStyle = Fig.alpha(C.accent3, 0.9); ctx.fillRect(bx, yy + 3, (lw - bx - 60) * p / maxp, rh - 7); ctx.fillStyle = C.text2; ctx.font = "11px " + C.mono; ctx.fillText((p * 100).toFixed(p < 0.1 ? 1 : 0) + "%", bx + (lw - bx - 60) * p / maxp + 6, yy + rh * 0.62); }
      if (order.length > M) { ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText("+ " + (order.length - M) + " more positions", bx, top + M * rh + 14); }
      // middle: ranking by cosine
      var rx = wide ? lw + 30 : 14, ry = wide ? 22 : top + M * rh + 50, rows = syms.filter(function (s) { return s !== sel; }).map(function (s) { return [s, cosm[sel + "," + s]]; }).sort(function (a, b) { return b[1] - a[1]; });
      ctx.save(); ctx.globalAlpha = 0.15 + 0.85 * S.who; ctx.fillStyle = C.text; ctx.font = "600 13.5px " + C.head; ctx.fillText("most alike to “" + show(selc) + "” (cosine)", rx, ry);
      var show9 = wide ? 14 : 8, rw = wide ? W * 0.26 : W - 40; rows.slice(0, show9).forEach(function (r, k) { var yy = ry + 22 + k * 22; ctx.fillStyle = C.text; ctx.font = "13px " + C.body; ctx.fillText(show(D.chars[r[0]]), rx, yy + 5); ctx.fillStyle = Fig.alpha(C.accent, 0.85); ctx.fillRect(rx + 22, yy - 7, (rw - 70) * Math.max(0, r[1]), 14); ctx.fillStyle = C.text2; ctx.font = "11px " + C.mono; ctx.fillText(r[1].toFixed(2), rx + 22 + (rw - 70) * Math.max(0, r[1]) + 6, yy + 4); });
      var lowY = ry + 22 + show9 * 22 + 8; ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText("… least alike:", rx, lowY + 8); rows.slice(-3).reverse().forEach(function (r, k) { ctx.fillStyle = C.text2; ctx.fillText(show(D.chars[r[0]]) + "  " + r[1].toFixed(2), rx + k * 62, lowY + 26); });
      ctx.restore();
      // right: the grid of all pairs
      var n = syms.length, gx = wide ? W * 0.62 : 14, gy = wide ? 44 : ry + 22 + show9 * 22 + 76, gs = wide ? Math.min((W - gx - 16) / n, (H0 - gy - 24) / n) : Math.min((W - 40) / n, 22);
      ctx.save(); ctx.globalAlpha = S.heat;
      ctx.fillStyle = C.text; ctx.font = "600 13.5px " + C.head; ctx.textAlign = "left"; ctx.fillText("cosine between every pair", gx, gy - 24);
      syms.forEach(function (a, ia) { syms.forEach(function (b, ib) { var v = cosm[a + "," + b], t2 = Math.max(0, Math.min(1, (v - 0.1) / 0.9)); ctx.fillStyle = "hsla(160," + Math.round(20 + 55 * t2) + "%," + Math.round(94 - 56 * t2) + "%,1)"; if (C.page && /^#0/.test(C.page)) ctx.fillStyle = "hsla(160," + Math.round(10 + 60 * t2) + "%," + Math.round(10 + 40 * t2) + "%,1)"; ctx.fillRect(gx + ib * gs, gy + ia * gs, gs - 0.5, gs - 0.5); }); });
      ctx.fillStyle = C.text2; ctx.font = Math.max(8, Math.min(11, gs * 0.75)) + "px " + C.mono; ctx.textAlign = "center"; syms.forEach(function (a, k) { var ch = show(D.chars[a]); ctx.fillText(ch, gx + k * gs + gs / 2, gy - 4); ctx.textAlign = "right"; ctx.fillText(ch, gx - 3, gy + k * gs + gs * 0.75); ctx.textAlign = "center"; });
      ctx.textAlign = "left"; var si = syms.indexOf(sel); if (si >= 0) { ctx.strokeStyle = C.danger; ctx.lineWidth = 2; ctx.strokeRect(gx - 0.5, gy + si * gs - 0.5, n * gs + 0.5, gs + 0.5); ctx.strokeRect(gx + si * gs - 0.5, gy - 0.5, gs + 0.5, n * gs + 0.5); ctx.lineWidth = 1; }
      geo = { gx: gx, gy: gy, gs: gs, n: n }; ctx.restore();
      var topc = rows.slice(0, 5).map(function (r) { return show(D.chars[r[0]]) + " " + r[1].toFixed(3); }).join(", ");
      ro.textContent = (D.key === "names" ? "English names" : "Kannada words") + " · the row for “" + show(selc) + "” has " + order.length + " non-zero positions out of " + V + " · most alike by cosine: " + topc + " · click a letter in the grid to select it";
    }
    canvas.addEventListener("pointerdown", function (e) { if (!geo || S.heat < 0.5) return; var rc = canvas.getBoundingClientRect(), x = e.clientX - rc.left, y = e.clientY - rc.top, ib = Math.floor((x - geo.gx) / geo.gs), ia = Math.floor((y - geo.gy) / geo.gs); var k = ia >= 0 && ia < geo.n ? ia : (ib >= 0 && ib < geo.n ? ib : -1); if (ia >= 0 && ia < geo.n && ib >= 0 && ib < geo.n) { if (tw) tw.cancel(); S.sel = syms[ia]; draw(); } });
    canvas.style.cursor = "pointer";
    load();
    return { redraw: draw };
  });
})();
