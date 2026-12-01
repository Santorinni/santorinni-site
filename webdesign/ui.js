(() => {
  const root = document.documentElement;

  // ---------- language: Portuguese is written in the page; English lives here ----------
  const EN = {
    skip:'Skip to content', home:'Santorinni Web Design, home', disc:'Web Design<br>Interaction — Motion', nav:'Main',
    n1:'<i>01</i>Clients', n2:'<i>02</i>Works', n3:'<i>03</i>Services', n4:'<i>04</i>About', n5:'<i>05</i>Contact',
    h1a:'<span class="w">The</span> <span class="w">web</span> <span class="w">is</span>',
    h1b:'<span class="w">a</span> <span class="w o">creative</span>', h1c:'<span class="w">space.</span>',
    lede:'Landing pages and websites designed by a motion designer — built to be read, felt and remembered.',
    cta1:'See selected work', cta2:'Start a project',
    m1:'01 Clients', m2:'02 Works', m3:'03 Services', m4:'04 About', m5:'05 Contact',
    t1:'01 — Selected clients', h2a:'<span>Brands behind the</span> <span>landing pages I designed.</span>',
    s1:'Petrochemical industry', s2:'Digital banking', s3:'Automotive', s4:'Public sector',
    unp:'Landing page · Unpublished', pub:'Landing page · Published',
    t2:'02 — Selected works', h2b:'Selected works',
    vm:'Scroll-through of the Mercedes-Benz landing page', vs:'Scroll-through of the São Caetano do Sul landing page',
    vb:'Scroll-through of the Braskem landing page', vc:'Scroll-through of the Cora landing page',
    em1:'70 years in Greater ABC', em2:'The safest-city recipe', em3:'Flare: technology for industrial safety', em4:'The courage that moves Greater ABC',
    dc:'Client', dk:'Category', dr:'Role', role:'Visual design: art direction, layout, typography, UI', pb:'Published', up:'Unpublished',
    p1:'An editorial page on seven decades of the São Bernardo do Campo plant — history, training and engineering told through big numerals and timeline storytelling.',
    p2:"Institutional communication made clear: the city's integrated security model organised into data blocks, charts and an accessible reading path.",
    p3:"A technical subject made approachable: how the flare systems at Braskem's units work, with spec rows, diagrams and a FAQ in a brand-aligned system.",
    p4:"Visual storytelling for entrepreneurs: Cora's brand language translated into a page of stories, numbers and services.",
    live:'Visit the live page ↗', prev:'Not published — preview only',
    t3:'03 — Services', h2c:'<span>What I design</span> <span>for the web.</span>',
    sv01:'<i>01</i>Creative web design', sp01:'Websites with an art direction of their own: concept, grid, typography and colour built for the brand, not adapted from a template.',
    sv02:'<i>02</i>Interactive experiences', sp02:'Pages that answer the visitor — cursor, scroll and touch behaviours designed as part of the story.',
    sv03:'<i>03</i>UI / UX design', sp03:'Clear hierarchy and reading paths, components and states, designed for desktop and mobile separately.',
    sv04:'<i>04</i>Landing pages', sp04:'Campaign and editorial pages that explain one subject well — from industrial safety to city data.',
    sv05:'<i>05</i>Motion-driven websites', sp05:'Timing, easing and transitions planned like a motion piece, so the movement guides instead of decorating.',
    sv06:'<i>06</i>Creative development', sp06:'Motion and interaction prototypes in the browser — WebGL, scroll sequences and kinetic type — to prove an idea before it ships.',
    t4:'04 — About', alt:'Portrait of the designer behind Santorinni', h2d:'<span>Creative web designer</span> <span>&amp; motion designer.</span>',
    big:'I come from motion — visual storytelling, motion graphics, video editing and creative production. I design for the web the same way: a page is a sequence, a scroll is a cut, an interaction is a keyframe.',
    pi1:'<b>Timing</b>What appears first, what waits, what holds the eye.', pi2:'<b>Hierarchy</b>One idea a screen, set with type and space.', pi3:'<b>Movement</b>Motion that explains, never just decorates.',
    mw:'See my motion work ↗', t5:'05 — Contact', h2e:'<span>Let\'s make</span> <span class="o">something different.</span>',
    ft:'Web design — Interaction — Motion', top:'Back to top ↑',
  };
  const UI = {
    pt:{ night:'Noite', day:'Dia', toNight:'Ativar modo noturno', toDay:'Ativar modo diurno', play:'Reproduzir vídeo', pause:'Pausar vídeo',
         copy:'Copiar e-mail', copied:'Copiado', menu:'Menu', close:'Fechar', other:'EN', otherLabel:'Switch to English', otherLang:'en',
         desc:'Santorinni — web design criativo, interação e sites guiados por motion.' },
    en:{ night:'Night', day:'Day', toNight:'Switch to night mode', toDay:'Switch to day mode', play:'Play video', pause:'Pause video',
         copy:'Copy email', copied:'Copied', menu:'Menu', close:'Close', other:'PT', otherLabel:'Mudar para português', otherLang:'pt-BR',
         desc:'Santorinni — creative web design, interaction and motion-driven websites.' },
  };
  const PT = {}, PTA = {};
  document.querySelectorAll('[data-i18n]').forEach(e => PT[e.dataset.i18n] = e.innerHTML);
  document.querySelectorAll('[data-i18n-aria],[data-i18n-alt]').forEach(e => { const k = e.dataset.i18nAria || e.dataset.i18nAlt; PTA[k] = e.getAttribute(e.dataset.i18nAria ? 'aria-label' : 'alt'); });
  let lang = localStorage.getItem('lang') === 'en' ? 'en' : 'pt';
  const t = k => UI[lang][k];
  const langBtn = document.querySelector('.lang');
  function applyLang() {
    const L = lang === 'en' ? EN : PT, A = lang === 'en' ? EN : PTA;
    root.lang = lang === 'en' ? 'en' : 'pt-BR';
    document.querySelectorAll('[data-i18n]').forEach(e => e.innerHTML = L[e.dataset.i18n]);
    document.querySelectorAll('[data-i18n-aria]').forEach(e => e.setAttribute('aria-label', A[e.dataset.i18nAria]));
    document.querySelectorAll('[data-i18n-alt]').forEach(e => e.setAttribute('alt', A[e.dataset.i18nAlt]));
    document.querySelector('meta[name=description]').content = t('desc');
    langBtn.textContent = t('other'); langBtn.lang = t('otherLang'); langBtn.setAttribute('aria-label', t('otherLabel'));
    dispatchEvent(new Event('langchange'));
  }
  langBtn.addEventListener('click', () => { lang = lang === 'en' ? 'pt' : 'en'; localStorage.setItem('lang', lang); applyLang(); });
  if (lang === 'en') applyLang();
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('ready')));
  // if the 3D never draws (blocked CDN, no WebGL) the still gradient takes its place
  setTimeout(() => window.__gl || root.classList.add('no-gl'), 5000);

  // mobile menu
  const btn = document.querySelector('.burger'), menu = document.getElementById('menu');
  const setMenu = open => { menu.classList.toggle('open', open); btn.setAttribute('aria-expanded', open); btn.textContent = open ? t('close') : t('menu'); };
  btn.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
  menu.addEventListener('click', e => e.target.closest('a') && setMenu(false));
  addEventListener('keydown', e => e.key === 'Escape' && setMenu(false));

  // playhead + timecode follow the whole page scroll (the page is the sequence)
  const head = document.querySelector('.playhead'), tc = document.querySelector('.tc');
  const pad = n => String(n).padStart(2, '0');
  const tick = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    const p = max > 0 ? Math.min(1, scrollY / max) : 0;
    head.style.left = p * 100 + '%';
    const f = Math.round(p * 60 * 24); // the page = a 60s cut at 24fps
    tc.textContent = `00:00:${pad(Math.floor(f / 24))}:${pad(f % 24)}`;
  };
  addEventListener('scroll', tick, { passive: true }); tick();

  // headline words widen on hover, but only as far as their line still fits (no reflow/jump)
  const lineFits = (w, v) => {
    w.style.transition = 'none'; w.style.fontVariationSettings = `"wdth" ${v}`;
    const ln = w.closest('.ln > span'), ok = ln.scrollWidth <= ln.clientWidth;
    w.style.fontVariationSettings = ''; void w.offsetWidth; w.style.transition = '';
    return ok;
  };
  if (matchMedia('(hover:hover)').matches) {
    const h1 = document.querySelector('h1');
    h1.addEventListener('mouseover', e => {
      const w = e.target.closest('.w'); if (!w || w.contains(e.relatedTarget)) return;
      const v = [125, 115, 105, 95, 85].find(v => lineFits(w, v));
      if (v) w.style.fontVariationSettings = `"wdth" ${v}`;
    });
    h1.addEventListener('mouseout', e => { const w = e.target.closest('.w'); if (w && !w.contains(e.relatedTarget)) w.style.fontVariationSettings = ''; });
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const desktop = matchMedia('(min-width: 901px)');

  // section headings: one mask reveal each, once
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .3 });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));

  // header turns paper-coloured over the burgundy bands
  const bar = document.querySelector('.bar'), dark = [...document.querySelectorAll('.services,.contact')];
  const barTone = () => bar.classList.toggle('inv', dark.some(s => { const r = s.getBoundingClientRect(); return r.top < 40 && r.bottom > 40; }));
  addEventListener('scroll', barTone, { passive: true }); barTone();

  // works: scroll through the pinned stage cuts from project to project
  const works = document.querySelector('.works'), items = [...works.querySelectorAll('.work')];
  const clips = [...works.querySelectorAll('.clips span')], count = works.querySelector('.count b'), pp = works.querySelector('.pp');
  let active = -1, paused = reduced;
  const vids = items.map(w => w.querySelector('video'));
  if (reduced) vids.forEach(v => v.controls = true);
  const play = v => { if (!paused) { v.preload = 'auto'; v.play().catch(() => {}); } };
  function setActive(i) {
    if (i === active) return;
    active = i;
    items.forEach((w, k) => { w.classList.toggle('on', k === i); w.inert = k !== i; if (k !== i) vids[k].pause(); });
    clips.forEach((c, k) => c.classList.toggle('done', k < i));
    count.textContent = String(i + 1).padStart(2, '0');
  }
  function stage() {
    if (!desktop.matches) return;
    const r = works.getBoundingClientRect(), span = r.height - innerHeight;
    const p = Math.min(.999, Math.max(0, -r.top / span));
    setActive(Math.floor(p * items.length));
    if (r.bottom < 0 || r.top > innerHeight) vids[active]?.pause(); else play(vids[active]);
  }
  vids.forEach((v, k) => v.addEventListener('timeupdate', () => clips[k] && clips[k].style.setProperty('--p', v.currentTime / v.duration || 0)));
  pp.addEventListener('click', () => {
    paused = !paused; pp.setAttribute('aria-pressed', paused); pp.textContent = paused ? t('play') : t('pause');
    paused ? vids[active].pause() : play(vids[active]);
  });
  // mobile: each video plays only while it is on screen
  const vio = new IntersectionObserver(es => es.forEach(e => { if (desktop.matches) return; e.isIntersecting ? play(e.target) : e.target.pause(); }), { threshold: .5 });
  vids.forEach(v => vio.observe(v));
  const mode = () => { if (desktop.matches) { active = -1; stage(); } else items.forEach(w => { w.classList.add('on'); w.inert = false; }); };
  desktop.addEventListener('change', mode); mode();
  addEventListener('scroll', stage, { passive: true });

  // copy email
  const copy = document.querySelector('.copy');
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText('contact@santorinni.net'); copy.textContent = t('copied'); }
    catch { copy.textContent = 'contact@santorinni.net'; }
    setTimeout(() => copy.textContent = t('copy'), 2000);
  });

  // night mode
  const tb = document.querySelector('.theme'), meta = document.querySelector('meta[name=theme-color]');
  const syncTheme = () => {
    const dark = root.dataset.theme === 'dark';
    tb.setAttribute('aria-pressed', dark); tb.querySelector('span').textContent = dark ? t('day') : t('night');
    tb.setAttribute('aria-label', dark ? t('toDay') : t('toNight'));
    meta.content = getComputedStyle(root).getPropertyValue('--paper').trim();
    dispatchEvent(new Event('themechange'));
  };
  tb.addEventListener('click', () => { root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'; localStorage.setItem('theme', root.dataset.theme); syncTheme(); });
  syncTheme();
  addEventListener('langchange', () => {
    syncTheme();
    pp.textContent = paused ? t('play') : t('pause'); copy.textContent = t('copy');
    btn.textContent = menu.classList.contains('open') ? t('close') : t('menu');
  });
  if (lang === 'en') dispatchEvent(new Event('langchange'));

  // magnetic buttons (pointer devices only)
  if (matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)').matches) {
    document.querySelectorAll('.btn').forEach(b => {
      b.addEventListener('pointermove', e => {
        const r = b.getBoundingClientRect();
        b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .25}px,${(e.clientY - r.top - r.height / 2) * .35}px)`;
      });
      b.addEventListener('pointerleave', () => b.style.transform = '');
    });
  }
})();
