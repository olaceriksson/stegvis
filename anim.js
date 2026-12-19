/* Stegvis – animerade övningar.
   En streckfigur i sidovy styrs av nyckelpositioner (höft, bål-vinkel, fötter, händer).
   Knän och armbågar räknas fram med invers kinematik, så att fötter och händer
   står still där de ska medan kroppen rör sig.
   StegvisAnim.mount(el, id) startar en loopande animation i el.
   StegvisAnim.has(id) säger om övningen har en animation. */
{
  const L = { torso: 40, shoulder: 34, neck: 11, head: 8, thigh: 30, shin: 30, foot: 12, upper: 22, fore: 20 };
  const W = 200, H = 160, G = 150; // bredd, höjd, golvets y
  const rad = d => d * Math.PI / 180;
  const dir = a => [Math.sin(rad(a)), Math.cos(rad(a))];     // 0 = rakt ner, 90 = framåt
  const up = a => [Math.sin(rad(a)), -Math.cos(rad(a))];     // 0 = rakt upp, 90 = framåt
  const add = (p, v, k) => [p[0] + v[0] * k, p[1] + v[1] * k];

  // Två leder: a (fast), b (mål). s väljer åt vilket håll mittleden böjs.
  function ik(a, b, l1, l2, s) {
    let dx = b[0] - a[0], dy = b[1] - a[1];
    let d = Math.hypot(dx, dy) || 0.001;
    const max = l1 + l2 - 0.01;
    let end = b;
    if (d > max) { end = [a[0] + dx / d * max, a[1] + dy / d * max]; dx = end[0] - a[0]; dy = end[1] - a[1]; d = max; }
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const ux = dx / d, uy = dy / d;
    return { mid: [a[0] + ux * x + s * h * -uy, a[1] + uy * x + s * h * ux], end };
  }

  function solve(p) {
    const hip = p.hip;
    const t = up(p.t);
    const neck = add(hip, t, L.torso);
    const sh = add(hip, t, L.shoulder);
    const head = add(neck, t, L.neck);
    const legs = p.f.map((f, i) => {
      let knee, ankle;
      if (f.length > 3) { knee = [f[3], f[4]]; ankle = [f[0], f[1]]; }
      else { const r = ik(hip, [f[0], f[1]], L.thigh, L.shin, p.kb[i]); knee = r.mid; ankle = r.end; }
      return { knee, ankle, toe: add(ankle, dir(f[2]), L.foot) };
    });
    const arms = p.h.map((h, i) => { const r = ik(sh, h, L.upper, L.fore, p.ab[i]); return { elbow: r.mid, hand: r.end }; });
    return { hip, neck, sh, head, legs, arms };
  }

  // fyll i standardvärden så att alla positioner kan interpoleras
  function norm(p) {
    const q = { kb: [-1, -1], ab: [1, 1], ...p };
    if (!q.h) { const sh = add(q.hip, up(q.t), L.shoulder); q.h = [[sh[0] + 3, sh[1] + 40], [sh[0] - 3, sh[1] + 40]]; }
    return q;
  }

  const lerp = (a, b, k) => typeof a === 'number' ? a + (b - a) * k : a.map((x, i) => lerp(x, b[i], k));
  const ease = k => 0.5 - Math.cos(Math.PI * k) / 2;

  function blend(a, b, k) {
    const out = { kb: b.kb, ab: b.ab, hip: lerp(a.hip, b.hip, k), t: lerp(a.t, b.t, k), h: lerp(a.h, b.h, k) };
    out.f = a.f.map((fa, i) => {
      const fb = b.f[i];
      if (fa.length > 3 && fb.length > 3) return lerp(fa, fb, k);
      return lerp(fa.slice(0, 3), fb.slice(0, 3), k);
    });
    return out;
  }

  /* ---------- övningarna ----------
     hip: [x,y]  t: bålens vinkel (0 upprätt, 90 framåtlutad/liggande med huvudet framåt, -90 huvudet bakåt)
     f: fötter [x, y, fotvinkel (90 = tårna framåt), (knä x, knä y)]  – första är närmaste benet
     h: händer [x,y]  kb/ab: böjriktning för knä/armbåge
     seq: [position, sekunder dit, sekunder paus] */
  const hipsHands = (x, y) => [[x + 5, y + 2], [x - 2, y + 2]];
  const EX = {
    squat: {
      poses: {
        up: { hip: [95, 86], t: 0, f: [[100, 146, 90], [96, 146, 90]], h: [[134, 52], [130, 52]] },
        down: { hip: [76, 113], t: 40, f: [[100, 146, 90], [96, 146, 90]], h: [[139, 84], [135, 84]] }
      },
      seq: [['up', 0, 0.5], ['down', 1.6, 0.3], ['up', 1.1, 0.4]]
    },
    lunge: {
      poses: {
        up: { hip: [108, 86], t: 0, f: [[110, 146, 90], [106, 146, 90]], h: hipsHands(108, 86) },
        down: { hip: [92, 116], t: 4, f: [[110, 146, 90], [50, 140, 30]], h: hipsHands(92, 116) }
      },
      seq: [['up', 0, 0.5], ['down', 1.4, 0.3], ['up', 1.1, 0.4]]
    },
    split: {
      props: [{ r: [26, 120, 46, 30] }],
      poses: {
        up: { hip: [102, 92], t: 6, f: [[120, 146, 90], [54, 116, -90]], h: hipsHands(102, 92) },
        down: { hip: [96, 118], t: 14, f: [[120, 146, 90], [54, 116, -90]], h: hipsHands(96, 118) }
      },
      seq: [['up', 0, 0.4], ['down', 1.5, 0.3], ['up', 1.1, 0.4]]
    },
    rdl: {
      poses: {
        up: { hip: [98, 86], t: 0, f: [[100, 146, 90], [94, 146, 90]], h: [[101, 88], [97, 88]] },
        down: { hip: [90, 92], t: 80, f: [[100, 146, 90], [34, 100, 0]], h: [[126, 126], [122, 126]] }
      },
      seq: [['up', 0, 0.5], ['down', 1.8, 0.4], ['up', 1.3, 0.4]]
    },
    bridge: {
      poses: {
        down: { hip: [100, 140], t: -93, f: [[140, 146, 90], [150, 112, 70]], h: [[100, 146], [96, 146]], ab: [-1, -1] },
        up: { hip: [100, 118], t: -119, f: [[140, 146, 90], [152, 92, 70]], h: [[96, 146], [92, 146]], ab: [-1, -1] }
      },
      seq: [['down', 0, 0.4], ['up', 1.1, 1.2], ['down', 1.4, 0.3]]
    },
    calf: {
      props: [{ r: [98, 140, 60, 10] }],
      poses: {
        down: { hip: [90, 87], t: 0, f: [[91, 146, 118], [88, 146, 118]], h: hipsHands(90, 87) },
        up: { hip: [97, 70], t: 0, f: [[98, 129, 20], [95, 129, 20]], h: hipsHands(97, 70) }
      },
      seq: [['down', 0, 0.3], ['up', 0.9, 0.3], ['down', 1.8, 0.3]]
    },
    soleus: {
      props: [{ r: [98, 140, 60, 10] }],
      poses: {
        down: { hip: [82, 95], t: 6, f: [[91, 146, 118], [88, 146, 118]], h: hipsHands(83, 95) },
        up: { hip: [88, 79], t: 6, f: [[98, 129, 20], [95, 129, 20]], h: hipsHands(89, 79) }
      },
      seq: [['down', 0, 0.3], ['up', 0.9, 0.3], ['down', 1.8, 0.3]]
    },
    sideplank: {
      poses: {
        down: { hip: [112, 140], t: -66, f: [[162, 146, 150], [162, 142, 150]], h: [[92, 146], [114, 138]], ab: [-1, 1] },
        up: { hip: [112, 130], t: -74, f: [[162, 146, 150], [162, 142, 150]], h: [[92, 146], [114, 128]], ab: [-1, 1] }
      },
      seq: [['down', 0, 0.3], ['up', 1.0, 2.2], ['down', 1.0, 0.3]]
    },
    deadbug: {
      poses: {
        start: { hip: [110, 138], t: -92, f: [[140, 108, 90], [136, 108, 90]], h: [[72, 98], [68, 98]] },
        leg: { hip: [110, 138], t: -92, f: [[168, 132, 100], [136, 108, 90]], h: [[72, 98], [28, 136]] },
        arm: { hip: [110, 138], t: -92, f: [[140, 108, 90], [166, 132, 100]], h: [[30, 138], [68, 98]] }
      },
      seq: [['start', 0, 0.4], ['leg', 1.4, 0.3], ['start', 1.1, 0.4], ['arm', 1.4, 0.3], ['start', 1.1, 0.4]]
    },
    stepdown: {
      props: [{ r: [58, 126, 60, 24] }],
      poses: {
        up: { hip: [98, 64], t: 4, f: [[100, 122, 90], [108, 114, 90]], h: [[134, 34], [130, 34]] },
        down: { hip: [88, 94], t: 26, f: [[100, 122, 90], [124, 140, 90]], h: [[140, 66], [136, 66]] }
      },
      seq: [['up', 0, 0.4], ['down', 1.6, 0.2], ['up', 1.1, 0.4]]
    },
    stepup: {
      props: [{ r: [112, 120, 56, 30] }],
      poses: {
        low: { hip: [100, 90], t: 10, f: [[130, 116, 90], [96, 146, 90]], h: hipsHands(100, 90) },
        high: { hip: [128, 58], t: 2, f: [[130, 116, 90], [126, 104, 90]], h: hipsHands(128, 58) }
      },
      seq: [['low', 0, 0.4], ['high', 1.1, 0.3], ['low', 1.3, 0.4]]
    },
    pogo: {
      poses: {
        down: { hip: [98, 88], t: 2, f: [[100, 146, 60], [96, 146, 60]], h: [[108, 92], [92, 92]] },
        up: { hip: [98, 74], t: 2, f: [[100, 134, 20], [96, 134, 20]], h: [[108, 78], [92, 78]] }
      },
      seq: [['down', 0, 0], ['up', 0.18, 0], ['down', 0.18, 0.05], ['up', 0.18, 0], ['down', 0.18, 0.05], ['up', 0.18, 0], ['down', 0.18, 0.6]]
    },
    skips: {
      poses: {
        a: { hip: [96, 82], t: 4, f: [[118, 112, 60], [94, 146, 40]], h: [[82, 96], [128, 62]] },
        b: { hip: [104, 82], t: 4, f: [[102, 146, 40], [124, 112, 60]], h: [[134, 62], [86, 96]] }
      },
      seq: [['a', 0, 0.1], ['b', 0.45, 0.1], ['a', 0.45, 0.1]]
    },
    birddog: {
      poses: {
        start: { hip: [80, 108], t: 90, f: [[52, 144, 180], [48, 144, 180]], h: [[121, 146], [117, 146]] },
        reach: { hip: [80, 108], t: 90, f: [[52, 144, 180], [22, 106, -90]], h: [[160, 102], [117, 146]] }
      },
      seq: [['start', 0, 0.5], ['reach', 1.3, 1.2], ['start', 1.1, 0.4]]
    },
    clam: {
      poses: {
        shut: { hip: [110, 134], t: -90, f: [[116, 146, 180, 138, 142], [112, 144, 180, 136, 138]], h: [[96, 132], [42, 144]], ab: [-1, 1] },
        open: { hip: [110, 134], t: -90, f: [[116, 146, 180, 138, 142], [112, 144, 180, 130, 108]], h: [[96, 132], [42, 144]], ab: [-1, 1] }
      },
      seq: [['shut', 0, 0.4], ['open', 1.0, 0.5], ['shut', 1.3, 0.3]]
    },
    monster: {
      band: true,
      poses: {
        a: { hip: [96, 92], t: 0, f: [[114, 146, 90], [78, 146, -90]], kb: [-1, 1], h: hipsHands(96, 92) },
        b: { hip: [104, 92], t: 0, f: [[130, 146, 90], [78, 146, -90]], kb: [-1, 1], h: hipsHands(104, 92) },
        c: { hip: [112, 92], t: 0, f: [[130, 146, 90], [94, 146, -90]], kb: [-1, 1], h: hipsHands(112, 92) }
      },
      seq: [['a', 0, 0.3], ['b', 0.8, 0.2], ['c', 0.8, 0.3], ['b', 0.8, 0.2], ['a', 0.8, 0.3]]
    },
    wallsit: {
      props: [{ l: [60, 20, 60, 150] }],
      poses: {
        stand: { hip: [70, 88], t: 0, f: [[102, 146, 90], [98, 146, 90]], h: [[74, 126], [70, 126]] },
        sit: { hip: [70, 114], t: 0, f: [[102, 146, 90], [98, 146, 90]], h: [[96, 112], [92, 112]] }
      },
      seq: [['stand', 0, 0.4], ['sit', 1.5, 3], ['stand', 1.3, 0.4]]
    },
    isocalf: {
      poses: {
        down: { hip: [98, 86], t: 0, f: [[100, 146, 90], [84, 122, 30]], h: hipsHands(98, 86) },
        up: { hip: [99, 75], t: 0, f: [[100, 135, 20], [85, 111, 30]], h: hipsHands(99, 75) }
      },
      seq: [['down', 0, 0.3], ['up', 0.9, 3], ['down', 1.0, 0.3]]
    },
    tibialis: {
      props: [{ l: [58, 20, 58, 150] }],
      poses: {
        down: { hip: [74, 90], t: -12, f: [[100, 146, 90], [96, 146, 90]], h: [[70, 128], [66, 128]] },
        up: { hip: [74, 90], t: -12, f: [[100, 146, 140], [96, 146, 140]], h: [[70, 128], [66, 128]] }
      },
      seq: [['down', 0, 0.3], ['up', 0.7, 0.4], ['down', 1.0, 0.3]]
    },
    rathleff: {
      props: [{ r: [104, 140, 12, 6], round: 3 }],
      poses: {
        down: { hip: [98, 86], t: 0, f: [[100, 146, 78], [84, 122, 30]], h: hipsHands(98, 86) },
        up: { hip: [100, 70], t: 0, f: [[101, 130, 30], [86, 106, 30]], h: hipsHands(100, 70) }
      },
      seq: [['down', 0, 0.3], ['up', 1.4, 0.9], ['down', 1.4, 0.3]]
    },
    nordic: {
      props: [{ r: [46, 130, 18, 6], round: 2 }],
      poses: {
        up: { hip: [90, 116], t: 0, f: [[58, 140, 180], [54, 140, 180]], h: [[104, 84], [100, 84]] },
        down: { hip: [116, 131], t: 60, f: [[58, 140, 180], [54, 140, 180]], h: [[150, 146], [146, 146]] }
      },
      seq: [['up', 0, 0.5], ['down', 2.6, 0.4], ['up', 1.4, 0.5]]
    },
    balance: {
      poses: {
        mid: { hip: [96, 88], t: 2, f: [[98, 146, 90], [100, 128, 60]], h: [[118, 96], [74, 96]] },
        front: { hip: [94, 90], t: -6, f: [[98, 146, 90], [134, 146, 60]], h: [[118, 96], [74, 96]] },
        back: { hip: [98, 90], t: 14, f: [[98, 146, 90], [58, 146, 30]], h: [[118, 96], [74, 96]] }
      },
      seq: [['mid', 0, 0.3], ['front', 0.9, 0.3], ['mid', 0.8, 0.2], ['back', 0.9, 0.3], ['mid', 0.8, 0.3]]
    }
  };

  for (const ex of Object.values(EX)) {
    for (const k in ex.poses) ex.poses[k] = norm(ex.poses[k]);
    ex.total = ex.seq.reduce((a, s) => a + s[1] + s[2], 0);
  }

  function poseAt(ex, time) {
    let t = time % ex.total, prev = ex.poses[ex.seq[0][0]];
    for (const [name, dur, hold] of ex.seq) {
      const p = ex.poses[name];
      if (t < dur) return blend(prev, p, ease(t / dur));
      t -= dur;
      if (t < hold) return p;
      t -= hold;
      prev = p;
    }
    return prev;
  }

  /* ---------- ritning ---------- */
  const NS = 'http://www.w3.org/2000/svg';
  const seg = (a, b) => `M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}`;

  function draw(svg, ex, pose) {
    const s = solve(pose);
    const path = (i) => {
      const lg = s.legs[i], ar = s.arms[i];
      return {
        leg: seg(s.hip, lg.knee) + seg(lg.knee, lg.ankle).replace('M', 'M') + seg(lg.ankle, lg.toe),
        arm: seg(s.sh, ar.elbow) + seg(ar.elbow, ar.hand)
      };
    };
    const far = path(1), near = path(0);
    svg.querySelector('.far-leg').setAttribute('d', far.leg);
    svg.querySelector('.far-arm').setAttribute('d', far.arm);
    svg.querySelector('.near-leg').setAttribute('d', near.leg);
    svg.querySelector('.near-arm').setAttribute('d', near.arm);
    svg.querySelector('.torso').setAttribute('d', seg(s.hip, s.neck));
    const hd = svg.querySelector('.head');
    hd.setAttribute('cx', s.head[0].toFixed(1)); hd.setAttribute('cy', s.head[1].toFixed(1));
    const band = svg.querySelector('.band');
    if (band) band.setAttribute('d', seg(s.legs[0].knee, s.legs[1].knee) + seg(s.legs[0].ankle, s.legs[1].ankle));
  }

  function build(ex, label) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('class', 'animfig');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', label || 'Animation av övningen');
    const props = (ex.props || []).map(p => p.r
      ? `<rect x="${p.r[0]}" y="${p.r[1]}" width="${p.r[2]}" height="${p.r[3]}" rx="${p.round || 2}" class="prop"/>`
      : `<path d="M${p.l[0]} ${p.l[1]}L${p.l[2]} ${p.l[3]}" class="prop-line"/>`).join('');
    svg.innerHTML = `<path d="M8 ${G}L${W - 8} ${G}" class="floor"/>${props}
      <path class="far-leg limb far"/><path class="far-arm limb far"/>
      ${ex.band ? '<path class="band"/>' : ''}
      <path class="torso"/><circle class="head" r="${L.head}"/>
      <path class="near-leg limb"/><path class="near-arm limb"/>`;
    return svg;
  }

  const players = new Set();
  let raf = 0;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function loop(now) {
    raf = 0;
    for (const p of [...players]) {
      if (!p.svg.isConnected) { players.delete(p); continue; }
      if (p.paused || document.hidden) continue;
      if (p.start == null) p.start = now - p.offset * 1000;
      draw(p.svg, p.ex, poseAt(p.ex, (now - p.start) / 1000));
    }
    if (players.size) raf = requestAnimationFrame(loop);
  }

  function mount(el, id, opts) {
    const ex = EX[id];
    if (!ex || !el) return null;
    opts = opts || {};
    el.textContent = '';
    const svg = build(ex, opts.label);
    el.appendChild(svg);
    const p = { svg, ex, start: null, offset: 0, paused: calm() && !opts.force };
    // stillbild: mittläget, där rörelsen syns bäst
    draw(svg, ex, ex.poses[ex.seq[1] ? ex.seq[1][0] : ex.seq[0][0]]);
    players.add(p);
    if (!raf) raf = requestAnimationFrame(loop);
    return {
      play() { p.paused = false; p.start = null; if (!raf) raf = requestAnimationFrame(loop); },
      pause() { p.paused = true; },
      get paused() { return p.paused; }
    };
  }

  // stillbild av en position, för test och översikt
  function still(id, pose) {
    const ex = EX[id];
    const svg = build(ex);
    draw(svg, ex, ex.poses[pose]);
    return svg;
  }

  window.StegvisAnim = { mount, still, has: id => !!EX[id], ids: Object.keys(EX), poses: id => Object.keys(EX[id].poses) };
}
