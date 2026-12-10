/* Rank Zero living background and small interactions. Decorative only: nothing here changes content, figures or data.
 *
 *  - kolam lattice: a field of pulli (dots) that swell and turn gold near the cursor and carry a slow wave
 *  - constellation: drifting nodes that join into lines and are drawn towards the cursor
 *  - floating Indic letters (the first letter of nine scripts, outlines from Noto Sans, OFL) with parallax
 *  - a click leaves a rangoli ripple
 *  - reading-progress bar, card spotlight, scroll reveal
 * Respects prefers-reduced-motion (one still frame), uses fewer elements on touch screens and on article pages, and pauses when hidden.
 */
(function () {
  "use strict";
  var doc = document, root = doc.documentElement;
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var coarse = window.matchMedia && matchMedia("(pointer: coarse)").matches;
  var isArticle = false, isHome = false, isBlog = false;
  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ---------------------------------------------------------------- background canvas */
  function startBackground() {
    var canvas = doc.createElement("canvas"); canvas.id = "fx-bg"; canvas.setAttribute("aria-hidden", "true");
    var aura = doc.createElement("div"); aura.className = "aura"; aura.setAttribute("aria-hidden", "true");
    doc.body.insertBefore(canvas, doc.body.firstChild); doc.body.insertBefore(aura, doc.body.firstChild);
    var ctx = canvas.getContext("2d"); if (!ctx) return;
    var intensity = isArticle ? 0.4 : isBlog ? 0.85 : 1;
    var W = 0, H = 0, dpr = 1, nodes = [], glyphs = [], ripples = [], col = {};
    var mx = -9999, my = -9999, tmx = 0, tmy = 0, smx = 0, smy = 0, lastMove = 0, hasMouse = false;
    var GAP = coarse ? 58 : 46, ROW = GAP * 0.866, running = false, last = 0, t = 0, scrollY = window.pageYOffset || 0;
    function readColors() {
      var s = getComputedStyle(root), g = function (n) { return s.getPropertyValue(n).trim() || "0,0,0"; };
      col.sky = g("--fx-sky"); col.gold = g("--fx-gold"); col.deep = g("--fx-deep"); col.dark = root.getAttribute("data-theme") === "dark";
    }
    function rgba(c, a) { return "rgba(" + c + "," + (a < 0 ? 0 : a > 1 ? 1 : a).toFixed(3) + ")"; }
    function gx() {                         // on article pages keep the big letters in the side margins, clear of the text column
      if (isArticle && W > 1000) { var m = (W - 900) / 2; return Math.random() < 0.5 ? rand(0.02 * W, Math.max(0.05 * W, m - 40)) : rand(W - m + 40, 0.98 * W); }
      return rand(0.04, 0.96) * W;
    }
    function build() {
      var area = W * H, nNodes = Math.round(clamp(area / (coarse ? 38000 : 21000), 14, coarse ? 30 : 74) * intensity);
      nodes = [];
      for (var i = 0; i < nNodes; i++) nodes.push({ x: rand(0, W), y: rand(0, H), vx: rand(-0.16, 0.16) * (coarse ? .7 : 1), vy: rand(-0.14, 0.14), r: rand(1.3, 2.7), gold: Math.random() < 0.28, ph: rand(0, 6.28) });
      glyphs = [];
      var G = window.INDIC_GLYPHS;
      if (G) {
        var keys = Object.keys(G), n = Math.round((coarse ? 5 : 10) * (isArticle ? 0.7 : 1)), order = keys.slice().sort(function () { return Math.random() - 0.5; });
        for (var j = 0; j < n; j++) {
          var k = order[j % order.length];
          glyphs.push({ k: k, path: new Path2D(G[k].d), w: G[k].w, x: gx(), y: rand(0, 1) * H, s: rand(0.4, 0.95), rot: rand(-0.5, 0.5), ph: rand(0, 6.28), depth: rand(0.25, 1), vy: -rand(3, 8), gold: j % 3 === 0, a: rand(0.55, 1) });
        }
      }
    }
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5); W = window.innerWidth; H = window.innerHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      build(); if (!running) frame(performance.now(), true);
    }
    /* kolam lattice: staggered rows of dots */
    function lattice() {
      var rows = Math.ceil(H / ROW) + 2, cols = Math.ceil(W / GAP) + 2, off = (scrollY * 0.12) % (ROW * 2), cx = W * 0.72, cy = H * 0.28, R = 175;
      for (var r = -1; r < rows; r++) {
        var y = r * ROW - off + ROW * 2, sh = (r & 1) ? GAP / 2 : 0;
        for (var c = -1; c < cols; c++) {
          var x = c * GAP + sh, dx = x - mx, dy = y - my, d2 = dx * dx + dy * dy, near = d2 < R * R ? 1 - Math.sqrt(d2) / R : 0;
          var wd = Math.hypot(x - cx, y - cy), wave = 0.5 + 0.5 * Math.sin(wd / 64 - t * 0.0011);
          var a = (0.11 + 0.11 * wave) * intensity + near * 0.6, rad = 1 + 0.55 * wave * intensity + near * 2.3;
          ctx.fillStyle = near > 0.3 ? rgba(col.gold, a) : rgba(col.sky, a);
          ctx.beginPath(); ctx.arc(x, y, rad, 0, 6.2832); ctx.fill();
        }
      }
    }
    function constellation(dt) {
      var i, j, a, b, dx, dy, d, L = coarse ? 118 : 150, L2 = L * L, MR = 190;
      for (i = 0; i < nodes.length; i++) {
        a = nodes[i]; a.ph += dt * 0.0012;
        if (hasMouse) { dx = mx - a.x; dy = my - a.y; d = Math.hypot(dx, dy); if (d < MR && d > 1) { var f = (1 - d / MR) * 0.012 * dt * 0.06; a.vx += dx / d * f; a.vy += dy / d * f; } }
        a.vx *= 0.995; a.vy *= 0.995;
        var sp = Math.hypot(a.vx, a.vy); if (sp < 0.05) { a.vx += rand(-0.01, 0.01); a.vy += rand(-0.01, 0.01); } else if (sp > 0.9) { a.vx *= 0.9; a.vy *= 0.9; }
        a.x += a.vx * dt * 0.06 * 1; a.y += a.vy * dt * 0.06 * 1;
        if (a.x < -20) a.x = W + 20; else if (a.x > W + 20) a.x = -20; if (a.y < -20) a.y = H + 20; else if (a.y > H + 20) a.y = -20;
      }
      ctx.lineWidth = 1;
      for (i = 0; i < nodes.length; i++) {
        a = nodes[i];
        for (j = i + 1; j < nodes.length; j++) {
          b = nodes[j]; dx = a.x - b.x; dy = a.y - b.y; d = dx * dx + dy * dy;
          if (d < L2) { var k = 1 - Math.sqrt(d) / L, g = a.gold && b.gold; ctx.strokeStyle = g ? rgba(col.gold, k * 0.38 * intensity) : rgba(col.sky, k * 0.30 * intensity); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
        }
        if (hasMouse) { dx = a.x - mx; dy = a.y - my; d = Math.hypot(dx, dy); if (d < MR * 0.9) { ctx.strokeStyle = rgba(col.gold, (1 - d / (MR * 0.9)) * 0.55 * intensity); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(mx, my); ctx.stroke(); } }
      }
      for (i = 0; i < nodes.length; i++) {
        a = nodes[i]; var tw = 0.5 + 0.5 * Math.sin(a.ph), near = hasMouse ? Math.max(0, 1 - Math.hypot(a.x - mx, a.y - my) / MR) : 0;
        ctx.fillStyle = a.gold ? rgba(col.gold, (0.5 + 0.35 * tw + near * 0.3) * intensity + 0.1) : rgba(col.sky, (0.45 + 0.35 * tw + near * 0.3) * intensity + 0.1);
        ctx.beginPath(); ctx.arc(a.x, a.y, a.r * (1 + near * 0.9), 0, 6.2832); ctx.fill();
      }
    }
    function floaters(dt) {
      for (var i = 0; i < glyphs.length; i++) {
        var g = glyphs[i]; g.y += g.vy * dt * 0.001 * 1; if (g.y < -120 * g.s) { g.y = H + 120 * g.s; g.x = gx(); }
        var px = g.x + smx * g.depth * 26, py = g.y + smy * g.depth * 20, sway = Math.sin(g.ph + t * 0.00028) * 0.1;
        ctx.save(); ctx.translate(px, py); ctx.rotate(g.rot + sway); ctx.scale(g.s, g.s); ctx.translate(-g.w / 2, -50);
        var base = (col.dark ? 0.07 : 0.062) * g.a * (isArticle ? 0.85 : 1) * (coarse ? 0.7 : 1);
        ctx.fillStyle = g.gold ? rgba(col.gold, base * 1.35) : rgba(col.deep, base);
        ctx.fill(g.path); ctx.restore();
      }
    }
    function rangoli() {
      for (var i = ripples.length - 1; i >= 0; i--) {
        var rp = ripples[i], age = (t - rp.t0) / 1100; if (age >= 1) { ripples.splice(i, 1); continue; }
        var e = 1 - Math.pow(1 - age, 3), fade = 1 - age;
        ctx.lineWidth = 1.6; ctx.strokeStyle = rgba(col.gold, fade * 0.8); ctx.beginPath(); ctx.arc(rp.x, rp.y, 8 + e * 120, 0, 6.2832); ctx.stroke();
        ctx.strokeStyle = rgba(col.sky, fade * 0.6); ctx.beginPath(); ctx.arc(rp.x, rp.y, 4 + e * 78, 0, 6.2832); ctx.stroke();
        for (var k = 0; k < 12; k++) { var ang = k * 0.5236 + e * 0.9, rr = 14 + e * 96; ctx.fillStyle = k % 2 ? rgba(col.gold, fade * 0.9) : rgba(col.sky, fade * 0.9); ctx.beginPath(); ctx.arc(rp.x + Math.cos(ang) * rr, rp.y + Math.sin(ang) * rr, 2.4 * fade + 0.4, 0, 6.2832); ctx.fill(); }
      }
    }
    function frame(now, once) {
      var dt = Math.min(now - (last || now), 50); last = now; t = now;
      smx += (tmx - smx) * 0.07; smy += (tmy - smy) * 0.07;
      if (Math.abs(smx - (+root.__mx || 0)) > 0.003 || Math.abs(smy - (+root.__my || 0)) > 0.003) { root.__mx = smx; root.__my = smy; root.style.setProperty("--mx", smx.toFixed(3)); root.style.setProperty("--my", smy.toFixed(3)); }
      ctx.clearRect(0, 0, W, H);
      lattice(); constellation(once ? 0 : dt); floaters(once ? 0 : dt); rangoli();
      if (hasMouse && !coarse && now - lastMove < 6000) {   // soft glow under the cursor
        var gr = ctx.createRadialGradient(mx, my, 0, mx, my, 150); gr.addColorStop(0, rgba(col.gold, 0.16 * intensity)); gr.addColorStop(0.5, rgba(col.sky, 0.07 * intensity)); gr.addColorStop(1, rgba(col.sky, 0));
        ctx.fillStyle = gr; ctx.fillRect(mx - 150, my - 150, 300, 300);
      }
      if (!once && running) requestAnimationFrame(frame);
    }
    function start() { if (running || reduce) return; running = true; last = 0; requestAnimationFrame(frame); }
    function stop() { running = false; }
    readColors(); resize();
    window.addEventListener("resize", function () { clearTimeout(resize._t); resize._t = setTimeout(resize, 150); });
    window.addEventListener("themechange", function () { readColors(); if (!running) frame(performance.now(), true); });
    doc.addEventListener("visibilitychange", function () { if (doc.hidden) stop(); else start(); });
    window.addEventListener("scroll", function () { scrollY = window.pageYOffset || 0; if (!running && reduce) frame(performance.now(), true); }, { passive: true });
    function move(e) {
      mx = e.clientX; my = e.clientY; hasMouse = true; lastMove = performance.now();
      tmx = (mx / W - 0.5) * 2; tmy = (my / H - 0.5) * 2;
    }
    window.addEventListener("pointermove", function (e) { if (e.pointerType === "touch" && !e.isPrimary) return; move(e); }, { passive: true });
    window.addEventListener("pointerleave", function () { hasMouse = false; });
    doc.addEventListener("mouseleave", function () { hasMouse = false; });
    doc.addEventListener("pointerdown", function (e) {
      if (reduce || (e.target.closest && e.target.closest("a, button, input, select, textarea, canvas, summary, label, .fig, .nav"))) return;
      ripples.push({ x: e.clientX, y: e.clientY, t0: performance.now() }); if (ripples.length > 5) ripples.shift();
    });
    start();
  }

  /* ---------------------------------------------------------------- small interactions */
  function readingProgress() {
    var nav = doc.querySelector(".nav"); if (!nav || !isArticle) return;
    var bar = doc.createElement("div"); bar.className = "progress"; bar.setAttribute("aria-hidden", "true"); nav.appendChild(bar);
    var ticking = false;
    function upd() { var h = doc.documentElement.scrollHeight - window.innerHeight; bar.style.transform = "scaleX(" + (h > 0 ? clamp((window.pageYOffset || 0) / h, 0, 1) : 0).toFixed(4) + ")"; ticking = false; }
    window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(upd); } }, { passive: true }); upd();
  }
  function spotlight() {
    if (coarse) return;
    doc.addEventListener("pointermove", function (e) {
      var el = e.target.closest && e.target.closest(".card, .post-card, .curriculum .lvl, .soon-card"); if (!el) return;
      var r = el.getBoundingClientRect(); el.style.setProperty("--px", ((e.clientX - r.left) / r.width * 100).toFixed(1) + "%"); el.style.setProperty("--py", ((e.clientY - r.top) / r.height * 100).toFixed(1) + "%");
    }, { passive: true });
    var hero = doc.querySelector(".hero");
    if (hero) hero.addEventListener("pointermove", function (e) { var r = hero.getBoundingClientRect(); hero.style.setProperty("--px", ((e.clientX - r.left) / r.width * 100).toFixed(1) + "%"); hero.style.setProperty("--py", ((e.clientY - r.top) / r.height * 100).toFixed(1) + "%"); }, { passive: true });
  }
  function reveal() {
    if (isArticle || reduce || !("IntersectionObserver" in window)) return;
    var sel = ".section-head, .card, .log, .project-list, .path-strip, .post-card, .curriculum .lvl, .soon-card, .mast .dek, .mast .about, .filters", seen = 0;
    var els = Array.prototype.slice.call(doc.querySelectorAll(sel)).filter(function (el) { return !(el.getBoundingClientRect().top < window.innerHeight * 0.85 && window.pageYOffset < 5); });
    var io = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }); }, { rootMargin: "0px 0px -8% 0px", threshold: 0.06 });
    els.forEach(function (el, i) { el.classList.add("rv"); el.style.setProperty("--d", ((i % 4) * 0.07).toFixed(2) + "s"); io.observe(el); });
    function all() { els.forEach(function (el) { el.classList.add("in"); }); }
    setTimeout(all, 2500); window.addEventListener("beforeprint", all);   // never leave anything hidden
  }
  /* ---------------------------------------------------------------- home page */
  function homeFx() {
    // 1. the focus pill cycles through the focus areas listed in site.json
    var rot = doc.getElementById("focus-rot");
    if (rot && !reduce) {
      var items = []; try { items = JSON.parse(rot.getAttribute("data-items") || "[]"); } catch (e) {}
      var i = 0; if (items.length > 1) setInterval(function () { rot.classList.add("out"); setTimeout(function () { i = (i + 1) % items.length; rot.textContent = items[i]; rot.classList.remove("out"); }, 360); }, 2600);
    }
    // 2. the numbers count up when they come into view
    var nums = doc.querySelectorAll(".stats b[data-count]");
    if (nums.length && !reduce && "IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (en) {
          if (!en.isIntersecting) return; io.unobserve(en.target);
          var el = en.target, to = +el.getAttribute("data-count"), t0 = performance.now(), dur = 1300;
          (function tick(now) { var k = clamp((now - t0) / dur, 0, 1), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(to * e); if (k < 1) requestAnimationFrame(tick); else el.textContent = to; })(t0);
        });
      }, { threshold: 0.4 });
      nums.forEach(function (n) { n.textContent = "0"; io.observe(n); });
    }
    // 3. a ribbon of letter medallions, one per script, from the same outlines as the background
    var track = doc.querySelector(".ribbon-track"), G = window.INDIC_GLYPHS;
    if (track && G) {
      var scripts = [["ka-a", "Kannada"], ["hi-a", "Devanagari"], ["bn-a", "Bengali"], ["ta-a", "Tamil"], ["te-a", "Telugu"], ["ml-a", "Malayalam"], ["gu-a", "Gujarati"], ["pa-a", "Gurmukhi"], ["or-a", "Odia"]], html = "";
      for (var rep = 0; rep < 2; rep++) scripts.forEach(function (sc) {
        var g = G[sc[0]]; if (!g) return; var k = Math.min(0.5, 58 / g.w);
        html += '<span class="rb"><svg viewBox="0 0 100 100" focusable="false"><circle class="rr" cx="50" cy="50" r="47"/><circle class="rd" cx="50" cy="50" r="40"/><g transform="translate(50 50) scale(' + k.toFixed(3) + ') translate(' + (-g.w / 2).toFixed(1) + ' -50)"><path class="gp" d="' + g.d + '"/></g></svg>' + sc[1] + '</span>';
      });
      track.innerHTML = html;
    }
    // 4. the terminal types itself out once
    var term = doc.querySelector(".term-body");
    if (term && !reduce) {
      var lines = Array.prototype.slice.call(term.children), full = lines.map(function (p) { return p.innerHTML; });
      lines.forEach(function (p) { p.style.visibility = "hidden"; });
      var li = 0;
      (function next() {
        if (li >= lines.length) return; var p = lines[li], isCmd = p.classList.contains("cmd");
        if (!isCmd || p.classList.contains("live")) { p.innerHTML = full[li]; p.style.visibility = "visible"; li++; return void setTimeout(next, isCmd ? 0 : 260); }
        var m = full[li].match(/^(<span class="ps">\$<\/span>)\s*(.*)$/), ps = m ? m[1] : "", txt = m ? m[2] : full[li], n = 0; p.style.visibility = "visible";
        (function type() { p.innerHTML = ps + " " + txt.slice(0, n); if (n++ < txt.length) setTimeout(type, 38 + Math.random() * 30); else { li++; setTimeout(next, 220); } })();
      })();
    }
    // 5. the visual tilts a little towards the cursor
    var art = doc.querySelector(".art-top"), viz = doc.querySelector(".hero-viz");
    if (art && viz && !coarse && !reduce) {
      art.addEventListener("pointermove", function (e) { var r = art.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5; viz.style.transform = "perspective(1000px) rotateY(" + (x * 7).toFixed(2) + "deg) rotateX(" + (-y * 6).toFixed(2) + "deg) translateZ(0)"; });
      art.addEventListener("pointerleave", function () { viz.style.transform = ""; });
    }
  }
  function init() {
    isArticle = !!doc.querySelector(".article-head"); isHome = !!doc.querySelector(".hero"); isBlog = !!doc.querySelector(".mast");
    startBackground(); readingProgress(); spotlight(); reveal(); if (isHome) homeFx();
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init); else init();
})();
