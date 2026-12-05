// Hero: the portrait as a voxel grid on a CRT — pixel build-in after the logo intro, glitch slices, scan bar, colour patch under the cursor.
(() => {
  const root = document.documentElement, cv = document.querySelector('.hero .gl'), ctx = cv.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W, H, dpr, cells = [], c = 7, mouse = { x: -1e4, y: -1e4 }, tBuild = 0, run = true, map = null, glitch = null;

  const layout = () => {
    if (!map) return;
    const wide = W > 900, side = wide ? H * .98 : Math.min(W * 1.2, H * .72);
    c = wide ? Math.max(6, Math.round(side / 120)) : 5;
    const n = Math.floor(side / c), x0 = Math.round(W / 2 - n * c / 2), y0 = wide ? Math.round(H * .16) : Math.round(H * .14);
    cells = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const sx = Math.floor(i / n * 160), sy = Math.floor(j / n * 160), k = (sy * 160 + sx) * 4;
      const v = map[k] / 255, a = map[k + 3] / 255;
      if (a * v < .06) continue;
      // soft fade toward the sides and bottom instead of a hard crop
      const e = Math.min(1, Math.min(i, n - 1 - i) / (n * .2)) * Math.min(1, (y0 + n * c - (y0 + j * c)) / (n * c * .22), (H - (y0 + j * c)) / (H * .2));
      if (e <= 0) continue;
      cells.push({ x: x0 + i * c, y: y0 + j * c, v: v * a, f: e * e, r: Math.random() * .7 + (1 - j / n) * .3 });
    }
  };
  const size = () => {
    dpr = Math.min(devicePixelRatio, 2); W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr; layout();
  };

  const img = new Image(); img.src = '/webdesign/media/portrait.png';
  img.decode().then(() => {
    const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    g.canvas.width = g.canvas.height = 160; g.drawImage(img, 0, 0);
    map = g.getImageData(0, 0, 160, 160).data; layout();
  }).catch(() => {});

  // violet ramp by brightness; magenta/cyan patch near the cursor
  const ramp = v => `rgb(${40 + v * 190 | 0},${18 + v * 180 | 0},${90 + v * 165 | 0})`;
  const patch = (x, y, t) => `hsl(${(x * .4 + y * .3 + t * 60) % 360},95%,62%)`;

  function frame(now) {
    if (!run) return;
    const t = now / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const build = !tBuild ? 0 : still ? 1 : Math.min(1, (now - tBuild) / 1400);
    // a glitch slice now and then: one horizontal band shifts sideways for a beat
    if (!still && (!glitch || now > glitch.end) && Math.random() < .012) {
      const y = Math.random() * H; glitch = { y0: y, y1: y + 8 + Math.random() * 40, dx: (Math.random() - .5) * 40, end: now + 90 + Math.random() * 120 };
    }
    const g = glitch && now < glitch.end ? glitch : null, scan = (t * 140) % (H + 200) - 100;
    for (const q of cells) {
      if (q.r > build) continue;
      let x = q.x, y = q.y, s = c * (.45 + q.v * .5), col;
      const dx = x - mouse.x, dy = y - mouse.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d < 110) { col = patch(x, y, t); s = c * .92; }
      else col = ramp(Math.min(1, q.v + (Math.abs(y - scan) < 22 ? .25 : 0)));
      if (g && y > g.y0 && y < g.y1) { x += g.dx; if (Math.random() < .3) col = '#FF4FD8'; }
      ctx.globalAlpha = q.f; ctx.fillStyle = col; ctx.fillRect(x + (c - s) / 2, y + (c - s) / 2, s, s);
    }
    requestAnimationFrame(frame);
  }

  // intro: the logo draws itself (SVG animation), then the grid builds in
  const start = () => { if (tBuild) return; tBuild = performance.now(); root.classList.add('loaded'); dispatchEvent(new Event('loaded')); };
  setTimeout(start, still ? 0 : 3300);
  size(); addEventListener('resize', size);
  addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; }, { passive: true });
  new IntersectionObserver(([e]) => { const was = run; run = e.isIntersecting; if (run && !was) requestAnimationFrame(frame); }).observe(cv);
  requestAnimationFrame(frame);
})();
