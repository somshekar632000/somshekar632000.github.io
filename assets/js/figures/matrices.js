/* Figures for "Basics: Matrices, Tensors and Shapes".
 * Figures 1 to 4 are exact arithmetic on small examples (labelled as such). Figure 5 uses the real bigram count tables of
 * 32,033 English names (Karpathy's makemore, MIT licence) and 28,425 Kannada words (FLORES-200, CC BY-SA 4.0),
 * with their singular value decompositions computed in advance (assets/data/svd-bigram.json). */
(function () {
  "use strict";
  var Fig = window.Fig, cache = {};
  function urng(seed) { var s = (seed >>> 0) || 1, i; s = Math.imul(s ^ 0x9E3779B9, 2654435761) >>> 0; s ^= s >>> 15; s = Math.imul(s, 2246822519) >>> 0; s ^= s >>> 13; s = (s || 1) >>> 0; var r = function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) + 0.5) / 4294967296; }; for (i = 0; i < 24; i++) r(); return r; }   // xorshift32 with a scrambled seed and a warm-up, converted exactly to (0, 1)

  /* ---------------------------------------------------------------- helpers */
  function setRange(root, ctl, name, v) { var el = root.querySelector('input[data-param="' + name + '"]'); if (!el) return; el.value = v; ctl.values[name] = parseFloat(el.value); var o = el.parentElement.querySelector("output"), fm = el.getAttribute("data-format") || ""; if (o) o.textContent = fm.indexOf("fixed:") === 0 ? Number(v).toFixed(parseInt(fm.slice(6), 10)) : String(v); }
  function setSeg(root, param, v, ctl) { root.querySelectorAll('.seg[data-param="' + param + '"] button').forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-value") === v); }); if (ctl) ctl.values[param] = v; }
  function failed(root, e) { var s = root.querySelector(".fig-stage"); if (s) s.innerHTML = '<p style="padding:16px;color:var(--danger)">Could not load data: ' + Fig.esc(e.message) + "</p>"; }
  function title(ctx, C, txt, x, y, alt) {
    var mw = (ctx.canvas.clientWidth || 9999) - x - 8, fs = 13.5;
    function fit(t, lo) { fs = 13.5; ctx.font = "600 " + fs + "px " + C.head; while (fs > lo && ctx.measureText(t).width > mw) { fs -= 0.5; ctx.font = "600 " + fs + "px " + C.head; } return ctx.measureText(t).width <= mw; }
    ctx.fillStyle = C.text; ctx.textAlign = "left";
    if (!fit(txt, 12.5) && alt) { txt = alt; fit(txt, 11); } else if (!fit(txt, 12.5)) fit(txt, 11);
    ctx.canvas.setAttribute("data-title", ctx.measureText(txt).width > mw ? "overflow" : "ok"); ctx.fillText(txt, x, y);
  }
  function f2(x) { var r = Math.round(x * 100) / 100; return (Object.is(r, -0) ? 0 : r).toFixed(2); }
  function f1(x) { var r = Math.round(x * 10) / 10; return (Object.is(r, -0) ? 0 : r).toFixed(1); }
  function big(x) { return Math.round(x).toLocaleString("en-US"); }
  function moveState(S, tgt, ms, draw, prev) {
    if (prev) prev.cancel();
    var from = {}, keys = Object.keys(tgt); keys.forEach(function (k) { from[k] = S[k]; });
    if (!ms) { keys.forEach(function (k) { S[k] = tgt[k]; }); draw(); return null; }
    return Fig.tween(ms, function (t) { var e = Fig.ease(t); keys.forEach(function (k) { S[k] = t >= 1 ? tgt[k] : Fig.lerp(from[k], tgt[k], e); }); draw(); });
  }
  function arrow(ctx, x0, y0, x1, y1, col, lw) {
    var dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy); if (L < 1) return;
    var ux = dx / L, uy = dy / L, hs = Math.min(11, L * 0.45);
    ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = lw || 2.4;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - ux * hs * 0.6, y1 - uy * hs * 0.6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - ux * hs - uy * hs * 0.5, y1 - uy * hs + ux * hs * 0.5); ctx.lineTo(x1 - ux * hs + uy * hs * 0.5, y1 - uy * hs - ux * hs * 0.5); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function box(ctx, x, y, w, h, fill, stroke, lw) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); ctx.lineWidth = 1; } }

  /* ================================================================== 1. a matrix times a vector is a stack of dot products */
  Fig.register("mx-lookup", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, drag = false, geo = null;
    var NAMES = ["A", "B", "C", "D"], COL = ["accent3", "accent", "accent2", "accent4"];
    var BASE = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    var S = { ang: 30, len: 1, hi: -1, cols: 0, showx: 0, M: BASE.map(function (r) { return r.slice(); }), custom: 0 };
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "ang") { S.ang = ctl.get("ang"); draw(); } else if (n === "len") { S.len = ctl.get("len"); draw(); }
      else if (n === "action:random") { var r = urng(7 + (S.custom = S.custom + 1)); S.M = [0, 1, 2, 3].map(function () { return [Math.round((r() * 2 - 1) * 10) / 10, Math.round((r() * 2 - 1) * 10) / 10]; }); draw(); }
      else if (n === "action:reset") { S.M = BASE.map(function (r) { return r.slice(); }); go({ ang: 30, len: 1, hi: -1, cols: 0, showx: 1 }, 500); }
    });
    function sync() { quiet = true; setRange(root, ctl, "ang", Math.round(((S.ang % 360) + 360) % 360)); setRange(root, ctl, "len", Math.round(S.len * 20) / 20); quiet = false; }
    function go(t, ms) { tw = moveState(S, t, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); }
    function xv() { var a = S.ang * Math.PI / 180; return [Math.round(S.len * Math.cos(a) * 1e9) / 1e9, Math.round(S.len * Math.sin(a) * 1e9) / 1e9]; }
    function mv(M, x) { return M.map(function (r) { return r[0] * x[0] + r[1] * x[1]; }); }
    Fig.stepper(root, [
      "A <b>matrix</b> is a table of numbers. This one has 4 rows and 2 columns, so its <b>shape</b> is \\(4 \\times 2\\). Each row is a vector with two entries, and the four rows are drawn as arrows on the left: they are the four option arrows of Figure 2 in the post on vectors, at 0°, 90°, 180° and 270°.",
      "Multiply the matrix by a vector \\(x\\) (the red arrow, at 30°, so \\(x = [0.87, 0.50]\\)). The first entry of the answer is the <b>dot product of the first row with \\(x\\)</b>: \\(1 \\times 0.87 + 0 \\times 0.50 = 0.87\\). Multiplying a matrix by a vector means doing that, once for every row.",
      "All four rows at once: \\([0.87,\\ 0.50,\\ -0.87,\\ -0.50]\\). These are the four scores of the toy model in the post on vectors, computed by one multiplication instead of four. The shapes line up as \\((4 \\times 2)\\) times \\((2)\\) gives \\((4)\\): the 2s meet in the middle and disappear.",
      "The same answer has a second reading. Instead of rows, look at the <b>columns</b> of the matrix. The result is a <b>mix of the columns</b>, weighted by the entries of \\(x\\): \\(0.87 \\times [1, 0, -1, 0] + 0.50 \\times [0, 1, 0, -1]\\). Rows give one dot product per output; columns give a recipe with one ingredient per input. Both are the same arithmetic.",
      "Now multiply by a vector that is all zeros except for a single 1, a <b>one-hot</b> vector like the targets of the loss posts. The result is just <b>one column</b> of the matrix. Put the one-hot vector on the other side of the table and it picks out one row. That is how \"look up row \\(i\\) of a table\" is written as a multiplication, and it is how the row for a letter is read from the table of counts."
    ], function (i) {
      if (i === 0) go({ hi: -1, cols: 0, showx: 0, ang: 30, len: 1 }, 600);
      else if (i === 1) go({ hi: 0, cols: 0, showx: 1, ang: 30, len: 1 }, 600);
      else if (i === 2) go({ hi: -1, cols: 0, showx: 1, ang: 30, len: 1 }, 600);
      else if (i === 3) go({ hi: -1, cols: 1, showx: 1, ang: 30, len: 1 }, 600);
      else go({ hi: -1, cols: 0, showx: 1, ang: 90, len: 1 }, 900);
    }, { hold: 7500 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 660 : 375; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, M = S.M, x = xv(), y = mv(M, x), i, j;
      ctx.clearRect(0, 0, W, H0);
      // left: the rows as arrows, and x
      var pw = wide ? W * 0.36 : W, ph = wide ? H0 : 250, u = Math.min(pw / 5.6, ph / 4.4), ox = pw / 2, oy = ph * 0.54; geo = { ox: ox, oy: oy, u: u, pw: pw, ph: ph };
      title(ctx, C, "the rows of the matrix, and the vector x", 14, 22);
      ctx.strokeStyle = Fig.alpha(C.line, 0.6); ctx.lineWidth = 1;
      for (i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(ox + i * u, oy - 1.8 * u); ctx.lineTo(ox + i * u, oy + 1.8 * u); ctx.moveTo(ox - 2.2 * u, oy - i * u * 0.9); ctx.lineTo(ox + 2.2 * u, oy - i * u * 0.9); ctx.stroke(); }
      for (i = 0; i < 4; i++) {
        var on = S.hi < 0 || S.hi === i, ex = ox + M[i][0] * u, ey = oy - M[i][1] * u;
        ctx.globalAlpha = on ? 1 : 0.25; arrow(ctx, ox, oy, ex, ey, C[COL[i]], 3); ctx.fillStyle = C[COL[i]]; ctx.font = "700 14px " + C.head; ctx.textAlign = "center";
        ctx.fillText(NAMES[i], ox + (M[i][0] * 1.28) * u, oy - (M[i][1] * 1.28) * u + 5); ctx.globalAlpha = 1;
      }
      if (S.showx > 0.01) { ctx.globalAlpha = Math.min(1, S.showx); var hx = ox + x[0] * u, hy = oy - x[1] * u; arrow(ctx, ox, oy, hx, hy, C.danger, 3.6); ctx.fillStyle = C.danger; ctx.beginPath(); ctx.arc(hx, hy, 6.5, 0, 7); ctx.fill(); ctx.font = "600 12.5px " + C.mono; ctx.textAlign = "left"; ctx.fillText("x", hx + 9, hy - 8); ctx.globalAlpha = 1; }
      // right: the multiplication as numbers
      var cw = wide ? 52 : 42, ch = wide ? 36 : 34, gx = wide ? pw + 30 : 26, gy = wide ? 62 : ph + 44;
      var xM = gx, xX = gx + 2 * cw + (wide ? 34 : 22), xY = xX + cw + (wide ? 34 : 22), yw = Math.min(170, W - xY - 14);
      ctx.font = "600 13px " + C.mono; ctx.textAlign = "center"; ctx.fillStyle = C.muted;
      ctx.font = "11.5px " + C.mono; ctx.fillText("M  (4 × 2)", xM + cw, gy - 14); ctx.fillText("x (2)", xX + cw / 2, gy - 14); ctx.fillText("M x  (4)", xY + yw / 2, gy - 14);
      ctx.font = "600 20px " + C.head; ctx.fillStyle = C.text2; ctx.fillText("×", xX - (wide ? 17 : 11), gy + 2 * ch + 7); ctx.fillText("=", xY - (wide ? 17 : 11), gy + 2 * ch + 7);
      var zmax = 1.0, hasx = S.showx > 0.5;
      for (i = 0; i < 4; i++) {
        var yy = gy + i * (ch + 6), hi = S.hi === i, col = C[COL[i]];
        for (j = 0; j < 2; j++) { box(ctx, xM + j * cw, yy, cw - 4, ch, Fig.alpha(col, hi ? 0.34 : 0.14), hi ? col : Fig.alpha(col, 0.5), hi ? 2 : 1); ctx.fillStyle = C.text; ctx.font = (wide ? 13 : 11.5) + "px " + C.mono; ctx.textAlign = "center"; ctx.fillText(f2(M[i][j]), xM + j * cw + (cw - 4) / 2, yy + ch / 2 + 5); }
        if (i < 2) { box(ctx, xX, yy + (i === 0 ? 0 : 0), cw - 4, ch, Fig.alpha(C.danger, hasx ? 0.16 : 0.05), Fig.alpha(C.danger, hasx ? 0.7 : 0.25)); ctx.fillStyle = hasx ? C.text : C.muted; ctx.textAlign = "center"; ctx.font = "13px " + C.mono; ctx.fillText(hasx ? f2(x[i]) : "?", xX + (cw - 4) / 2, yy + ch / 2 + 5); }
        var vy = y[i], bw = yw * 0.46, c0 = xY + yw * 0.5;
        box(ctx, xY, yy, yw, ch, Fig.alpha(col, hi ? 0.2 : 0.07), Fig.alpha(col, hi ? 0.9 : 0.35), hi ? 2 : 1);
        if (S.showx > 0.01) { ctx.globalAlpha = Math.min(1, S.showx); ctx.fillStyle = Fig.alpha(col, 0.85); var wv = Math.max(-1, Math.min(1, vy / Math.max(1, Math.max.apply(null, y.map(Math.abs))))) * bw; ctx.fillRect(Math.min(c0, c0 + wv), yy + 8, Math.abs(wv), ch - 16); ctx.fillStyle = C.text; ctx.font = "600 12.5px " + C.mono; ctx.textAlign = vy >= 0 ? "right" : "left"; ctx.fillText(f2(vy), vy >= 0 ? c0 - 8 : c0 + 8, yy + ch / 2 + 5); ctx.globalAlpha = 1; }
        ctx.fillStyle = col; ctx.font = "700 13px " + C.head; ctx.textAlign = "right"; ctx.fillText(NAMES[i], xM - 8, yy + ch / 2 + 5);
      }
      ctx.strokeStyle = C.line2; ctx.beginPath(); ctx.moveTo(xY + yw * 0.5, gy - 2); ctx.lineTo(xY + yw * 0.5, gy + 4 * (ch + 6) - 6); ctx.stroke();
      // the working for the highlighted row, or the column mix
      var wy = gy + 4 * (ch + 6) + 18; ctx.textAlign = "left"; ctx.font = "12.5px " + C.mono;
      if (S.hi >= 0 && S.showx > 0.5) { ctx.fillStyle = C[COL[S.hi]]; ctx.fillText("row " + NAMES[S.hi] + " · x = " + f2(M[S.hi][0]) + " × " + f2(x[0]) + " + " + f2(M[S.hi][1]) + " × " + f2(x[1]) + " = " + f2(y[S.hi]), xM, wy); }
      else if (S.cols > 0.5) { ctx.fillStyle = C.text2; ctx.fillText(f2(x[0]) + " × column 1  +  " + f2(x[1]) + " × column 2", xM, wy); ctx.fillStyle = C.muted; ctx.fillText("column 1 = [" + M.map(function (r) { return f1(r[0]); }).join(", ") + "]", xM, wy + 19); ctx.fillText("column 2 = [" + M.map(function (r) { return f1(r[1]); }).join(", ") + "]", xM, wy + 38); }
      else if (S.showx > 0.5 && Math.abs(x[0]) < 1e-6 && Math.abs(x[1] - 1) < 1e-6) { ctx.fillStyle = C.text2; ctx.fillText("x = [0, 1] picks out column 2 of M", xM, wy); }
      ro.textContent = "M = [" + M.map(function (r) { return "[" + f2(r[0]) + ", " + f2(r[1]) + "]"; }).join(", ") + "] · x = [" + f2(x[0]) + ", " + f2(x[1]) + "] · M x = [" + y.map(f2).join(", ") + "]";
    }
    function at(e) { var rc = canvas.getBoundingClientRect(); return [(e.clientX - rc.left - geo.ox) / geo.u, -(e.clientY - rc.top - geo.oy) / geo.u]; }
    canvas.addEventListener("pointerdown", function (e) { if (!geo) return; var rc = canvas.getBoundingClientRect(); if (e.clientX - rc.left < geo.pw && e.clientY - rc.top < geo.ph) { drag = true; if (tw) tw.cancel(); S.showx = 1; canvas.setPointerCapture(e.pointerId); var p = at(e); S.ang = Math.atan2(p[1], p[0]) * 180 / Math.PI; S.len = Math.min(2, Math.max(0, Math.round(Math.hypot(p[0], p[1]) * 20) / 20)); sync(); draw(); } });
    canvas.addEventListener("pointermove", function (e) { if (!drag) return; var p = at(e); S.ang = Math.atan2(p[1], p[0]) * 180 / Math.PI; S.len = Math.min(2, Math.max(0, Math.round(Math.hypot(p[0], p[1]) * 20) / 20)); sync(); draw(); });
    canvas.addEventListener("pointerup", function () { drag = false; });
    canvas.style.touchAction = "none"; canvas.style.cursor = "crosshair";
    draw();
    return { redraw: draw };
  });

  /* ================================================================== 2. a 2 x 2 matrix moves the plane */
  function svd2(a, b, c, d) {                       // closed-form singular values and directions of [[a, b], [c, d]]
    var e = a * a + c * c, f = a * b + c * d, g = b * b + d * d, t = e + g, det = a * d - b * c;
    var disc = Math.sqrt(Math.max(t * t - 4 * det * det, 0)), l1 = (t + disc) / 2, l2 = Math.max((t - disc) / 2, 0);
    var s1 = Math.sqrt(l1), s2 = Math.sqrt(l2), phi = 0.5 * Math.atan2(2 * f, e - g), v1 = [Math.cos(phi), Math.sin(phi)], v2 = [-Math.sin(phi), Math.cos(phi)];
    var u1 = s1 > 1e-12 ? [(a * v1[0] + b * v1[1]) / s1, (c * v1[0] + d * v1[1]) / s1] : [1, 0], u2 = s2 > 1e-9 ? [(a * v2[0] + b * v2[1]) / s2, (c * v2[0] + d * v2[1]) / s2] : [-u1[1], u1[0]];
    return { s1: s1, s2: s2, u1: u1, u2: u2, det: det, fro: Math.sqrt(t) };
  }
  Fig.register("mx-warp", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, drag = null, geo = null;
    var S = { a: 1, b: 0, c: 0, d: 1, sv: 0, sq: 1 };
    var P = { id: [1, 0, 0, 1], stretch: [1.6, 0, 0, 0.6], rot: [0.866, -0.5, 0.5, 0.866], shear: [1, 1, 0, 1], w: [1, 2, 3, 4], flat: [1, 2, 0.5, 1], flip: [-1, 0, 0, 1] };
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "a" || n === "b" || n === "c" || n === "d") { S[n] = ctl.get(n); draw(); }
      else if (n.indexOf("action:") === 0 && P[n.slice(7)]) { var p = P[n.slice(7)]; go({ a: p[0], b: p[1], c: p[2], d: p[3] }, 700); }
    });
    function sync() { quiet = true; ["a", "b", "c", "d"].forEach(function (k) { setRange(root, ctl, k, Math.round(S[k] * 100) / 100); }); quiet = false; }
    function go(t, ms) { tw = moveState(S, t, ms, draw, tw); setTimeout(sync, (ms || 0) + 30); }
    function to(k, extra) { var p = P[k]; var o = { a: p[0], b: p[1], c: p[2], d: p[3] }; for (var q in extra) o[q] = extra[q]; go(o, 900); }
    Fig.stepper(root, [
      "A \\(2 \\times 2\\) matrix \\(A\\) acts on every point of the plane. The two <b>columns</b> of the matrix say where the two basic arrows go: the red arrow \\([1, 0]\\) lands on the first column and the blue arrow \\([0, 1]\\) on the second. This is the identity matrix \\(I\\), whose columns are \\([1, 0]\\) and \\([0, 1]\\): nothing moves. (Drag the tips of the arrows to write your own matrix.)",
      "\\(A = \\begin{bmatrix} 1.6 & 0 \\\\ 0 & 0.6 \\end{bmatrix}\\): the first column is \\([1.6, 0]\\) and the second is \\([0, 0.6]\\). The plane is stretched sideways and squashed vertically, the unit circle becomes an ellipse, and the unit square becomes a rectangle with area \\(1.6 \\times 0.6 = 0.96\\). That area factor is the <b>determinant</b>, \\(ad - bc\\).",
      "A rotation by 30°: the columns are \\([0.87, 0.50]\\) and \\([-0.50, 0.87]\\). The circle stays a circle, areas and lengths do not change, and the angle between any two vectors is the same afterwards, so dot products survive. A matrix with this property is called <b>orthogonal</b>.",
      "A shear, \\(\\begin{bmatrix} 1 & 1 \\\\ 0 & 1 \\end{bmatrix}\\): the second column is \\([1, 1]\\), so the vertical arrow leans over. The determinant is still 1 (the square becomes a parallelogram with the same area), but the circle becomes a tilted ellipse, so lengths are not preserved.",
      "The matrix \\(W = \\begin{bmatrix} 1 & 2 \\\\ 3 & 4 \\end{bmatrix}\\) from the post on vectors. Whatever a matrix does, it turns the unit circle into an ellipse, and the ellipse's axes tell its story: the long semi-axis has length \\(\\sigma_1 = 5.465\\) (the most that \\(W\\) can stretch any vector, its <b>spectral norm</b>), the short one \\(\\sigma_2 = 0.366\\). These are the <b>singular values</b>. The Frobenius norm, \\(5.477\\), is \\(\\sqrt{\\sigma_1^2 + \\sigma_2^2}\\): the two norms of that post are both made of the same two numbers.",
      "\\(A = \\begin{bmatrix} 1 & 2 \\\\ 0.5 & 1 \\end{bmatrix}\\): the second column is exactly twice the first, so the two arrows point the same way and the whole plane is flattened onto a line. The determinant is 0, the second singular value is 0, and the matrix has <b>rank 1</b>. Many different points land on the same one, so nothing can undo this. Rank counts how many independent directions survive."
    ], function (i) {
      if (i === 0) to("id", { sv: 0, sq: 1 }); else if (i === 1) to("stretch", { sv: 0, sq: 1 }); else if (i === 2) to("rot", { sv: 0, sq: 1 }); else if (i === 3) to("shear", { sv: 0, sq: 1 }); else if (i === 4) to("w", { sv: 1, sq: 1 }); else to("flat", { sv: 1, sq: 1 });
    }, { hold: 7500 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 600 : 420; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, a = S.a, b = S.b, c = S.c, d = S.d, i, k;
      ctx.clearRect(0, 0, W, H0);
      var pw = wide ? W * 0.62 : W, ph = wide ? H0 : 400, R = 6.2, u = Math.min(pw / (2 * R), ph / (2 * R)), ox = pw / 2, oy = ph / 2 + 4; geo = { ox: ox, oy: oy, u: u, pw: pw, ph: ph };
      function P2(x, y) { return [ox + (a * x + b * y) * u, oy - (c * x + d * y) * u]; }
      ctx.save(); ctx.beginPath(); ctx.rect(2, 30, pw - 4, ph - 34); ctx.clip();
      ctx.strokeStyle = Fig.alpha(C.line, 0.55); ctx.lineWidth = 1;                       // the original grid, faint
      for (k = -6; k <= 6; k++) { ctx.beginPath(); ctx.moveTo(ox + k * u, oy - 6.2 * u); ctx.lineTo(ox + k * u, oy + 6.2 * u); ctx.moveTo(ox - 6.2 * u, oy - k * u); ctx.lineTo(ox + 6.2 * u, oy - k * u); ctx.stroke(); }
      ctx.strokeStyle = Fig.alpha(C.accent3, 0.55); ctx.lineWidth = 1.2;                    // the grid after the matrix: the image of the square from -3 to 3
      for (k = -3; k <= 3; k++) { var p0 = P2(k, -3), p1 = P2(k, 3), q0 = P2(-3, k), q1 = P2(3, k); ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); ctx.stroke(); }
      ctx.strokeStyle = C.line2; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(ox - 6.2 * u, oy); ctx.lineTo(ox + 6.2 * u, oy); ctx.moveTo(ox, oy - 6.2 * u); ctx.lineTo(ox, oy + 6.2 * u); ctx.stroke();
      var sq = [P2(0, 0), P2(1, 0), P2(1, 1), P2(0, 1)]; ctx.fillStyle = Fig.alpha(C.accent3, 0.22); ctx.strokeStyle = C.accent3; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sq[0][0], sq[0][1]); for (i = 1; i < 4; i++) ctx.lineTo(sq[i][0], sq[i][1]); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = C.muted; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.6; ctx.beginPath(); for (i = 0; i <= 120; i++) { var t = i / 120 * 2 * Math.PI, pp = P2(Math.cos(t), Math.sin(t)); if (i) ctx.lineTo(pp[0], pp[1]); else ctx.moveTo(pp[0], pp[1]); } ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
      var sv = svd2(a, b, c, d);
      if (S.sv > 0.01) {
        ctx.globalAlpha = Math.min(1, S.sv);
        [[sv.u1, sv.s1, C.accent2], [sv.u2, sv.s2, C.accent4]].forEach(function (z, k2) { if (z[1] < 0.02) return; var e1 = [ox + z[0][0] * z[1] * u, oy - z[0][1] * z[1] * u], e2 = [ox - z[0][0] * z[1] * u, oy + z[0][1] * z[1] * u]; ctx.strokeStyle = z[2]; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(e1[0], e1[1]); ctx.lineTo(e2[0], e2[1]); ctx.stroke(); ctx.fillStyle = z[2]; ctx.beginPath(); ctx.arc(e1[0], e1[1], 4.5, 0, 7); ctx.arc(e2[0], e2[1], 4.5, 0, 7); ctx.fill(); });
        ctx.globalAlpha = 1; ctx.lineWidth = 1;
      }
      var ti = P2(1, 0), tj = P2(0, 1); arrow(ctx, ox, oy, ti[0], ti[1], C.danger, 3.4); arrow(ctx, ox, oy, tj[0], tj[1], C.accent3, 3.4);
      ctx.fillStyle = C.danger; ctx.beginPath(); ctx.arc(ti[0], ti[1], 6, 0, 7); ctx.fill(); ctx.fillStyle = C.accent3; ctx.beginPath(); ctx.arc(tj[0], tj[1], 6, 0, 7); ctx.fill();
      ctx.restore();
      title(ctx, C, "where the matrix sends the plane", 14, 22);
      // numbers
      var tx = wide ? pw + 8 : 16, ty = wide ? 46 : ph + 14; ctx.textAlign = "left";
      ctx.fillStyle = C.text; ctx.font = "600 13px " + C.head; ctx.fillText("the matrix", tx, ty);
      var cw = 60; ctx.font = "15px " + C.mono;
      [[a, b], [c, d]].forEach(function (r, ri) { r.forEach(function (v, ci) { box(ctx, tx + ci * (cw + 4), ty + 10 + ri * 38, cw, 32, Fig.alpha(ci === 0 ? C.danger : C.accent3, 0.14), Fig.alpha(ci === 0 ? C.danger : C.accent3, 0.6)); ctx.fillStyle = C.text; ctx.textAlign = "center"; ctx.fillText(f2(v), tx + ci * (cw + 4) + cw / 2, ty + 10 + ri * 38 + 21); }); });
      ctx.textAlign = "left"; ctx.font = "11px " + C.mono; ctx.fillStyle = C.danger; ctx.fillText("column 1", tx, ty + 98); ctx.fillStyle = C.accent3; ctx.fillText("column 2", tx + cw + 4, ty + 98);
      var rank = sv.s1 < 0.005 ? 0 : sv.s2 < 0.005 ? 1 : 2, rows = [["determinant ad − bc", f2(sv.det)], ["area of the unit square →", f2(Math.abs(sv.det))], ["singular values σ₁, σ₂", f2(sv.s1) + ",  " + f2(sv.s2)], ["Frobenius √(σ₁² + σ₂²)", f2(sv.fro)], ["spectral norm σ₁", f2(sv.s1)], ["rank", String(rank)]];
      ctx.font = "12px " + C.mono; rows.forEach(function (r, k2) { var yy = ty + 122 + k2 * 21; ctx.fillStyle = C.muted; ctx.textAlign = "left"; ctx.fillText(r[0], tx, yy); ctx.fillStyle = C.text; ctx.font = "600 12.5px " + C.mono; ctx.textAlign = "right"; ctx.fillText(r[1], tx + (wide ? W - pw - 26 : W - 32), yy); ctx.font = "12px " + C.mono; });
      ro.textContent = "A = [[" + f2(a) + ", " + f2(b) + "], [" + f2(c) + ", " + f2(d) + "]] · determinant " + f2(sv.det) + " · singular values " + f2(sv.s1) + ", " + f2(sv.s2) + " · Frobenius " + f2(sv.fro) + ", spectral " + f2(sv.s1) + " · rank " + rank;
    }
    function at(e) { var rc = canvas.getBoundingClientRect(); return [e.clientX - rc.left, e.clientY - rc.top]; }
    canvas.addEventListener("pointerdown", function (e) {
      if (!geo) return; var p = at(e), ti = [geo.ox + S.a * geo.u, geo.oy - S.c * geo.u], tj = [geo.ox + S.b * geo.u, geo.oy - S.d * geo.u], di = Math.hypot(p[0] - ti[0], p[1] - ti[1]), dj = Math.hypot(p[0] - tj[0], p[1] - tj[1]);
      if (Math.min(di, dj) < 26) { drag = di <= dj ? "i" : "j"; if (tw) tw.cancel(); canvas.setPointerCapture(e.pointerId); }
    });
    canvas.addEventListener("pointermove", function (e) {
      if (!drag) return; var p = at(e), x = Math.max(-4, Math.min(4, Math.round(((p[0] - geo.ox) / geo.u) * 20) / 20)), y = Math.max(-4, Math.min(4, Math.round((-(p[1] - geo.oy) / geo.u) * 20) / 20));
      if (drag === "i") { S.a = x; S.c = y; } else { S.b = x; S.d = y; } S.sv = Math.max(S.sv, 0.0); sync(); draw();
    });
    canvas.addEventListener("pointerup", function () { drag = null; });
    canvas.style.touchAction = "none"; canvas.style.cursor = "grab";
    draw();
    return { redraw: draw };
  });

  /* ================================================================== 3. shapes: what can be multiplied, and what it costs */
  Fig.register("mx-shapes", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, tw = null, quiet = false, geo = null;
    var S = { m: 2, n: 3, n2: 3, p: 2, scale: 1, ci: 0, cj: 0, mode: 0, T: 4096 };
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "m" || n === "n" || n === "n2" || n === "p") { S[n] = Math.round(ctl.get(n)); S.mode = 0; S.ci = Math.min(S.ci, S.m - 1); S.cj = Math.min(S.cj, S.p - 1); draw(); }
      else if (n === "scale") { S.scale = ctl.get("scale"); draw(); }
    });
    function sync() { quiet = true; ["m", "n", "n2", "p"].forEach(function (k) { setRange(root, ctl, k, S[k]); }); setSeg(root, "scale", String(S.scale), ctl); quiet = false; }
    function set(o) { for (var k in o) S[k] = o[k]; S.ci = Math.min(S.ci, S.m - 1); S.cj = Math.min(S.cj, S.p - 1); sync(); draw(); }
    Fig.stepper(root, [
      "A matrix \\(A\\) with 2 rows and 3 columns, shape \\(2 \\times 3\\), times a matrix \\(B\\) of shape \\(3 \\times 2\\). Each entry of the answer \\(C\\) is a dot product: the highlighted entry is row 1 of \\(A\\) with column 1 of \\(B\\), \\(\\sum_k A_{1k} B_{k1}\\), which takes 3 multiplications and 3 additions. (Click any entry of \\(C\\) to see its row and column.)",
      "The rule is in the shapes: \\((m \\times n)(n \\times p) = (m \\times p)\\). The two <b>inner</b> numbers must be equal, because a row of \\(A\\) and a column of \\(B\\) must have the same length to take a dot product, and they disappear. The two <b>outer</b> numbers survive as the shape of the answer. Here \\((2 \\times 3)(3 \\times 2) = (2 \\times 2)\\).",
      "When the inner numbers differ, there is no answer, and libraries say so. \\(A\\) is \\(2 \\times 3\\) and \\(B\\) is \\(4 \\times 5\\): NumPy stops with \"<code>matmul: Input operand 1 has a mismatch in its core dimension 0 ... (size 4 is different from 3)</code>\". A shape error is the cheapest kind of bug: it is loud and early. Reading shapes first is how you read a formula.",
      "<b>Cost.</b> The answer has \\(m \\times p\\) entries and each takes \\(n\\) multiply-adds, so the product costs \\(m \\cdot n \\cdot p\\) multiply-adds, which is \\(2mnp\\) floating-point operations. For two \\(4{,}096 \\times 4{,}096\\) matrices that is \\(1.4 \\times 10^{11}\\) operations. The same matrix times a single vector (\\(p = 1\\)) costs \\(3.4 \\times 10^{7}\\): 4,096 times less.",
      "Double all three sizes and the cost grows \\(2^3 = 8\\) times: this is the cubic growth of the growth post. The chart is the cost of an \\(n \\times n\\) times \\(n \\times n\\) product, and of an \\(n \\times n\\) matrix times a vector, as \\(n\\) grows, on log axes, where cubic and quadratic are straight lines of slope 3 and 2.",
      "The same arithmetic in the attention formula: \\(Q K^\\top\\) has shapes \\((T \\times 64)(64 \\times T) = (T \\times T)\\) for \\(T\\) tokens and 64 numbers per token. The answer has \\(T^2\\) entries. At \\(T = 4{,}096\\) that is \\(1.7 \\times 10^7\\) entries and \\(2.1 \\times 10^9\\) operations. At \\(T = 32{,}768\\), 8 times longer, it is 64 times more: \\(1.07 \\times 10^9\\) entries and \\(1.4 \\times 10^{11}\\) operations. Long text is expensive because of the middle number \\(T\\) appearing twice."
    ], function (i) {
      if (i === 0) set({ m: 2, n: 3, n2: 3, p: 2, scale: 1, mode: 0, ci: 0, cj: 0 });
      else if (i === 1) set({ m: 2, n: 3, n2: 3, p: 2, scale: 1, mode: 0 });
      else if (i === 2) set({ m: 2, n: 3, n2: 4, p: 5, scale: 1, mode: 0 });
      else if (i === 3) set({ m: 4, n: 4, n2: 4, p: 4, scale: 1024, mode: 0 });
      else if (i === 4) set({ m: 4, n: 4, n2: 4, p: 4, scale: 1, mode: 1 });
      else set({ m: 4, n: 3, n2: 3, p: 4, scale: 1, mode: 2 });
    }, { hold: 8000 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 640 : 385; }, function () { draw(); });
    function grid(ctx, C, x, y, rows, cols, cs, fill, hiRow, hiCol, hiCell, label) {
      var i, j, shown = Math.min(rows, 12), shownC = Math.min(cols, 12);
      for (i = 0; i < shown; i++) for (j = 0; j < shownC; j++) {
        var hot = (hiRow === i) || (hiCol === j) || (hiCell && hiCell[0] === i && hiCell[1] === j);
        ctx.fillStyle = hot ? Fig.alpha(fill, hiCell && hiCell[0] === i && hiCell[1] === j ? 0.9 : 0.5) : Fig.alpha(fill, 0.12); ctx.fillRect(x + j * cs, y + i * cs, cs - 2, cs - 2);
      }
      ctx.fillStyle = C.text2; ctx.font = "12px " + C.mono; ctx.textAlign = "center"; ctx.fillText(label + ": " + rows + " × " + cols, x + shownC * cs / 2, y + shown * cs + 16);
    }
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, j;
      ctx.clearRect(0, 0, W, H0);
      var m = S.m, n = S.n, n2 = S.n2, p = S.p, ok = n === n2;
      title(ctx, C, S.mode === 2 ? "the shapes of the attention scores" : S.mode === 1 ? "cost against size" : "multiplying two matrices: A × B = C", 14, 22);
      if (S.mode === 1) {                                   // log-log cost chart
        var pb = { x: 70, y: 52, w: W - 100, h: H0 - 160 }, xl = [1, 5], yl = [0, 15];            // log10 n from 1 to 5 (10 to 100,000); log10 flops 0 to 15
        ctx.strokeStyle = Fig.alpha(C.line, 0.7); ctx.fillStyle = C.muted; ctx.font = "10.5px " + C.mono; ctx.textAlign = "right";
        [0, 3, 6, 9, 12, 15].forEach(function (v) { var yy = pb.y + pb.h - (v - yl[0]) / (yl[1] - yl[0]) * pb.h; ctx.beginPath(); ctx.moveTo(pb.x, yy); ctx.lineTo(pb.x + pb.w, yy); ctx.stroke(); ctx.fillText("1e" + v, pb.x - 6, yy + 4); });
        ctx.textAlign = "center"; [1, 2, 3, 4, 5].forEach(function (v) { var xx = pb.x + (v - xl[0]) / (xl[1] - xl[0]) * pb.w; ctx.beginPath(); ctx.moveTo(xx, pb.y); ctx.lineTo(xx, pb.y + pb.h); ctx.stroke(); ctx.fillText(big(Math.pow(10, v)), xx, pb.y + pb.h + 16); });
        ctx.fillStyle = C.text2; ctx.font = "11.5px " + C.body; ctx.fillText("n  (the matrices are n × n)", pb.x + pb.w / 2, pb.y + pb.h + 34);
        function X(v) { return pb.x + (Math.log10(v) - xl[0]) / (xl[1] - xl[0]) * pb.w; } function Y(f) { return pb.y + pb.h - (Math.log10(f) - yl[0]) / (yl[1] - yl[0]) * pb.h; }
        [[function (v) { return 2 * v * v * v; }, C.accent3, "matrix × matrix: 2n³"], [function (v) { return 2 * v * v; }, C.accent2, "matrix × vector: 2n²"]].forEach(function (g, gi) {
          ctx.strokeStyle = g[1]; ctx.lineWidth = 2.6; ctx.beginPath(); for (i = 0; i <= 60; i++) { var v = Math.pow(10, 1 + 4 * i / 60); if (i) ctx.lineTo(X(v), Y(g[0](v))); else ctx.moveTo(X(v), Y(g[0](v))); } ctx.stroke(); ctx.lineWidth = 1;
          ctx.fillStyle = g[1]; ctx.font = "600 12px " + C.mono; ctx.textAlign = "left"; ctx.fillText(g[2], pb.x + 12, pb.y + 18 + gi * 18);
        });
        var nn = 4096; ctx.fillStyle = C.danger; [2 * nn * nn * nn, 2 * nn * nn].forEach(function (f) { ctx.beginPath(); ctx.arc(X(nn), Y(f), 6, 0, 7); ctx.fill(); });
        ctx.font = "12px " + C.mono; ctx.textAlign = "left"; ctx.fillText("n = 4,096: " + big(2 * nn * nn * nn) + " operations", X(nn) + 12, Y(2 * nn * nn * nn) + 4); ctx.fillText("n = 4,096: " + big(2 * nn * nn) + " operations", X(nn) - (wide ? 20 : 0), Y(2 * nn * nn) + 22);
        ctx.fillStyle = C.text2; ctx.fillText("doubling n multiplies the cost by 8 (matrix × matrix) or by 4 (matrix × vector)", 16, H0 - 16);
        ro.textContent = "cost of n × n times n × n: 2n³ operations, so 4,096 gives " + big(2 * nn * nn * nn) + "; times a vector: 2n², so " + big(2 * nn * nn); return;
      }
      if (S.mode === 2) {                                   // attention shapes, drawn to scale: the 64-wide sides are slivers
        var bigS = wide ? Math.min(200, (W * 0.6 - 90) / 2) : Math.min(140, (W - 116) / 2), unit = bigS / 8, yb = 54;
        [4096, 32768].forEach(function (T, k) {
          var side = unit * (k === 0 ? 1 : 8), th = 3, x0, y0, ty, kx, sx, L = 17;
          if (wide) { x0 = k === 0 ? 20 : W - (th + 2 * side + 80) - 20; y0 = yb + bigS - side; ty = yb + bigS + 30; }
          else { y0 = k === 0 ? yb : yb + unit + 24 + 6 * L + 20; x0 = 20; ty = y0 + side + 24; }
          ctx.fillStyle = Fig.alpha(C.accent3, 0.75); ctx.fillRect(x0, y0, th, side);
          ctx.fillStyle = C.text2; ctx.font = "600 16px " + C.head; ctx.textAlign = "center"; ctx.fillText("×", x0 + th + 20, y0 + side / 2 + 5);
          kx = x0 + th + 40; ctx.fillStyle = Fig.alpha(C.accent2, 0.75); ctx.fillRect(kx, y0 + side - th, side, th);
          ctx.fillStyle = C.text2; ctx.fillText("=", kx + side + 20, y0 + side / 2 + 5);
          sx = kx + side + 40; ctx.fillStyle = Fig.alpha(C.danger, 0.3); ctx.fillRect(sx, y0, side, side); ctx.strokeStyle = C.danger; ctx.strokeRect(sx + 0.5, y0 + 0.5, side - 1, side - 1);
          ctx.textAlign = "left"; ctx.font = "12.5px " + C.mono;
          ctx.fillStyle = C.text; ctx.fillText("T = " + big(T), x0, ty);
          var qs = "Q " + big(T) + " × 64"; ctx.fillStyle = C.accent3; ctx.fillText(qs, x0, ty + L); ctx.fillStyle = C.accent2; ctx.fillText("   Kᵀ 64 × " + big(T), x0 + ctx.measureText(qs).width, ty + L);
          ctx.fillStyle = C.danger; ctx.fillText("scores " + big(T) + " × " + big(T), x0, ty + 2 * L); ctx.fillText("entries " + big(T * T), x0, ty + 3 * L);
          ctx.fillStyle = C.text; ctx.fillText("operations " + big(2 * T * T * 64), x0, ty + 4 * L);
          if (k === 1) { ctx.fillStyle = C.danger; ctx.font = "600 12.5px " + C.mono; ctx.fillText("8× longer text → 64× the scores", wide ? 20 : x0, wide ? yb + 30 : ty + 5 * L); }
        });
        ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.textAlign = "left"; ctx.fillText("drawn to scale; the sides of 64 are drawn 3 px thick", 14, H0 - 10);
        ro.textContent = "T = 4,096: " + big(4096 * 4096) + " entries, " + big(2 * 4096 * 4096 * 64) + " operations · T = 32,768: " + big(32768 * 32768) + " entries, " + big(2 * 32768 * 32768 * 64) + " operations · ratio 64"; return;
      }
      // the three matrices
      var cs = Math.max(12, Math.min(wide ? 30 : 22, (wide ? W * 0.9 : W - 30) / (Math.min(n, 12) + Math.min(n2, 12) + Math.min(p, 12) + 7))), oy2 = 64, gx = 22, bx = gx + Math.min(n, 12) * cs + (wide ? 56 : 38), cx = bx + Math.min(p, 12) * cs + (wide ? 56 : 38);
      grid(ctx, C, gx, oy2, m, n, cs, C.accent3, S.ci, -1, null, "A"); grid(ctx, C, bx, oy2, n2, p, cs, ok ? C.accent2 : C.danger, -1, S.cj, null, "B");
      ctx.fillStyle = C.text2; ctx.font = "600 20px " + C.head; ctx.textAlign = "center"; ctx.fillText("×", gx + Math.min(n, 12) * cs + (wide ? 28 : 19), oy2 + 14); ctx.fillText("=", bx + Math.min(p, 12) * cs + (wide ? 28 : 19), oy2 + 14);
      if (ok) {
        var i0 = Math.min(S.ci, m - 1), j0 = Math.min(S.cj, p - 1);
        grid(ctx, C, cx, oy2, m, p, cs, C.accent, -1, -1, [i0, j0], "C");
        geo = { cx: cx, cy: oy2, cs: cs, m: Math.min(m, 12), p: Math.min(p, 12) };
        // re-draw A's highlighted row and B's column so that the dot product is visible
        ctx.strokeStyle = C.accent3; ctx.lineWidth = 2; ctx.strokeRect(gx - 1, oy2 + i0 * cs - 1, Math.min(n, 12) * cs, cs); ctx.strokeStyle = C.accent2; ctx.strokeRect(bx + j0 * cs - 1, oy2 - 1, cs, Math.min(n2, 12) * cs); ctx.lineWidth = 1;
      } else {
        geo = null; ctx.fillStyle = Fig.alpha(C.danger, 0.1); ctx.fillRect(cx, oy2, Math.max(60, cs * 4), cs * 4); ctx.fillStyle = C.danger; ctx.font = "600 26px " + C.head; ctx.textAlign = "center"; ctx.fillText("?", cx + Math.max(60, cs * 4) / 2, oy2 + cs * 2 + 9);
      }
      var ty2 = oy2 + Math.min(Math.max(m, n2), 12) * cs + 52; ctx.textAlign = "left"; ctx.font = "13px " + C.mono;
      var s = S.scale, M = m * s, N = n * s, P = p * s;
      if (!ok) {
        ctx.fillStyle = C.danger; ctx.font = "600 13px " + C.mono; ctx.fillText("shapes (" + m + " × " + n + ") and (" + n2 + " × " + p + "): the inner numbers " + n + " and " + n2 + " differ, so there is no product.", 22, ty2); ctx.fillStyle = C.text2; ctx.font = "12px " + C.mono;
        ctx.fillText("NumPy: ValueError: matmul: Input operand 1 has a mismatch in its core dimension 0,", 22, ty2 + 24); ctx.fillText("with gufunc signature (n?,k),(k,m?)->(n?,m?) (size " + n2 + " is different from " + n + ")", 22, ty2 + 42);
        ro.textContent = "A is " + m + " × " + n + ", B is " + n2 + " × " + p + ": the inner numbers " + n + " and " + n2 + " differ; matmul raises a ValueError"; return;
      }
      ctx.fillStyle = C.text; ctx.fillText("shape: (" + big(M) + " × " + big(N) + ") (" + big(N) + " × " + big(P) + ") = (" + big(M) + " × " + big(P) + ")" + (s > 1 ? "   (drawn small)" : ""), 22, ty2);
      ctx.fillStyle = C.text2; ctx.font = "12.5px " + C.mono; ctx.fillText("C[" + (Math.min(S.ci, m - 1) + 1) + "," + (Math.min(S.cj, p - 1) + 1) + "] = sum over k of A[" + (Math.min(S.ci, m - 1) + 1) + ",k] × B[k," + (Math.min(S.cj, p - 1) + 1) + "]: " + big(N) + " multiply-adds", 22, ty2 + 22);
      ctx.fillStyle = C.text; ctx.fillText("multiply-adds: m·n·p = " + big(M * N * P) + "   operations: 2mnp = " + big(2 * M * N * P) + (s > 1 ? "   (sizes × " + s + ")" : ""), 22, ty2 + 44);
      ro.textContent = "A is " + big(M) + " × " + big(N) + ", B is " + big(N) + " × " + big(P) + ", C is " + big(M) + " × " + big(P) + " · multiply-adds " + big(M * N * P) + " · operations " + big(2 * M * N * P);
    }
    canvas.addEventListener("pointerdown", function (e) {
      if (!geo || S.mode !== 0) return; var rc = canvas.getBoundingClientRect(), x = e.clientX - rc.left - geo.cx, y = e.clientY - rc.top - geo.cy, j = Math.floor(x / geo.cs), i = Math.floor(y / geo.cs);
      if (i >= 0 && i < geo.m && j >= 0 && j < geo.p) { S.ci = i; S.cj = j; draw(); }
    });
    canvas.style.cursor = "pointer";
    draw();
    return { redraw: draw };
  });

  /* ================================================================== 4. broadcasting */
  function parseShape(txt) { var t = String(txt).replace(/[()\[\]\s]/g, ""); if (t === "") return []; var out = t.split(",").filter(function (z) { return z !== ""; }).map(function (z) { return parseInt(z, 10); }); return out.some(function (v) { return !(v >= 1 && v <= 64); }) ? null : out.slice(0, 4); }
  function bshape(A, B) {
    var n = Math.max(A.length, B.length), res = [], ok = true, cells = [], k;
    for (k = 0; k < n; k++) {
      var a = A[A.length - n + k], b = B[B.length - n + k], st;       // aligned from the right; undefined means the axis is missing
      var av = a === undefined ? 1 : a, bv = b === undefined ? 1 : b, r;
      if (av === bv) { r = av; st = "same"; } else if (av === 1) { r = bv; st = "stretchA"; } else if (bv === 1) { r = av; st = "stretchB"; } else { r = null; st = "bad"; ok = false; }
      res.push(r); cells.push({ a: a, b: b, r: r, st: st });
    }
    return { ok: ok, shape: res, cells: cells };
  }
  Fig.register("mx-broadcast", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), ia = root.querySelector("input.ba"), ib = root.querySelector("input.bb"), cv = null, note = "";
    var CASES = [["4,3", "3", "A table (4 rows, 3 columns) plus a vector of 3: the vector is added to every row. This is a <b>bias</b> added to a table of scores. The shapes are written right-aligned, and the rule is checked one axis at a time from the right: equal sizes match, a size of 1 can stretch to any size, and an axis that one shape lacks counts as 1. Here \\(3 = 3\\), and the missing axis of \\(B\\) stretches to 4. The result is \\((4, 3)\\)."],
      ["4,1", "1,3", "Both stretch. A column of 4 plus a row of 3 gives a table of \\(4 \\times 3\\) where entry \\((i, j)\\) is \\(a_i + b_j\\): an <b>outer sum</b>. This is how a table of every pair is built without a loop, and how a table of differences between all pairs of positions is made."],
      ["3", "3,1", "<b>The silent trap.</b> A vector of 3 plus a column of shape \\((3, 1)\\). It looks like adding two lists of 3 numbers, and it is not: the result is a \\(3 \\times 3\\) table, with no error and no warning. If you meant an elementwise sum, the program carries on with nine numbers where it should have three, and everything downstream is wrong in a quiet way. Print the shapes."],
      ["3,4", "3", "Shapes that do not fit. Right-aligned, the last axes are \\(4\\) and \\(3\\): different, and neither is 1. NumPy stops with \"<code>operands could not be broadcast together with shapes (3,4) (3,)</code>\". The fix is not to try another call but to decide which axis the 3 belongs to: for a vector indexed by the rows, give it shape \\((3, 1)\\)."],
      ["8,5,4", "4", "Three axes. A batch of 8 tables of \\(5 \\times 4\\) numbers plus a vector of 4: the vector is added to every row of every table. The extra leading axes of \\(A\\) cost nothing, because broadcasting only ever compares from the right. This is what a bias does to a whole batch."],
      ["2,1,5", "3,5", "Stretching in several places at once: \\((2, 1, 5)\\) and \\((3, 5)\\) give \\((2, 3, 5)\\). The 1 in \\(A\\) stretches to 3, the missing leading axis in \\(B\\) stretches to 2, and the 5s match. When a result is a surprise, align the shapes on the right by hand."]];
    var cur = 0;
    var ctl = Fig.bind(root, function () { });
    function setCase(k) { cur = k; ia.value = CASES[k][0]; ib.value = CASES[k][1]; draw(); }
    ia.addEventListener("input", draw); ib.addEventListener("input", draw);
    Fig.stepper(root, CASES.map(function (c) { return c[2]; }), function (i) { setCase(i); }, { hold: 9000 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 560 : 400; }, function () { draw(); });
    function draw() {
      if (!cv || cv.w < 50) return;
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, i, j, A = parseShape(ia.value), B = parseShape(ib.value);
      ctx.clearRect(0, 0, W, H0);
      title(ctx, C, "shapes, aligned on the right", 14, 22);
      if (!A || !B) { ctx.fillStyle = C.muted; ctx.font = "13px " + C.mono; ctx.fillText("type shapes such as 4,3 or 8,5,4 (sizes 1 to 64, up to 4 axes)", 16, 56); ro.textContent = ""; return; }
      var r = bshape(A, B), n = r.cells.length, cw = wide ? 78 : 48, x0 = wide ? 168 : 116, y0 = 46, rh = 40, COLR = { same: C.accent, stretchA: C.accent2, stretchB: C.accent2, bad: C.danger };
      var sp = wide ? ", " : ",";
      ctx.font = "600 " + (wide ? 13 : 11.5) + "px " + C.mono; ctx.textAlign = "right"; ctx.fillStyle = C.accent3; ctx.fillText("A " + (A.length ? "(" + A.join(sp) + ")" : "()"), x0 - 12, y0 + 24); ctx.fillStyle = C.accent4; ctx.fillText("B " + (B.length ? "(" + B.join(sp) + ")" : "()"), x0 - 12, y0 + rh + 24); ctx.fillStyle = r.ok ? C.text : C.danger; ctx.fillText(r.ok ? "result (" + r.shape.join(sp) + ")" : "result", x0 - 12, y0 + 2 * rh + 24);
      for (j = 0; j < n; j++) {
        var cell = r.cells[j], x = x0 + j * (cw + 6), col = COLR[cell.st];
        [[cell.a, 0, C.accent3], [cell.b, 1, C.accent4]].forEach(function (z) { var yy = y0 + z[1] * rh; if (z[0] === undefined) { ctx.setLineDash([4, 4]); ctx.strokeStyle = C.line2; ctx.strokeRect(x + 0.5, yy + 4.5, cw - 1, rh - 10); ctx.setLineDash([]); ctx.fillStyle = C.muted; ctx.font = "12px " + C.mono; ctx.textAlign = "center"; ctx.font = (wide ? 12 : 10.5) + "px " + C.mono; ctx.fillText("missing", x + cw / 2, yy + 24); } else { box(ctx, x, yy + 4, cw, rh - 8, Fig.alpha(z[2], 0.16), Fig.alpha(z[2], 0.7)); ctx.fillStyle = C.text; ctx.font = "600 15px " + C.mono; ctx.textAlign = "center"; ctx.fillText(String(z[0]), x + cw / 2, yy + 25); } });
        box(ctx, x, y0 + 2 * rh + 4, cw, rh - 8, Fig.alpha(col, 0.22), col, 1.5); ctx.fillStyle = C.text; ctx.font = "600 15px " + C.mono; ctx.textAlign = "center"; ctx.fillText(cell.r === null ? "✗" : String(cell.r), x + cw / 2, y0 + 2 * rh + 25);
        ctx.fillStyle = col; ctx.font = "11px " + C.mono; ctx.fillText(cell.st === "same" ? "equal" : cell.st === "bad" ? "mismatch" : "1 → " + cell.r, x + cw / 2, y0 + 3 * rh + 14);
      }
      var vy = y0 + 3 * rh + 40; ctx.textAlign = "left"; ctx.font = "600 13px " + C.mono;
      if (!r.ok) { ctx.fillStyle = C.danger; var sa = "(" + A.join(",") + (A.length === 1 ? "," : "") + ") (" + B.join(",") + (B.length === 1 ? "," : "") + ")"; if (wide) ctx.fillText("ValueError: operands could not be broadcast together with shapes " + sa, 16, vy); else { ctx.font = "600 12px " + C.mono; ctx.fillText("ValueError: operands could not be", 16, vy); ctx.fillText("broadcast together with shapes " + sa, 16, vy + 18); } ro.textContent = "shapes (" + A.join(", ") + ") and (" + B.join(", ") + "): cannot be broadcast"; return; }
      ctx.fillStyle = C.text2; ctx.fillText((wide ? "the result has shape (" : "result: shape (") + r.shape.join(", ") + (wide ? ") with " : "), ") + big(r.shape.reduce(function (p, q) { return p * q; }, 1)) + " entries", 16, vy);
      // a picture of the stretched copies for results with up to two axes
      var R = r.shape, gy = vy + 22;
      if (R.length >= 1 && R.length <= 2) {
        var rr = R.length === 2 ? R[0] : 1, cc = R[R.length - 1], cs2 = Math.max(8, Math.min(26, Math.floor(Math.min((W - 60) / (2 * cc + 4), (H0 - gy - 70) / rr)))), gxB = 18 + Math.max(cc * cs2 + 36, 104);
        [[A, C.accent3, "A stretched", 18], [B, C.accent4, "B stretched", gxB]].forEach(function (z) {
          var sh = z[0], sr = sh.length >= 2 ? sh[sh.length - 2] : 1, sc = sh.length >= 1 ? sh[sh.length - 1] : 1, gx = z[3];
          for (i = 0; i < rr; i++) for (j = 0; j < cc; j++) { var orig = (sr === 1 ? i === 0 : true) && (sc === 1 ? j === 0 : true); ctx.fillStyle = Fig.alpha(z[1], orig ? 0.8 : 0.22); ctx.fillRect(gx + j * cs2, gy + 16 + i * cs2, cs2 - 2, cs2 - 2); }
          ctx.fillStyle = z[1]; ctx.font = "11px " + C.mono; ctx.textAlign = "left"; ctx.fillText(z[2], gx, gy + 8);
        });
        ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.textAlign = "left"; ctx.fillText(wide ? "solid cells are the original numbers, faint cells are copies" : "solid: original numbers, faint: copies", 18, gy + 16 + rr * cs2 + 18);
      }
      ro.textContent = "A (" + A.join(", ") + ") + B (" + B.join(", ") + ") → (" + r.shape.join(", ") + ")";
    }
    setCase(0);
    return { redraw: draw };
  });

  /* ================================================================== 5. the SVD of the real bigram tables */
  function loadSvd() {
    if (!cache.svd) cache.svd = fetch("/assets/data/svd-bigram.json").then(function (r) { if (!r.ok) throw new Error("svd-bigram.json " + r.status); return r.json(); });
    return cache.svd;
  }
  Fig.register("mx-svd", function (root) {
    var canvas = root.querySelector("canvas"), ro = root.querySelector(".readout"), cv = null, D = null, quiet = false;
    var S = { corpus: "names", k: 3, view: "table" };
    var ctl = Fig.bind(root, function (n) {
      if (quiet) return;
      if (n === "k") { S.k = Math.round(ctl.get("k")); draw(); } else if (n === "corpus") { S.corpus = ctl.get("corpus"); fixK(); draw(); } else if (n === "view") { S.view = ctl.get("view"); draw(); }
    });
    function T() { return D[S.corpus]; }
    function fixK() { var V = T().chars.length; var el = root.querySelector('input[data-param="k"]'); el.max = String(V); S.k = Math.min(S.k, V); quiet = true; setRange(root, ctl, "k", S.k); quiet = false; }
    function setAll(o) { for (var q in o) S[q] = o[q]; quiet = true; setSeg(root, "corpus", S.corpus, ctl); setSeg(root, "view", S.view, ctl); fixK(); quiet = false; draw(); }
    function ready(fn) { if (D) fn(); else loadSvd().then(function (d) { D = d; fn(); }).catch(function (e) { failed(root, e); }); }
    Fig.stepper(root, [
      "The table of counts from the first posts is a matrix: 27 rows (the letter before) and 27 columns (the letter after), 228,146 transitions in all, drawn here as a heat map of the 32,033 names. The <b>singular value decomposition</b> writes <i>any</i> matrix as a sum of simple pieces, each the outer product of a column \\(u_i\\) and a row \\(v_i^\\top\\) scaled by a number \\(\\sigma_i\\): \\(A = \\sigma_1 u_1 v_1^\\top + \\sigma_2 u_2 v_2^\\top + \\dots\\), largest piece first. The bars on the right are the \\(\\sigma_i\\).",
      "The first piece alone, rank 1. It captures 67.5% of the table's total squared size (the \\(\\sigma_i^2\\) add up to the squared Frobenius norm), and its relative error is 0.570. Its two vectors track <b>how common each letter is</b>: the column of the piece correlates 0.94 with how often a letter is the first of a pair, and the row 0.95 with how often it is the second. Its loss is 4.11 bits per letter, worse than the 4.07 of a model that ignores the previous letter altogether, because one piece cannot say anything about which letter follows which.",
      "Three pieces: 92.2% of the squared size, relative error 0.280, 3.95 bits per letter. The bigram model's own loss is 3.54 bits. The second piece, for example, sets <i>a</i>, <i>e</i> and <i>o</i> against the end of a name and the letters <i>l</i>, <i>r</i> and <i>m</i>: structure found from counts alone.",
      "Ten pieces store the table with 550 numbers instead of 729 and are accurate to within 4.7%. The loss is 3.61 bits, against 3.54 for the table. Notice what the theorem promises and what it does not: the Eckart-Young-Mirsky theorem says no other rank-10 matrix is closer to the table in total squared error. It says nothing about log loss, and the loss does not fall steadily: rank 5 (3.87 bits) is worse than rank 4 (3.84).",
      "The rows of the table as points: each letter at the coordinates \\((\\sigma_1 u_{i1}, \\sigma_2 u_{i2})\\) of its first two directions. Letters that are used alike land near each other: <i>a</i> and <i>e</i> are far out to the right and upwards, <i>i</i>, <i>n</i> and <i>u</i> sit on the axis, and the end of the name and the common consonants <i>l</i>, <i>r</i> are below it. The direction is not a clean vowel detector (<i>i</i> and <i>u</i> are not where <i>a</i> and <i>e</i> are), and it was found from counts alone.",
      "The same table for the Kannada characters, \\(64 \\times 64\\) with rank 58. Ten pieces leave an error of 0.148 and store 1,290 numbers instead of 4,096, about a third; the bits per letter are 3.99, against 3.68 for the full table. A bigger table saves more for the same number of pieces, which is why the rank of a matrix is a measure of how much it can be compressed."
    ], function (i) {
      if (i === 0) setAll({ corpus: "names", k: 27, view: "table" }); else if (i === 1) setAll({ corpus: "names", k: 1, view: "table" }); else if (i === 2) setAll({ corpus: "names", k: 3, view: "table" }); else if (i === 3) setAll({ corpus: "names", k: 10, view: "table" }); else if (i === 4) setAll({ corpus: "names", k: 2, view: "letters" }); else setAll({ corpus: "kannada", k: 10, view: "table" });
    }, { hold: 9000 });
    cv = Fig.canvas(canvas, function (w) { return w < 700 ? 880 : 370; }, function () { draw(); });
    function recon(k) {
      var d = T(), V = d.chars.length, R = [], i, j, t;
      for (i = 0; i < V; i++) { R.push(new Float64Array(V)); for (t = 0; t < k; t++) { var f = d.S[t] * d.U[i][t]; for (j = 0; j < V; j++) R[i][j] += f * d.Vt[t][j]; } }
      return R;
    }
    function heat(ctx, C, x, y, cs, M, lab, signed, mx) {
      var V = M.length, i, j, v;
      for (i = 0; i < V; i++) for (j = 0; j < V; j++) {
        v = M[i][j]; var t = Math.sqrt(Math.min(1, Math.abs(v) / mx));
        ctx.fillStyle = v < 0 && signed ? Fig.alpha(C.danger, 0.12 + 0.88 * t) : Fig.alpha(C.accent3, 0.05 + 0.95 * t); ctx.fillRect(x + j * cs, y + i * cs, cs, cs);
      }
      ctx.strokeStyle = C.line2; ctx.strokeRect(x - 0.5, y - 0.5, V * cs + 1, V * cs + 1); ctx.fillStyle = C.text2; ctx.font = "600 12.5px " + C.head; ctx.textAlign = "left"; ctx.fillText(lab, x, y - 8);
    }
    function draw() {
      if (!cv || cv.w < 50) return; if (!D) { ready(draw); return; }
      var C = Fig.colors(), ctx = cv.ctx, W = cv.w, H0 = cv.h, wide = W >= 700, d = T(), V = d.chars.length, k = S.k, i, j;
      ctx.clearRect(0, 0, W, H0);
      var tot = d.S.reduce(function (a, s) { return a + s * s; }, 0), cum = 0; for (i = 0; i < k; i++) cum += d.S[i] * d.S[i];
      var mx = Math.max.apply(null, d.N.map(function (r) { return Math.max.apply(null, r); }));
      var panelW = wide ? (W - 80) / 3 : W - 40, cs = Math.max(2, Math.floor(Math.min(panelW, wide ? 250 : 300) / V)), side = V * cs, y0 = 56;
      if (S.view === "table") {
        var R = recon(k), mr = mx;
        heat(ctx, C, 20, y0, cs, d.N, "the table: " + V + " × " + V + " counts", false, mx);
        var x2 = wide ? 20 + side + 36 : 20, y2 = wide ? y0 : y0 + side + 52; heat(ctx, C, x2, y2, cs, R, "rank " + k + " approximation", true, mr);
        // singular values
        var bx = wide ? x2 + side + 40 : 20, by = wide ? y0 : y2 + side + 52, bw = wide ? W - bx - 24 : W - 40, bh = wide ? side : 140, nb = Math.min(V, 20), bwid = bw / nb;
        ctx.fillStyle = C.text2; ctx.font = "600 12.5px " + C.head; ctx.textAlign = "left"; ctx.fillText("singular values σ (1 to " + nb + ")", bx, by - 8);
        for (i = 0; i < nb; i++) { var h = bh * d.S[i] / d.S[0]; ctx.fillStyle = Fig.alpha(i < k ? C.accent : C.muted, i < k ? 0.9 : 0.35); ctx.fillRect(bx + i * bwid + 1, by + bh - h, Math.max(1, bwid - 2), h); }
        ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.textAlign = "right"; ctx.fillText(Math.round(d.S[0]).toLocaleString("en-US"), bx + bw, by + 4); ctx.textAlign = "left"; ctx.fillText("σ₁ = " + Math.round(d.S[0]).toLocaleString("en-US") + (nb > 1 ? ",  σ₂ = " + Math.round(d.S[1]).toLocaleString("en-US") + ",  σ₃ = " + Math.round(d.S[2]).toLocaleString("en-US") : ""), bx, by + bh + 16);
        var ty = Math.max(y0 + side, wide ? y0 + side : by + bh + 16) + 38; ctx.font = "12.5px " + C.mono; ctx.fillStyle = C.text;
        ctx.fillText("rank k = " + k + " of " + V + ":  share of the squared size " + (100 * cum / tot).toFixed(1) + "%   relative error " + d.err_k[k - 1].toFixed(3), 20, ty);
        ctx.fillText("numbers stored: " + big(k * (2 * V + 1)) + " (u, v and σ) instead of " + big(V * V), 20, ty + 20);
        ctx.fillStyle = C.accent; ctx.fillText("bits per symbol of the rank-" + k + " model: " + d.bits_k[k - 1].toFixed(3) + "   (full table " + d.bits_full.toFixed(3) + ", ignoring the previous symbol " + d.bits_unigram.toFixed(3) + ")", 20, ty + 40);
        ro.textContent = (S.corpus === "names" ? "English names" : "Kannada words") + " · rank " + k + " of " + V + " · share of squared size " + (100 * cum / tot).toFixed(2) + "% · relative error " + d.err_k[k - 1].toFixed(4) + " · " + d.bits_k[k - 1].toFixed(3) + " bits per symbol (table " + d.bits_full.toFixed(3) + ", unigram " + d.bits_unigram.toFixed(3) + ")";
      } else {
        var px = 56, py = 52, pw2 = W - 90, ph2 = H0 - 120, pts = [], mxx = 0, mxy = 0;
        for (i = 1; i < V; i++) { var X = d.U[i][0] * d.S[0], Yv = d.U[i][1] * d.S[1]; pts.push([X, Yv, d.chars[i]]); }
        var X0 = d.U[0][0] * d.S[0], Y0 = d.U[0][1] * d.S[1]; pts.push([X0, Y0, "end"]);
        pts.forEach(function (p) { mxx = Math.max(mxx, Math.abs(p[0])); mxy = Math.max(mxy, Math.abs(p[1])); });
        var xl = [-mxx * 0.05, mxx * 1.12], yl = [-mxy * 1.15, mxy * 1.15];
        function PX(v) { return px + (v - xl[0]) / (xl[1] - xl[0]) * pw2; } function PY(v) { return py + ph2 - (v - yl[0]) / (yl[1] - yl[0]) * ph2; }
        ctx.strokeStyle = C.line2; ctx.beginPath(); ctx.moveTo(px, PY(0)); ctx.lineTo(px + pw2, PY(0)); ctx.moveTo(PX(0), py); ctx.lineTo(PX(0), py + ph2); ctx.stroke();
        ctx.fillStyle = C.text2; ctx.font = "600 12.5px " + C.head; ctx.textAlign = "left"; ctx.fillText("each symbol at (σ₁ u₁, σ₂ u₂): its first two directions", px, py - 14);
        ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.textAlign = "center"; ctx.fillText("first direction (how common the symbol is)", px + pw2 / 2, py + ph2 + 22); ctx.save(); ctx.translate(16, py + ph2 / 2); ctx.rotate(-Math.PI / 2); ctx.fillText("second direction", 0, 0); ctx.restore();
        var vow = "aeiou";
        var placed = [], order = pts.slice().sort(function (p, q) { var vp = S.corpus === "names" && vow.indexOf(p[2]) >= 0 ? 1 : 0, vq = S.corpus === "names" && vow.indexOf(q[2]) >= 0 ? 1 : 0; return vq - vp || Math.hypot(q[0], q[1]) - Math.hypot(p[0], p[1]); }), hidden = 0;
        order.forEach(function (p) {
          var isV = S.corpus === "names" && vow.indexOf(p[2]) >= 0, cx = PX(p[0]), cy = PY(p[1]); ctx.fillStyle = isV ? C.danger : C.accent3; ctx.beginPath(); ctx.arc(cx, cy, isV ? 6 : 4.5, 0, 7); ctx.fill();
          ctx.font = (isV ? "700 15px " : "13px ") + C.body; var tw2 = ctx.measureText(p[2]).width, bx = cx + 8, by = cy - 9, hit = placed.some(function (r) { return bx < r[0] + r[2] && bx + tw2 > r[0] && by < r[1] + r[3] && by + 14 > r[1]; });
          if (hit) { hidden++; return; } placed.push([bx, by, tw2, 14]); ctx.fillStyle = C.text; ctx.textAlign = "left"; ctx.fillText(p[2], bx, cy + 4);
        });
        ctx.fillStyle = C.muted; ctx.font = "11.5px " + C.mono; ctx.textAlign = "left"; ctx.fillText((S.corpus === "names" ? "red: the five vowels; \"end\" is the start and end of a name" : "\"end\" is the start and end of a word") + (hidden ? "; " + hidden + " labels left out where they would overlap" : ""), px, H0 - 22);
        ro.textContent = "symbols placed by their first two singular directions · " + (S.corpus === "names" ? "English names" : "Kannada words") + " · " + pts.map(function (p) { return p[2] + " (" + Math.round(p[0]) + ", " + Math.round(p[1]) + ")"; }).slice(0, 10).join(", ");
      }
    }
    ready(function () { fixK(); draw(); });
    return { redraw: draw };
  });
})();
