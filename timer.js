/* Stegvis – passtimer.
   StegvisTimer.open(session, plan, onSave) visar en helskärmstimer som guidar genom passets segment
   med röst, pip och vibration. onSave({ done, rpe, pain, seconds }) anropas när passet loggas. */
{
  const S = window.Stegvis;
  const KEY = 'stegvis.timer';
  const PREF = 'stegvis.timerPrefs';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = sec => { sec = Math.max(0, Math.round(sec)); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
  const KIND = {
    warm: { name: 'Uppvärmning', bg: '#1f4fd1' }, cool: { name: 'Nedvarvning', bg: '#1f4fd1' },
    run: { name: 'Spring', bg: '#2f8a4e' }, easy: { name: 'Lugnt', bg: '#2f8a4e' },
    walk: { name: 'Gå', bg: '#4a5361' }, rest: { name: 'Vila', bg: '#4a5361' },
    hard: { name: 'Fart', bg: '#c8432b' }, work: { name: 'Styrka', bg: '#6b44b8' }, hold: { name: 'Håll', bg: '#6b44b8' }
  };

  let prefs = { voice: true, beep: true, anim: true };
  try { Object.assign(prefs, JSON.parse(localStorage.getItem(PREF)) || {}); } catch (e) { }

  let t = null;      // aktiv timer
  let root = null;   // overlay
  let audio = null;
  let lock = null;
  let tick = null;

  /* ---------- ljud, röst, vibration ---------- */
  function beep(freq, ms, vol) {
    if (!prefs.beep) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = freq; o.type = 'sine';
      g.gain.setValueAtTime(vol || 0.25, audio.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + ms / 1000);
      o.connect(g).connect(audio.destination);
      o.start(); o.stop(audio.currentTime + ms / 1000 + 0.02);
    } catch (e) { }
  }
  let svVoice = null;
  function say(text) {
    if (!prefs.voice || !('speechSynthesis' in window)) return;
    try {
      if (!svVoice) svVoice = speechSynthesis.getVoices().find(v => /^sv/i.test(v.lang)) || null;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'sv-SE'; if (svVoice) u.voice = svVoice; u.rate = 1.02;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) { }
  }
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { } };
  async function wake() { try { if ('wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch (e) { } }
  function unwake() { try { lock && lock.release(); } catch (e) { } lock = null; }

  function spokenLength(sec) {
    if (!sec) return '';
    if (sec < 60) return `${sec} sekunder`;
    const m = Math.round(sec / 60);
    return m === 1 ? '1 minut' : `${m} minuter`;
  }

  function announce(seg) {
    const tone = seg.kind === 'hard' || seg.kind === 'run' ? 880 : seg.kind === 'work' || seg.kind === 'hold' ? 740 : 520;
    beep(tone, 450, 0.3);
    buzz(seg.kind === 'hard' || seg.kind === 'run' ? [300, 120, 300] : [200]);
    const len = seg.sec ? spokenLength(seg.sec) : '';
    say(seg.kind === 'work' ? `${seg.label}. ${seg.note.split('·')[1] || ''}` : `${seg.label}${len ? ', ' + len : ''}`);
  }

  /* ---------- tillstånd ---------- */
  const now = () => Date.now();
  const elapsed = () => t.paused ? t.pausedAt : now() - t.segStart;
  const seg = () => t.segs[t.i];
  const total = () => t.segs.reduce((a, s) => a + s.sec, 0);
  const persist = () => { try { if (t && t.phase === 'run') localStorage.setItem(KEY, JSON.stringify({ sid: t.sid, i: t.i, segStart: t.segStart, paused: t.paused, pausedAt: t.pausedAt, startedAt: t.startedAt, active: t.active, warned: [...t.warned] })); } catch (e) { } };
  const forget = () => { try { localStorage.removeItem(KEY); } catch (e) { } };

  function go(i, silent) {
    t.active += t.i < t.segs.length ? Math.min(elapsed(), (seg().sec || 1e9) * 1000) : 0;
    t.i = i;
    t.segStart = now();
    t.pausedAt = 0;
    t.paused = false;
    t.warned = new Set();
    if (t.i >= t.segs.length) { finish(); return; }
    if (!silent) announce(seg());
    persist();
    render();
  }

  function step() {
    if (!t || t.phase !== 'run' || t.paused) return;
    let s = seg();
    let moved = false;
    // ta igen tid om fliken har legat i bakgrunden
    while (s && s.sec && now() - t.segStart >= s.sec * 1000) {
      const over = now() - t.segStart - s.sec * 1000;
      t.active += s.sec * 1000;
      t.i++;
      t.segStart = now() - over;
      t.warned = new Set();
      moved = true;
      s = seg();
    }
    if (t.i >= t.segs.length) { finish(); return; }
    if (moved) { announce(s); persist(); render(); return; }
    if (s.sec) {
      const left = Math.ceil((s.sec * 1000 - elapsed()) / 1000);
      if (left <= 3 && left >= 1 && !t.warned.has(left)) { t.warned.add(left); beep(660, 120, 0.2); }
      if (s.sec >= 360 && !t.warned.has('half') && elapsed() >= s.sec * 500) { t.warned.add('half'); say('Halvvägs'); }
      if (s.sec >= 600 && !t.warned.has('min') && left <= 60 && left > 3) { t.warned.add('min'); say('En minut kvar'); }
    }
    paint();
  }

  /* ---------- gränssnitt ---------- */
  function ensureRoot() {
    if (root) return;
    root = document.createElement('div');
    root.id = 'timer';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Passtimer');
    document.body.appendChild(root);
    root.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onVis);
  }

  function close() {
    clearInterval(tick); tick = null;
    unwake();
    try { speechSynthesis.cancel(); } catch (e) { }
    if (root) { root.removeEventListener('click', onClick); root.remove(); root = null; }
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onVis);
    document.body.style.overflow = '';
    t = null;
  }

  function onVis() { if (document.visibilityState === 'visible' && t && t.phase === 'run') { wake(); step(); } }

  function onKey(e) {
    if (!t || t.phase !== 'run') return;
    if (e.key === ' ') { e.preventDefault(); togglePause(); }
    else if (e.key === 'ArrowRight') go(t.i + 1);
    else if (e.key === 'ArrowLeft') go(Math.max(0, t.i - 1));
  }

  function togglePause() {
    if (seg().kind === 'work') { go(t.i + 1); return; }
    if (t.paused) { t.segStart = now() - t.pausedAt; t.paused = false; say('Fortsätter'); }
    else { t.pausedAt = now() - t.segStart; t.paused = true; try { speechSynthesis.cancel(); } catch (e) { } }
    persist(); render();
  }

  function prefsHtml() {
    return `<div class="tm-prefs">
      <button class="tm-chip ${prefs.voice ? 'on' : ''}" data-t="voice" aria-pressed="${prefs.voice}">Röst</button>
      <button class="tm-chip ${prefs.beep ? 'on' : ''}" data-t="beep" aria-pressed="${prefs.beep}">Pip</button>
      ${window.StegvisAnim && t && t.segs.some(x => x.ex) ? `<button class="tm-chip ${prefs.anim ? 'on' : ''}" data-t="anim" aria-pressed="${prefs.anim}">Rörelse</button>` : ''}</div>`;
  }

  const showAnim = s => prefs.anim && s.ex && window.StegvisAnim && StegvisAnim.has(s.ex);

  function render() {
    if (!t || !root) return;
    try { draw(); } finally { if (root) root.querySelectorAll('.tm-anim[data-ex]').forEach(el => StegvisAnim.mount(el, el.dataset.ex, { label: 'Så gör du ' + el.closest('.tm-main').querySelector('.tm-label').textContent })); }
  }

  function draw() {
    document.body.style.overflow = 'hidden';
    if (t.phase === 'intro') {
      const tot = total();
      root.style.background = '#16181d';
      root.innerHTML = `<div class="tm-in">
        <div class="tm-top"><span>${esc(t.session.title)}</span><button class="tm-x" data-t="close" aria-label="Stäng">✕</button></div>
        <h2 class="tm-h">Redo?</h2>
        <p class="tm-sub">${t.segs.length} delar · ca ${Math.round(tot / 60)} min${t.segs.some(s => s.kind === 'work') ? ' plus tiden för dina repetitioner' : ''}</p>
        <ol class="tm-list">${t.segs.map(s => `<li><i style="background:${KIND[s.kind].bg}"></i><span>${esc(s.label)}</span><b>${s.sec ? fmt(s.sec) : esc((s.note.split('·')[1] || '').trim())}</b></li>`).join('')}</ol>
        ${prefsHtml()}
        <p class="tm-hint">Rösten säger till när det är dags att byta. Skärmen hålls tänd. Om telefonen låser sig kan ljudet utebli, men timern räknar rätt när du öppnar den igen.</p>
        <button class="tm-big" data-t="start">Starta passet</button></div>`;
      return;
    }
    if (t.phase === 'done') {
      root.style.background = '#16181d';
      const opts = (arr, sel, suf) => arr.map(v => `<option value="${v}" ${String(v) === String(sel) ? 'selected' : ''}>${v === '' ? '–' : v + suf}</option>`).join('');
      root.innerHTML = `<div class="tm-in">
        <div class="tm-top"><span>${esc(t.session.title)}</span><button class="tm-x" data-t="close" aria-label="Stäng">✕</button></div>
        <h2 class="tm-h">${t.early ? 'Passet avslutat' : 'Bra jobbat!'}</h2>
        <p class="tm-sub">${fmt(t.active / 1000)} aktiv tid${t.early ? ` · ${t.i} av ${t.segs.length} delar` : ''}</p>
        <div class="tm-log">
          <label>Hur ansträngande var det?<select id="tm-rpe">${opts(['', 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], '', '/10')}</select></label>
          <label>Hade du ont någonstans?<select id="tm-pain">${opts([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0, '/10')}</select></label>
          <p class="tm-hint">Smärta upp till 3/10 är okej om den har lagt sig till i morgon. Mer än så – appen föreslår att du håller igen.</p>
        </div>
        <button class="tm-big" data-t="save">Spara i loggen</button>
        <button class="tm-link" data-t="close">Stäng utan att spara</button></div>`;
      return;
    }
    const s = seg();
    const nx = t.segs[t.i + 1];
    root.style.background = KIND[s.kind].bg;
    root.innerHTML = `<div class="tm-in run">
      <div class="tm-top"><span>${esc(t.session.title)}</span><button class="tm-x" data-t="stop" aria-label="Avsluta passet">✕</button></div>
      <div class="tm-bar" aria-hidden="true"><i id="tm-all"></i></div>
      <div class="tm-main" aria-live="polite">
        <p class="tm-kind">${esc([KIND[s.kind].name === s.label ? '' : KIND[s.kind].name, t.paused ? 'Pausad' : ''].filter(Boolean).join(' · ')) || '&nbsp;'}</p>
        <h2 class="tm-label">${esc(s.label)}</h2>
        ${showAnim(s) && s.kind !== 'rest' ? `<div class="tm-anim" data-ex="${esc(s.ex)}"></div>` : ''}
        ${s.kind === 'work'
          ? `<p class="tm-reps">${esc((s.note.split('·')[1] || '').trim())}</p><p class="tm-note">${esc(s.note.split('·')[0])}</p>${s.how ? `<p class="tm-how">${esc(s.how)}</p>` : ''}`
          : `<p class="tm-clock" id="tm-clock">${fmt(s.sec - elapsed() / 1000)}</p><div class="tm-seg" aria-hidden="true"><i id="tm-seg"></i></div><p class="tm-note">${esc(s.note)}</p>${showAnim(s) && s.kind === 'rest' ? `<div class="tm-anim small" data-ex="${esc(s.ex)}"></div>` : ''}`}
      </div>
      <p class="tm-next">${nx && /^Nästa/.test(s.note) ? '' : nx ? `Sedan: <b>${esc(nx.label)}</b> ${nx.sec ? fmt(nx.sec) : ''}` : 'Sista delen!'}</p>
      <div class="tm-ctl">
        <button class="tm-sm" data-t="prev" aria-label="Föregående del" ${t.i === 0 ? 'disabled' : ''}>‹</button>
        <button class="tm-play" data-t="pause">${s.kind === 'work' ? 'Klar' : t.paused ? 'Fortsätt' : 'Paus'}</button>
        <button class="tm-sm" data-t="next" aria-label="Hoppa till nästa del">›</button>
      </div>
      <p class="tm-tot" id="tm-tot"></p>
      ${prefsHtml()}
      <div class="tm-confirm" id="tm-confirm" hidden><p>Avsluta passet nu?</p><button class="tm-big" data-t="end">Avsluta och logga</button><button class="tm-link" data-t="resume">Fortsätt träna</button></div>
    </div>`;
    paint();
  }

  function paint() {
    if (!t || t.phase !== 'run' || !root) return;
    const s = seg();
    const el = elapsed() / 1000;
    const clock = root.querySelector('#tm-clock');
    if (clock) clock.textContent = fmt(s.sec - el);
    const bar = root.querySelector('#tm-seg');
    if (bar && s.sec) bar.style.width = Math.min(100, el / s.sec * 100) + '%';
    const done = t.segs.slice(0, t.i).reduce((a, x) => a + x.sec, 0) + Math.min(el, s.sec || 0);
    const tot = total();
    const all = root.querySelector('#tm-all');
    if (all) all.style.width = (tot ? done / tot * 100 : 0) + '%';
    const tt = root.querySelector('#tm-tot');
    if (tt) tt.textContent = `Del ${t.i + 1} av ${t.segs.length} · ${fmt(tot - done)} kvar`;
  }

  function finish(early) {
    t.phase = 'done';
    t.early = !!early;
    clearInterval(tick); tick = null;
    unwake(); forget();
    if (!early) { beep(880, 200); setTimeout(() => beep(1175, 400), 220); buzz([200, 100, 200, 100, 400]); say('Passet är klart. Bra jobbat!'); }
    render();
  }

  function begin() {
    t.phase = 'run';
    t.startedAt = now();
    try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) { }
    try { speechSynthesis.getVoices(); } catch (e) { }
    wake();
    t.i = 0; t.segStart = now(); t.active = 0; t.warned = new Set();
    announce(seg());
    persist();
    tick = setInterval(step, 250);
    render();
  }

  function onClick(e) {
    const b = e.target.closest('[data-t]');
    if (!b || !t) return;
    const a = b.dataset.t;
    if (a === 'voice' || a === 'beep' || a === 'anim') {
      prefs[a] = !prefs[a];
      try { localStorage.setItem(PREF, JSON.stringify(prefs)); } catch (er) { }
      if (a === 'anim') { render(); return; }
      b.classList.toggle('on', prefs[a]); b.setAttribute('aria-pressed', prefs[a]);
      return;
    }
    if (a === 'start') begin();
    else if (a === 'close') { forget(); close(); }
    else if (a === 'pause') togglePause();
    else if (a === 'next') go(t.i + 1);
    else if (a === 'prev') go(Math.max(0, t.i - 1));
    else if (a === 'stop') { root.querySelector('#tm-confirm').hidden = false; }
    else if (a === 'resume') { root.querySelector('#tm-confirm').hidden = true; }
    else if (a === 'end') { t.active += Math.min(elapsed(), (seg().sec || 0) * 1000); finish(true); }
    else if (a === 'save') {
      const cb = t.onSave;
      const data = { done: true, rpe: root.querySelector('#tm-rpe').value, pain: root.querySelector('#tm-pain').value, seconds: Math.round(t.active / 1000) };
      close();
      cb && cb(data);
    }
  }

  function open(session, plan, onSave, resume) {
    if (t) close();
    const segs = S.segments(session, plan);
    if (!segs.length) return false;
    t = { session, sid: session.id, segs, onSave, phase: 'intro', i: 0, segStart: 0, paused: false, pausedAt: 0, active: 0, warned: new Set() };
    ensureRoot();
    if (resume) {
      Object.assign(t, { phase: 'run', i: resume.i, segStart: resume.segStart, paused: true, pausedAt: resume.paused ? resume.pausedAt : Math.min(now() - resume.segStart, (segs[resume.i]?.sec || 0) * 1000), startedAt: resume.startedAt, active: resume.active || 0, warned: new Set(resume.warned || []) });
      if (t.i >= segs.length) { finish(); return true; }
      tick = setInterval(step, 250);
    }
    render();
    return true;
  }

  // Ett pass som pågick när sidan laddades om, max 4 timmar gammalt.
  function pending() {
    try {
      const r = JSON.parse(localStorage.getItem(KEY));
      if (r && r.sid && now() - r.startedAt < 4 * 3600e3) return r;
      if (r) forget();
    } catch (e) { }
    return null;
  }

  window.StegvisTimer = { open, pending, forget, canTime: s => S.segments(s, null).length > 0 || s.type === 'strength' };
}
