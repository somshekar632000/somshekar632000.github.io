/* Landing hero: ring all-reduce over 8 ranks on 2 nodes. Chunk bookkeeping follows the real algorithm. */
(function () {
  "use strict";
  document.addEventListener("DOMContentLoaded", function () {
    var el = document.getElementById("hero-canvas");
    if (!el || !window.Fig) return;
    var Fig = window.Fig;
    var N = 8, STEP = 0.9, PAUSE = 1.4;
    var phaseEl = document.getElementById("hero-phase");
    var cv = Fig.canvas(el, function (w) { return w < 560 ? 280 : 360; }, function () { draw(); });
    var count, phase, step, t, pending;

    function reset() {
      count = [];
      for (var i = 0; i < N; i++) { count.push([]); for (var c = 0; c < N; c++) count[i].push(1); }
      phase = "reduce-scatter"; step = 0; t = 0; pending = transfers();
    }
    function transfers() {
      var out = [];
      for (var i = 0; i < N; i++) {
        var c = phase === "reduce-scatter" ? ((i - step) % N + N) % N : ((i + 1 - step) % N + N) % N;
        out.push({ from: i, to: (i + 1) % N, chunk: c, val: count[i][c] });
      }
      return out;
    }
    function commit() {
      pending.forEach(function (p) {
        if (phase === "reduce-scatter") count[p.to][p.chunk] += p.val; else count[p.to][p.chunk] = p.val;
      });
      step++;
      if (step >= N - 1) {
        if (phase === "reduce-scatter") { phase = "all-gather"; step = 0; }
        else { phase = "done"; }
      }
      if (phase !== "done") pending = transfers();
    }

    // Ring order: node 0 top row left to right (ranks 0-3), node 1 bottom row right to left (ranks 4-7).
    function layout() {
      var w = cv.w, h = cv.h, padX = Math.max(18, w * 0.05);
      var bw = Math.min(110, (w - padX * 2) / 4 - 16), bh = Math.min(70, h * 0.2);
      var gap = (w - padX * 2 - bw * 4) / 3;
      var y0 = h * 0.17, y1 = h * 0.62;
      var pos = [];
      for (var i = 0; i < 4; i++) pos.push({ x: padX + i * (bw + gap), y: y0 });
      for (var j = 0; j < 4; j++) pos.push({ x: padX + (3 - j) * (bw + gap), y: y1 });
      return { pos: pos, bw: bw, bh: bh, padX: padX, y0: y0, y1: y1 };
    }
    function center(L, i) { return { x: L.pos[i].x + L.bw / 2, y: L.pos[i].y + L.bh / 2 }; }
    function edgePoint(L, a, b, f) {
      var A = center(L, a), B = center(L, b);
      if (A.y === B.y) return { x: A.x + (B.x - A.x) * f, y: A.y };
      // inter-node hop: go around the outside edge
      var side = (A.x > cv.w / 2) ? 1 : -1;
      var ox = (side > 0 ? cv.w - L.padX * 0.45 : L.padX * 0.45);
      var pts = [A, { x: ox, y: A.y }, { x: ox, y: B.y }, B];
      var seg = [Math.abs(pts[1].x - A.x), Math.abs(B.y - A.y), Math.abs(B.x - pts[2].x)];
      var tot = seg[0] + seg[1] + seg[2], d = f * tot;
      for (var k = 0; k < 3; k++) {
        if (d <= seg[k] || k === 2) {
          var g = seg[k] ? Math.min(d / seg[k], 1) : 1;
          return { x: pts[k].x + (pts[k + 1].x - pts[k].x) * g, y: pts[k].y + (pts[k + 1].y - pts[k].y) * g };
        }
        d -= seg[k];
      }
      return B;
    }

    function draw() {
      if (!count) return;
      var C = Fig.colors(), ctx = cv.ctx, L = layout();
      ctx.clearRect(0, 0, cv.w, cv.h);
      // node frames
      [[L.y0, "node 0 · NVLink"], [L.y1, "node 1 · NVLink"]].forEach(function (n) {
        ctx.strokeStyle = C.line2; ctx.setLineDash([]); ctx.lineWidth = 1;
        Fig.roundRect(ctx, L.padX - 10, n[0] - 26, cv.w - 2 * L.padX + 20, L.bh + 36, 12); ctx.stroke();
        ctx.fillStyle = C.muted; ctx.font = "11px " + C.mono; ctx.fillText(n[1], L.padX - 2, n[0] - 10);
      });
      // ring edges
      for (var i = 0; i < N; i++) {
        var j = (i + 1) % N, inter = (i === 3 || i === 7);
        ctx.strokeStyle = inter ? C.accent2 : C.line2; ctx.lineWidth = inter ? 1.5 : 1.2;
        ctx.setLineDash(inter ? [5, 5] : []);
        ctx.beginPath();
        for (var s = 0; s <= 40; s++) { var p = edgePoint(L, i, j, s / 40); if (s) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.fillStyle = C.accent2; ctx.font = "11px " + C.mono;
      ctx.fillText("InfiniBand", cv.w - L.padX - 72, L.y1 - 34 + (L.y0 > 0 ? 0 : 0));
      // GPUs
      for (var r = 0; r < N; r++) {
        var P = L.pos[r];
        ctx.fillStyle = C.bg3; Fig.roundRect(ctx, P.x, P.y, L.bw, L.bh, 9); ctx.fill();
        ctx.strokeStyle = r === 0 ? C.accent : C.line2; ctx.lineWidth = r === 0 ? 2 : 1; ctx.stroke();
        ctx.fillStyle = r === 0 ? C.accent : C.text2; ctx.font = "11px " + C.mono;
        ctx.fillText("rank " + r, P.x + 8, P.y + 15);
        var cw = (L.bw - 16) / N;
        for (var c = 0; c < N; c++) {
          var f = count[r][c] / N;
          ctx.fillStyle = Fig.alpha(C.accent, 0.12 + 0.88 * f * f);
          Fig.roundRect(ctx, P.x + 8 + c * cw + 1, P.y + L.bh - 26, cw - 2, 16, 3); ctx.fill();
        }
      }
      // rank 0 badge
      var R0 = L.pos[0];
      ctx.fillStyle = C.accent; ctx.font = "10px " + C.mono;
      if (cv.w > 420) ctx.fillText("→ logs · checkpoints", R0.x + 2, R0.y + L.bh + 18);
      // packets in flight
      if (phase !== "done" && pending) {
        var f2 = Math.min(t / STEP, 1), e = f2 < 0.5 ? 2 * f2 * f2 : 1 - Math.pow(-2 * f2 + 2, 2) / 2;
        pending.forEach(function (p) {
          var q = edgePoint(L, p.from, p.to, e);
          ctx.fillStyle = phase === "reduce-scatter" ? C.accent3 : C.accent;
          ctx.beginPath(); ctx.arc(q.x, q.y, 5, 0, Math.PI * 2); ctx.fill();
        });
      }
      if (phaseEl) phaseEl.textContent = phase === "done" ? "all-reduce complete: every rank holds the full sum" :
        phase + " · step " + (step + 1) + "/" + (N - 1);
    }

    reset();
    if (Fig.reduced) {
      // Static frame: show the middle of reduce-scatter.
      for (var k = 0; k < 4; k++) commit();
      draw();
      return;
    }
    var loop = Fig.loop(el, function (dt) {
      t += dt;
      if (phase === "done") { if (t > PAUSE) reset(); draw(); return; }
      if (t >= STEP) { commit(); t = 0; }
      draw();
    });
    loop.start();
    window.addEventListener("themechange", draw);
  });
})();
