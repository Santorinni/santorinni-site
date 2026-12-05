// Hero: the loader ring of particles that gathers into a dot portrait. Plain 2D canvas.
(() => {
  const root = document.documentElement, cv = document.querySelector('.hero .gl'), ctx = cv.getContext('2d');
  const loader = document.querySelector('.loader'), pct = loader.querySelector('.pct'), arc = loader.querySelector('.arc');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W, H, dpr, P = [], ring = { x: 0, y: 0, r: 0 }, fit = { x: 0, y: 0, s: 1 }, mouse = { x: -1e4, y: -1e4 };
  let phase = 'load', t0 = performance.now(), tMorph = 0, shown = 0, target = 0, run = true;

  const size = () => {
    dpr = Math.min(devicePixelRatio, 2); W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ring = { x: W / 2, y: innerHeight / 2, r: Math.min(W, innerHeight) * .16 };
    const wide = W > 900, s = (wide ? H * .96 : Math.min(W * 1.15, H * .78)) / 160;
    fit = { s, x: wide ? W * .68 - 80 * s : W / 2 - 80 * s, y: wide ? H - 160 * s : H * .1 };
  };

  const img = new Image(); img.src = '/webdesign/media/portrait.png';
  img.decode().then(() => {
    const c = document.createElement('canvas'); c.width = c.height = 160;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, 160, 160).data;
    const n = W > 900 ? 1 : .6; // fewer dots on small screens
    for (let y = 0; y < 160; y++) for (let x = 0; x < 160; x++) {
      const i = (y * 160 + x) * 4, v = d[i] / 255 * d[i + 3] / 255;
      for (let k = 0; k < 2; k++) if (Math.random() < v * .9 * n) {
        const a = Math.random() * Math.PI * 2;
        P.push({ tx: x + Math.random(), ty: y + Math.random(), v, a, sp: .4 + Math.random() * .8, jr: (Math.random() - .5) * .35,
          x: 0, y: 0, ox: 0, oy: 0, hot: Math.random() < .035, delay: Math.random() * .5 + (y / 160) * .35 });
      }
    }
    target = 1;
  }).catch(() => { target = 1; });
  document.fonts.ready.then(() => { target = Math.max(target, .5); });

  const ease = k => 1 - Math.pow(1 - k, 4);
  const cream = getComputedStyle(cv).color;

  function frame(now) {
    if (!run) return;
    const t = (now - t0) / 1000;
    // progress: creeps toward what has really loaded, never faster than ~1.4s overall
    shown = Math.min(target, t / 1.6);
    if (phase === 'load') {
      const p = Math.min(100, Math.round(shown * 100));
      pct.textContent = p; arc.style.strokeDashoffset = 1 - shown;
      if (p >= 100 && P.length || t > 6) { phase = 'morph'; tMorph = now; root.classList.add('loaded'); dispatchEvent(new Event('loaded')); }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); ctx.fillStyle = cream;
    const m = phase === 'load' ? 0 : still ? 1 : Math.min(1, (now - tMorph) / 1800);
    for (const q of P) {
      // ring position: orbiting, slightly noisy
      const a = q.a + t * q.sp * .6, rr = ring.r * (1 + q.jr + Math.sin(t * 2 + q.a * 5) * .04);
      const rx = ring.x + Math.cos(a) * rr, ry = ring.y + Math.sin(a) * rr;
      // portrait position: gentle breathing drift
      const px = fit.x + (q.tx + Math.sin(t * .9 + q.ty * .3) * .25) * fit.s, py = fit.y + (q.ty + Math.cos(t * .7 + q.tx * .3) * .25) * fit.s;
      const k = ease(Math.max(0, Math.min(1, (m - q.delay * .6) / .55)));
      let x = rx + (px - rx) * k, y = ry + (py - ry) * k;
      // cursor pushes dots away, springs back
      const dx = x - mouse.x, dy = y - mouse.y, d2 = dx * dx + dy * dy;
      if (d2 < 9000 && k > .9) { const f = (1 - d2 / 9000) * 18 / Math.sqrt(d2 + 1); q.ox += dx * f * .1; q.oy += dy * f * .1; }
      q.ox *= .9; q.oy *= .9; x += q.ox; y += q.oy;
      const s = (.6 + q.v * 1.3) * (fit.s > 4 ? 1.15 : .9);
      ctx.globalAlpha = (.25 + q.v * .75) * (phase === 'load' ? .7 : 1);
      if (q.hot) { ctx.fillStyle = '#B6FF3B'; ctx.fillRect(x, y, s, s); ctx.fillStyle = cream; } else ctx.fillRect(x, y, s, s);
    }
    requestAnimationFrame(frame);
  }

  size(); addEventListener('resize', size);
  addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; }, { passive: true });
  // stop drawing once the hero is off screen
  new IntersectionObserver(([e]) => { const was = run; run = e.isIntersecting || phase === 'load'; if (run && !was) requestAnimationFrame(frame); }).observe(cv);
  requestAnimationFrame(frame);
})();
