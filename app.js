/* Stegvis – gränssnitt */
{
  const S = window.Stegvis;
  const KEY = 'stegvis.v1';
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const DEFAULT_PROFILE = {
    age: '', sleep: 'ok', medical: [],
    experience: '', canRun30: '', weeklyKm: '', runsPerWeek: '', longestKm: '', fiveK: '',
    painNow: 'none', painAreas: [], pastInjuries: [],
    goal: '', raceDate: '', targetTime: '', startDate: '',
    days: [1, 3, 6], weekdayMin: 45, longMin: 60, strengthPerWeek: 2, equipment: 'none', crossTrain: false
  };

  let state = { profile: { ...DEFAULT_PROFILE }, step: 0, plan: null, log: {}, view: 'today', week: null, open: null, strPhase: null };

  const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.profile) return s; } catch (e) { } return null; };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ profile: state.profile, plan: state.plan, log: state.log, step: state.step })); } catch (e) { } };

  /* ---------- frågeguiden ---------- */
  const STEPS = [
    { key: 'du', title: 'Du', sub: 'Hälsa och vardag' },
    { key: 'lop', title: 'Löpning', sub: 'Var du står i dag' },
    { key: 'skada', title: 'Skador', sub: 'Nu och senaste året' },
    { key: 'mal', title: 'Mål', sub: 'Vad du vill nå' },
    { key: 'tid', title: 'Tid', sub: 'Din vecka' }
  ];

  const radio = (name, val, items) => `<div class="opts">${items.map(([v, t, s]) => `<label class="opt"><input type="radio" name="${name}" id="${name}-${v}" value="${v}" ${String(val) === String(v) ? 'checked' : ''}><span>${t}${s ? `<small>${s}</small>` : ''}</span></label>`).join('')}</div>`;
  const checks = (name, vals, items, cls = '') => `<div class="opts ${cls}">${items.map(([v, t, s]) => `<label class="opt"><input type="checkbox" name="${name}" id="${name}-${v}" value="${v}" ${vals.map(String).includes(String(v)) ? 'checked' : ''}><span>${t}${s ? `<small>${s}</small>` : ''}</span></label>`).join('')}</div>`;
  const areaItems = Object.entries(S.AREAS).map(([k, v]) => [k, v]);

  function stepHtml(i) {
    const p = state.profile;
    if (i === 0) return `
      <fieldset><legend>Hur gammal är du?</legend>
        <div class="grid2"><label class="f">Ålder<input type="number" id="age" name="age" inputmode="numeric" min="12" max="95" value="${esc(p.age)}" placeholder="t.ex. 38"></label></div>
        <p class="hint">Åldern påverkar hur fort planen ökar. Från 40 år går den lite långsammare, från 50 kommer lättare veckor oftare och från 60 blir det färre löppass och mer fokus på styrka och balans. Under 18 år har planen ett tak för mängden, eftersom skelettet fortfarande växer.</p></fieldset>
      <fieldset><legend>Hur sover du?</legend>
        ${radio('sleep', p.sleep, [['good', 'Bra', '7+ timmar de flesta nätter'], ['ok', 'Okej', 'Ibland för lite'], ['poor', 'Dåligt', 'Ofta under 6 timmar eller orolig sömn']])}</fieldset>
      <fieldset><legend>Gäller något av detta dig?</legend>
        <p class="hint">Kryssa i det som stämmer. Då rekommenderar vi att du pratar med läkare innan du börjar.</p>
        ${checks('medical', p.medical, Object.entries(S.MEDICAL))}</fieldset>`;
    if (i === 1) return `
      <fieldset><legend>Hur mycket har du sprungit?</legend>
        ${radio('experience', p.experience, [['none', 'Aldrig eller länge sedan', 'Jag börjar från noll'], ['new', 'Nybörjare', 'Har sprungit mindre än ett halvår'], ['some', 'Ett tag', '6 månader till 2 år'], ['experienced', 'Van löpare', 'Mer än 2 år, regelbundet']])}</fieldset>
      <fieldset id="fs-run30" ${p.experience === 'none' ? 'hidden' : ''}><legend>Kan du springa 30 minuter utan att gå?</legend>
        ${radio('canRun30', p.canRun30, [['yes', 'Ja'], ['no', 'Nej, inte än']])}</fieldset>
      <fieldset id="fs-volume" ${p.experience === 'none' ? 'hidden' : ''}><legend>De senaste fyra veckorna</legend>
        <div class="grid2">
          <label class="f">Km per vecka (ungefär)<input type="number" id="weeklyKm" name="weeklyKm" inputmode="decimal" min="0" max="200" value="${esc(p.weeklyKm)}" placeholder="t.ex. 15"></label>
          <label class="f">Pass per vecka<input type="number" id="runsPerWeek" name="runsPerWeek" inputmode="numeric" min="0" max="14" value="${esc(p.runsPerWeek)}" placeholder="t.ex. 3"></label>
          <label class="f">Längsta pass (km)<input type="number" id="longestKm" name="longestKm" inputmode="decimal" min="0" max="60" value="${esc(p.longestKm)}" placeholder="t.ex. 8"></label>
        </div>
        <p class="hint">Längsta passet är viktigt: planen låter aldrig ett pass bli mer än 10 % längre än det.</p></fieldset>
      <fieldset id="fs-5k" ${p.experience === 'none' ? 'hidden' : ''}><legend>Tid på 5 km (frivilligt)</legend>
        <div class="grid2"><label class="f">Senaste eller ungefärliga tid<input type="text" id="fiveK" name="fiveK" inputmode="numeric" value="${esc(p.fiveK)}" placeholder="mm:ss, t.ex. 28:30"></label></div>
        <p class="hint">Med en tid kan vi ge fartförslag i min/km. Annars styr du på känsla och andning.</p></fieldset>`;
    if (i === 2) return `
      <fieldset><legend>Har du ont någonstans just nu?</legend>
        ${radio('painNow', p.painNow, [['none', 'Nej', 'Inga besvär'], ['mild', 'Lite', 'Känner av något men kan springa'], ['ongoing', 'Ja', 'Smärta som stoppar eller påverkar löpningen']])}</fieldset>
      <fieldset id="fs-areas" ${p.painNow === 'none' ? 'hidden' : ''}><legend>Var gör det ont?</legend>
        ${checks('painAreas', p.painAreas, areaItems)}</fieldset>
      <fieldset><legend>Skador senaste 12 månaderna</legend>
        <p class="hint">Löparskador som gjort att du behövt vila eller dra ner. Den som har haft en skada är den som oftast får nästa, så vi lägger in förebyggande styrka.</p>
        ${checks('pastInjuries', p.pastInjuries, areaItems)}</fieldset>`;
    if (i === 3) {
      const g = S.GOALS;
      const race = p.goal && g[p.goal] && g[p.goal].race;
      return `
      <fieldset><legend>Vad är ditt mål?</legend>
        ${radio('goal', p.goal, [
          ['5k-first', 'Springa 5 km', 'Hela vägen utan att gå'], ['5k-fast', 'Snabbare 5 km', 'Slå min tid'], ['10k', '10 km', 'Genomföra eller förbättra'],
          ['half', 'Halvmaraton', '21,1 km'], ['marathon', 'Maraton', '42,2 km'], ['health', 'Kondition och hälsa', 'Inget lopp, bara må bra'],
          ['comeback', 'Comeback', 'Tillbaka efter uppehåll eller skada']])}</fieldset>
      <fieldset id="fs-race" ${race ? '' : 'hidden'}><legend>Har du ett lopp inbokat?</legend>
        <div class="grid2">
          <label class="f">Datum (frivilligt)<input type="date" id="raceDate" name="raceDate" value="${esc(p.raceDate)}"></label>
          <label class="f">Måltid (frivilligt)<input type="text" id="targetTime" name="targetTime" value="${esc(p.targetTime)}" placeholder="t.ex. 55:00 eller 1:59:00"></label>
        </div>
        <p class="hint">Utan datum får du en plan i rekommenderad längd. Med datum anpassar vi planen och säger till om tiden är för kort.</p>
        ${raceHint(p)}</fieldset>`;
    }
    return `
      <fieldset><legend>När vill du börja?</legend>
        <label class="f" style="max-width:260px">Startdatum<input type="date" id="startDate" name="startDate" value="${esc(startVal(p.startDate))}" min="${S.dateKey(new Date())}"></label>
        <p class="hint" id="startHint">${startText(startVal(p.startDate))}</p></fieldset>
      <fieldset><legend>Vilka dagar kan du träna?</legend>
        <p class="hint">Välj alla dagar som fungerar. Planen väljer ut löpdagar så att det blir vila mellan passen.</p>
        ${checks('days', p.days, S.DAYS_SHORT.map((d, i) => [i, d]), 'days')}</fieldset>
      <fieldset><legend>Hur mycket tid har du?</legend>
        <div class="grid2">
          <label class="f">Längsta pass en vardag<select id="weekdayMin" name="weekdayMin">${[20, 30, 40, 45, 60, 75, 90].map(v => `<option value="${v}" ${+p.weekdayMin === v ? 'selected' : ''}>${v} min</option>`).join('')}</select></label>
          <label class="f">Längsta pass i helgen<select id="longMin" name="longMin">${[30, 45, 60, 75, 90, 120, 150, 180, 210].map(v => `<option value="${v}" ${+p.longMin === v ? 'selected' : ''}>${v < 60 ? v + ' min' : (v / 60).toString().replace('.', ',') + ' tim'}</option>`).join('')}</select></label>
        </div></fieldset>
      <fieldset><legend>Styrketräning</legend>
        ${radio('strengthPerWeek', p.strengthPerWeek, [['2', '2 pass i veckan', 'Rekommenderas – ca 30 min'], ['1', '1 pass i veckan', 'Bättre än inget'], ['0', 'Ingen styrka', 'Inte rekommenderat']])}
        <p class="hint" style="margin-top:14px">Vad har du tillgång till?</p>
        ${radio('equipment', p.equipment, [['none', 'Inget', 'Kroppsvikt hemma'], ['home', 'Hantlar/gummiband', 'Hemma'], ['gym', 'Gym', 'Skivstång och maskiner']])}</fieldset>
      <fieldset><legend>Alternativ träning</legend>
        ${checks('crossTrain', p.crossTrain ? ['yes'] : [], [['yes', 'Jag vill ha ett valfritt pass utan stötar', 'Cykel, simning eller crosstrainer på en ledig dag']])}</fieldset>`;
  }

  function readForm() {
    const f = $('wizard');
    if (!f) return;
    const p = state.profile;
    const val = n => { const c = f.querySelector(`[name="${n}"]:checked`); return c ? c.value : null; };
    const all = n => [...f.querySelectorAll(`[name="${n}"]:checked`)].map(c => c.value);
    const has = n => !!f.querySelector(`[name="${n}"]`);
    for (const n of ['age', 'weeklyKm', 'runsPerWeek', 'longestKm', 'fiveK', 'raceDate', 'targetTime', 'startDate', 'weekdayMin', 'longMin']) if ($(n)) p[n] = $(n).value;
    for (const n of ['sleep', 'experience', 'canRun30', 'painNow', 'goal', 'strengthPerWeek', 'equipment']) if (has(n)) p[n] = val(n) ?? p[n];
    for (const n of ['medical', 'painAreas', 'pastInjuries']) if (has(n)) p[n] = all(n);
    if (has('days')) p.days = all('days').map(Number);
    if (has('crossTrain')) p.crossTrain = all('crossTrain').includes('yes');
  }

  // planen börjar alltid en måndag: första måndagen på eller efter valt datum (tidigast nästa måndag om inget valts)
  function startMonday(v) {
    const today = S.parseDate(S.dateKey(new Date()));
    const asap = (() => { const m = S.mondayOf(today); return S.addDays(m, ((today.getDay() + 6) % 7) === 0 ? 0 : 7); })();
    const d = v ? S.parseDate(v) : null;
    if (!d || isNaN(d)) return asap;
    const m = S.mondayOf(d);
    const on = S.dateKey(m) === S.dateKey(d) ? m : S.addDays(m, 7);
    return on < S.mondayOf(today) ? asap : on;
  }
  // förvalt i formuläret: nästa måndag (ett sparat datum som redan passerat ersätts också)
  const startVal = v => (v && v >= S.dateKey(new Date())) ? v : S.dateKey(startMonday(''));
  const startText = v => {
    const m = startMonday(v);
    const txt = `Planen börjar måndag ${m.getDate()} ${m.toLocaleDateString('sv-SE', { month: 'long' })}.`;
    return !v || S.dateKey(m) === v ? txt : txt + ' Planen börjar alltid på en måndag.';
  };

  // varning direkt i formuläret om loppdatumet ligger för tidigt
  function raceCheck(p) {
    if (!p.raceDate || !S.GOALS[p.goal] || !S.GOALS[p.goal].race) return null;
    try { return S.buildPlan(p, { start: startMonday(p.startDate) }).raceCheck; } catch (e) { return null; }
  }
  function raceHint(p) {
    const rc = raceCheck(p);
    if (!rc || !(rc.before || rc.tooShort)) return '<div id="raceHint"></div>';
    const start = startMonday(p.startDate);
    if (rc.before) return `<div id="raceHint" class="alert warn"><b>Loppet ligger före planens start</b>Planen börjar ${fmtDate(start).replace(/\.$/, '')}. Välj ett senare lopp eller ett tidigare startdatum.</div>`;
    const ok = S.addDays(start, rc.needed * 7 - 1);
    return `<div id="raceHint" class="alert warn"><b>Kort tid till loppet</b>Det är ${rc.weeks} veckor dit. För ditt utgångsläge rekommenderar vi minst ${rc.needed} veckor, alltså ett lopp tidigast runt ${fmtDate(ok).replace(/\.$/, '')}. Du kan ändå välja datumet – planen ökar inte snabbare än vad som är säkert, men du hinner bygga upp mindre.</div>`;
  }

  function stepError(i) {
    const p = state.profile;
    if (i === 1 && !p.experience) return 'Välj hur mycket du har sprungit.';
    if (i === 1 && p.experience !== 'none' && !p.canRun30) return 'Svara på om du kan springa 30 minuter.';
    if (i === 3 && !p.goal) return 'Välj ett mål.';
    if (i === 4 && p.days.length < 2) return 'Välj minst två dagar.';
    if (i === 4 && p.raceDate && S.GOALS[p.goal] && S.GOALS[p.goal].race && startMonday(p.startDate) >= S.parseDate(p.raceDate)) return 'Startdatumet måste vara före loppet.';
    return '';
  }

  function renderWizard() {
    $('hero').hidden = false;
    const foot = document.querySelector('footer');
    if (foot) foot.hidden = false;
    $('newPlan').hidden = !state.plan;
    $('newPlan').textContent = 'Tillbaka till planen';
    $('lanes').hidden = false;
    $('lanes').innerHTML = STEPS.map((s, i) => `<button type="button" data-step="${i}" class="${i === state.step ? 'on' : i < state.step ? 'done' : ''} ${i !== state.step && i < state.step && stepError(i) ? 'miss' : ''}" ${i !== state.step && i < state.step && stepError(i) ? 'title="Inte klart än"' : ''} aria-current="${i === state.step ? 'step' : 'false'}"><b>${s.title}</b><span>${s.sub}</span></button>`).join('');
    const last = state.step === STEPS.length - 1;
    $('main').innerHTML = `<section class="band"><form class="step" id="wizard" novalidate>
      <h2 style="margin-bottom:18px">${STEPS[state.step].title}: ${STEPS[state.step].sub.toLowerCase()}</h2>
      ${stepHtml(state.step)}
      <p id="err" class="alert warn" hidden></p>
      <div class="nav">
        <button type="button" class="btn sec" id="back" ${state.step === 0 ? 'hidden' : ''}>Tillbaka</button>
        <button type="submit" class="btn" id="next">${last ? 'Skapa min plan' : 'Nästa'}</button>
      </div></form></section>`;
  }

  /* ---------- planen ---------- */
  function currentWeekIndex(plan) {
    const start = S.parseDate(plan.start);
    const days = Math.floor((new Date() - start) / 864e5);
    return days < 0 ? -1 : Math.floor(days / 7);
  }

  function fmtDate(d) { return d.toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' }); }

  // målillustration sist i tidslinjen: jublande löpare genom målsnöret, rutig flagga och konfetti
  const GOAL_ART = `<svg class="goalart" viewBox="0 0 80 150" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
    <g class="grays" fill="rgba(255,255,255,.14)"><path d="M36 64L75.8 59.6L75.8 68.4Z"/><path d="M36 64L72.6 80.1L68.2 87.7Z"/><path d="M36 64L59.7 96.2L52.1 100.6Z"/><path d="M36 64L40.4 103.8L31.6 103.8Z"/><path d="M36 64L19.9 100.6L12.3 96.2Z"/><path d="M36 64L3.8 87.7L-0.6 80.1Z"/><path d="M36 64L-3.8 68.4L-3.8 59.6Z"/><path d="M36 64L-0.6 47.9L3.8 40.3Z"/><path d="M36 64L12.3 31.8L19.9 27.4Z"/><path d="M36 64L31.6 24.2L40.4 24.2Z"/><path d="M36 64L52.1 27.4L59.7 31.8Z"/><path d="M36 64L68.2 40.3L72.6 47.9Z"/></g>
    <circle cx="36" cy="64" r="22" fill="rgba(255,255,255,.16)"/>
    <g class="gflag"><path d="M72 8V148" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
      <g class="gcloth"><rect x="48" y="8" width="24" height="18" fill="#fff"/>
      <path d="M48 8h6v6h-6zM60 8h6v6h-6zM54 14h6v6h-6zM66 14h6v6h-6zM48 20h6v6h-6zM60 20h6v6h-6z" fill="#1c1d22"/></g></g>
    <g class="gtape" stroke="var(--sun)" stroke-width="3.5" stroke-linecap="round" fill="none"><path d="M0 102q12-3 22-10"/><path d="M50 92q10 6 20 10"/></g>
    <g class="grunner" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">
      <path d="M36 82 21 44M36 82 51 44M36 78V108M36 108 24 126 28 146M36 108l11 17-3 21"/><circle cx="36" cy="63" r="9" fill="#fff" stroke="none"/></g>
    <g class="gconf"><rect x="10" y="40" width="5" height="8" rx="1" fill="var(--sun)"/><rect x="58" y="50" width="5" height="8" rx="1" fill="#ff8fb1"/><circle cx="22" cy="22" r="3" fill="#fff"/><rect x="40" y="26" width="5" height="8" rx="1" fill="#7cc4ff"/><circle cx="6" cy="68" r="2.8" fill="#7cc4ff"/><rect x="60" y="70" width="5" height="8" rx="1" fill="var(--sun)"/><circle cx="50" cy="16" r="2.6" fill="#ff8fb1"/><rect x="4" y="88" width="5" height="8" rx="1" fill="#fff"/><circle cx="64" cy="36" r="2.4" fill="#fff"/></g>
  </svg>`;

  function heroPlan() {
    const pl = state.plan;
    const now = currentWeekIndex(pl);
    const max = Math.max(...pl.weeks.map(w => w.volume));
    const sel = state.week;
    const title = pl.goal.race ? `${pl.goal.label} på ${pl.weeks.length} veckor` : `${pl.goal.label} – ${pl.weeks.length} veckor`;
    const end = S.addDays(S.parseDate(pl.start), pl.weeks.length * 7 - 1);
    // andel av veckans pass (i minuter) som är loggade som genomförda
    const doneShare = w => {
      const ss = w.sessions.filter(s => !s.optional);
      const tot = ss.reduce((a, s) => a + (s.minutes || 30), 0);
      const did = ss.filter(s => state.log[s.id] && state.log[s.id].done).reduce((a, s) => a + (s.minutes || 30), 0);
      return tot ? Math.min(1, did / tot) : 0;
    };
    const anyDone = pl.weeks.some(w => doneShare(w) > 0);
    const gs = (S.GOALS[pl.goal.key] || {}).short || pl.goal.label;
    const goalShort = gs.charAt(0).toUpperCase() + gs.slice(1);
    const phaseRow = pl.phases.map(ph => `<span style="flex:${ph.weeks}" title="${esc(ph.name)}">${esc(ph.name)}</span>`).join('');
    return `<h1>${esc(title)}</h1>
      <p class="lead">${esc(pl.levelLabel)} · start ${fmtDate(S.parseDate(pl.start))}, klar ${fmtDate(end)}${pl.goal.raceDate ? ' (loppdag)' : ''}</p>
      <div class="chart" aria-label="Löpminuter per vecka">
        <div class="bars">${pl.weeks.map(w => `<button class="bar ${w.phase === 'walkrun' ? 'walkrun' : ''} ${w.kind} ${w.index === now ? 'now' : ''} ${w.index === sel ? 'sel' : ''}" data-week="${w.index}" title="Vecka ${w.index + 1}: ${w.volume} min" aria-label="Vecka ${w.index + 1}, ${w.volume} minuter${doneShare(w) ? `, ${Math.round(doneShare(w) * 100)} % genomfört` : ''}"><i style="height:${Math.max(4, w.volume / max * 100)}%">${doneShare(w) ? `<b class="dn" style="height:${Math.round(doneShare(w) * 100)}%"></b>` : ''}</i></button>`).join('')}<div class="goal" title="Mål: ${esc(pl.goal.label)}">${GOAL_ART}</div></div>
        <div class="barlab ${pl.weeks.length > 12 ? 'many' : ''}" aria-hidden="true">${pl.weeks.map(w => { const d = S.parseDate(w.date); return `<span class="${w.index === now ? 'now' : ''}"><b><span class="vw">v</span>${w.index + 1}</b><small>${d.getDate()}/${d.getMonth() + 1}</small></span>`; }).join('')}<span class="goal"><b>Mål!</b><small>${end.getDate()}/${end.getMonth() + 1}</small></span></div>
        <div class="phrow">${phaseRow}<span class="goal"><b>${esc(goalShort).replace('maraton', '\u00admaraton').replace(/^\u00ad/, '')}</b>${state.profile.targetTime && pl.goal.race ? `<small>på ${esc(state.profile.targetTime)}</small>` : ''}</span></div>
        <div class="legend"><span><i style="background:#fff"></i>Uppbyggnad</span><span><i style="background:rgba(255,255,255,.5)"></i>Lättare vecka</span>${pl.firstRun !== 0 ? '<span><i style="background:repeating-linear-gradient(180deg,#fff 0 3px,rgba(255,255,255,.45) 3px 5px)"></i>Gång–löp</span>' : ''}<span><i style="background:var(--sun)"></i>Denna vecka</span>${anyDone ? '<span><i style="background:#8ef0b0"></i>Genomfört</span>' : ''}</div>
      </div>`;
  }

  const RUN_TYPES = ['easy', 'long', 'quality', 'walkrun', 'race'];
  // små ikoner: springande person för löppass, person med skivstång för styrka
  const ICON = {
    run: '<svg class="wic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="15.5" cy="3.8" r="2.2" fill="currentColor" stroke="none"/><path d="M14 7.5 10.5 13.5M13.6 8.2 9.2 9.4 7 12M13.6 8.2l2.6 3 3-.6M10.5 13.5l3.6 2.6-1.4 5M10.5 13.5 8.4 17.2 4.6 17.6"/></svg>',
    lift: '<svg class="wic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 4H20.5M5.6 4.2 9.3 11.2H14.7L18.4 4.2M12 11.2V16.4M12 16.4 8.8 22M12 16.4l3.2 5.6"/><rect x="1" y="1.2" width="3" height="5.6" rx="1" fill="currentColor" stroke="none"/><rect x="20" y="1.2" width="3" height="5.6" rx="1" fill="currentColor" stroke="none"/><circle cx="12" cy="8.8" r="2" fill="currentColor" stroke="none"/></svg>'
  };
  const iconFor = s => RUN_TYPES.includes(s.type) ? ICON.run : s.type === 'strength' ? ICON.lift : '';
  const SHORT = s => ({ easy: 'Lugnt', long: 'Långpass', quality: s.title.split(' ')[0], walkrun: s.wr && s.wr[1] ? 'Gång–löp' : 'Löpning', strength: s.title, cross: 'Valfritt', race: 'Lopp' }[s.type] || s.title);

  function heroWeek() {
    const pl = state.plan;
    const i = state.week;
    const w = pl.weeks[i];
    const now = currentWeekIndex(pl);
    const start = S.parseDate(w.date);
    const todayKey = S.dateKey(new Date());
    const maxMin = Math.max(30, ...S.DAYS.map((d, k) => w.sessions.filter(s => s.day === k).reduce((a, s) => a + (s.minutes || 40), 0)));
    const tags = [S.PHASES[w.phase].name];
    if (w.kind === 'deload') tags.push('lättare vecka');
    if (w.kind === 'repeat') tags.push('samma nivå igen');
    if (w.kind === 'taper') tags.push('nedtrappning');
    const end = S.addDays(start, 6);
    const days = S.DAYS_SHORT.map((d, k) => {
      const ss = w.sessions.filter(s => s.day === k);
      const dt = S.addDays(start, k);
      const today = S.dateKey(dt) === todayKey;
      const blocks = ss.map(s => {
        const l = state.log[s.id];
        const h = Math.max(16, (s.minutes || 40) / maxMin * 100);
        return `<span data-sid="${s.id}" class="wb wb-${s.type} ${l ? (l.done ? 'did' : 'skip') : ''}" style="height:${h}%">${iconFor(s)}<strong class="mm">${s.type === 'race' ? 'Lopp' : (s.minutes || '') + (l && l.done ? '✓' : '')}</strong><em>${esc(SHORT(s))}</em><small>${s.minutes ? s.minutes + ' min' : ''}${l && l.done ? ' ✓' : ''}</small></span>`;
      }).join('');
      return `<button class="wd ${today ? 'today' : ''} ${ss.length ? '' : 'restday'}" data-day="${k}" aria-label="${S.DAYS[k]} ${fmtDate(dt)}: ${ss.length ? esc(ss.map(s => s.title).join(', ')) : 'vila'}">
        <span class="wcol">${blocks || '<span class="wrest">Vila</span>'}</span>
        <span class="wlab"><b>${d}</b>${dt.getDate()}/${dt.getMonth() + 1}</span></button>`;
    }).join('');
    const ribbon = pl.weeks.map(x => `<button class="rb ${x.index === i ? 'sel' : ''} ${x.index === now ? 'now' : ''} ${x.kind}" data-week="${x.index}" aria-label="Vecka ${x.index + 1}"><i></i></button>`).join('');
    return `<div class="wtop">
        <div><h1>Vecka ${i + 1} <span class="of">av ${pl.weeks.length}</span></h1>
          <p class="lead">${fmtDate(start)} – ${fmtDate(end)} · ${esc(tags.join(' · '))}${i === now ? ' · <b>denna vecka</b>' : ''}</p></div>
        <div class="wnav"><button class="ghost" id="prevW" ${i === 0 ? 'disabled' : ''} aria-label="Föregående vecka">‹</button>${i !== now && now >= 0 && now < pl.weeks.length ? '<button class="ghost" id="nowW">Idag</button>' : ''}<button class="ghost" id="nextW" ${i === pl.weeks.length - 1 ? 'disabled' : ''} aria-label="Nästa vecka">›</button></div>
      </div>
      <div class="wstrip">${days}</div>
      <p class="wkey"><span><i class="wb-easy"></i>Lugnt</span><span><i class="wb-quality"></i>Fart</span><span><i class="wb-strength"></i>Styrka</span>${w.sessions.some(s => s.type === 'cross') ? '<span><i class="wb-cross"></i>Valfritt</span>' : ''}${w.sessions.some(s => state.log[s.id] && state.log[s.id].done) ? '<span><i class="wb-did"></i>Genomfört</span>' : ''}<span>Siffran = minuter</span></p>
      <p class="dhint"><span class="dm">Dra ett pass till en annan dag för att flytta det.</span><span class="dt">Håll in ett pass och dra för att flytta det.</span></p>
      <div class="ribbon" aria-label="Alla veckor">${ribbon}</div>
      <p class="swipehint">Svep åt sidan för att byta vecka</p>`;
  }

  const TYPE_LABEL = { easy: 'Lugnt', long: 'Långpass', quality: 'Kvalitet', walkrun: 'Gång–löp', strength: 'Styrka', cross: 'Valfritt', race: 'Lopp' };

  function logRow(s, l) {
    return `<div class="logrow">
          <label>Ansträngning <select id="rpe-${s.id}">${['', 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(v => `<option value="${v}" ${l && String(l.rpe) === String(v) ? 'selected' : ''}>${v === '' ? '–' : v + '/10'}</option>`).join('')}</select></label>
          <label>Smärta <select id="pain-${s.id}">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(v => `<option value="${v}" ${l && +l.pain === v ? 'selected' : ''}>${v}/10</option>`).join('')}</select></label>
          <button class="btn small" data-log="${s.id}" data-done="1">Klar</button>
          <button class="btn sec small" data-log="${s.id}" data-done="0">Hoppade över</button>
          ${l ? `<button class="btn sec small" data-unlog="${s.id}">Ångra</button>` : ''}
        </div>`;
  }

  function sessionHtml(s, forceOpen) {
    const l = state.log[s.id];
    const open = !!forceOpen;
    const mark = l ? (l.done ? `<span class="chk done">✓ Klar${l.seconds >= 60 ? ' · ' + Math.round(l.seconds / 60) + ' min' : ''}</span>` : `<span class="chk skip">Hoppade över</span>`) : '';
    const meta = [TYPE_LABEL[s.type], s.minutes ? `${s.minutes} min` : ''].filter(Boolean).join(' · ');
    return `<div class="sess">
      ${forceOpen && state.view === 'session' ? '' : forceOpen ? `<div class="shead"><i class="dot t-${s.type}"></i><span><span class="t">${esc(s.title)}</span><br><span class="m">${esc(meta)}</span></span>${mark}</div>`
        : `<button data-sess="${s.id}" aria-label="Öppna ${esc(s.title)}"><i class="dot t-${s.type}"></i><span><span class="t">${esc(s.title)}</span><br><span class="m">${esc(meta)}</span></span>${mark}<span class="chev" aria-hidden="true">›</span></button>`}
      ${open && s.type === 'strength' && strengthList(s) ? `<div class="body">
        ${window.StegvisTimer ? `<button class="btn small" data-timer="${s.id}" style="margin:0 0 12px">Starta passet med timer</button>` : ''}
        ${strengthList(s)}
        ${logRow(s, l)}
        </div>` : open ? `<div class="body">
        <p class="int">${esc(s.intensity)}</p>
        <ol>${s.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
        ${window.StegvisTimer && s.type !== 'race' ? `<button class="btn small" data-timer="${s.id}" style="margin:0 8px 8px 0">Starta passet med timer</button>` : ''}
        ${s.type === 'quality' || s.type === 'race' ? `<details><summary>Uppvärmning</summary><ol>${state.plan.warmup.map(x => `<li>${esc(x)}</li>`).join('')}</ol></details>` : ''}
        ${logRow(s, l)}
        </div>` : ''}
    </div>`;
  }

  /* ---------- Idag ---------- */
  const MAIN_ORDER = { race: 0, quality: 1, long: 2, walkrun: 3, easy: 4, strength: 5, cross: 6 };
  const WEEKDAY = d => d.toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' });

  function sessionsOn(date) {
    const pl = state.plan;
    const days = Math.round((date - S.parseDate(pl.start)) / 864e5);
    const wi = Math.floor(days / 7), k = ((days % 7) + 7) % 7;
    const w = days >= 0 ? pl.weeks[wi] : null;
    return { w, k, list: w ? w.sessions.filter(s => s.day === k).sort((a, b) => MAIN_ORDER[a.type] - MAIN_ORDER[b.type]) : [] };
  }

  function nextAfter(date) {
    for (let n = 1; n <= 28; n++) {
      const d = S.addDays(date, n);
      const r = sessionsOn(d);
      const main = r.list.filter(s => !s.optional);
      if (main.length) return { date: d, s: main[0], n };
      if (!r.w && d > S.parseDate(state.plan.start)) return null;
    }
    return null;
  }

  // dagens datum, eller den dag man har bläddrat fram till (state.dayOff dagar från idag)
  const realToday = () => S.parseDate(S.dateKey(new Date()));
  function dayRange() {
    const pl = state.plan, now = realToday(), start = S.parseDate(pl.start);
    const first = now < start ? 0 : Math.round((start - now) / 864e5);
    const last = Math.round((S.addDays(start, pl.weeks.length * 7 - 1) - now) / 864e5);
    return [Math.min(0, first), Math.max(0, last)];
  }
  function dayLabel(off, d) {
    const w = esc(WEEKDAY(d));
    return off === 0 ? `Idag · ${w}` : off === -1 ? `Igår · ${w}` : off === 1 ? `I morgon · ${w}` : w.charAt(0).toUpperCase() + w.slice(1);
  }
  function stepDay(dir) {
    const [lo, hi] = dayRange();
    const to = (state.dayOff || 0) + dir;
    if (to < lo || to > hi) { if (!calm()) { const h = $('hero'); h.classList.remove('bump'); void h.offsetWidth; h.classList.add('bump'); } return; }
    state.dayOff = to;
    render();
    if (!calm()) [...$('hero').children, ...$('main').querySelectorAll('.band:not(.tabs)')].forEach(el => el.classList.add(dir > 0 ? 'in-r' : 'in-l'));
  }

  function todayInfo() {
    const pl = state.plan;
    const today = S.addDays(realToday(), state.dayOff || 0);
    const start = S.parseDate(pl.start);
    const end = S.addDays(start, pl.weeks.length * 7 - 1);
    if (today < start) return { mode: 'before', today, start, next: nextAfter(S.addDays(start, -1)) };
    if (today > end) return { mode: 'after', today, end };
    const r = sessionsOn(today);
    return { mode: r.list.length ? 'train' : 'rest', today, ...r, next: nextAfter(today), yesterday: sessionsOn(S.addDays(today, -1)) };
  }

  const whenText = n => state.dayOff ? (n === 1 ? 'dagen efter' : `${n} dagar senare`) : n === 1 ? 'i morgon' : n === 2 ? 'i övermorgon' : `om ${n} dagar`;

  function heroToday() {
    const pl = state.plan;
    const t = todayInfo();
    const off = state.dayOff || 0;
    const [lo, hi] = dayRange();
    const head = `<div class="dtop"><p class="lead">${dayLabel(off, t.today)}</p>
      <div class="wnav"><button class="ghost" id="prevD" ${off <= lo ? 'disabled' : ''} aria-label="Föregående dag">‹</button>${off !== 0 ? '<button class="ghost" id="nowD">Idag</button>' : ''}<button class="ghost" id="nextD" ${off >= hi ? 'disabled' : ''} aria-label="Nästa dag">›</button></div></div>`;
    if (t.mode === 'before') {
      return `${head}<h1>Planen börjar ${esc(WEEKDAY(t.start))}</h1>
        <p class="lead">Fram till dess: håll igång lugnt som vanligt, eller vila. Första passet är ${t.next ? `<b>${esc(t.next.s.title)}</b>` : 'snart här'}.</p>
        <div class="tnext"><button class="tbig" data-week="0">Se första veckan</button></div>`;
    }
    if (t.mode === 'after') {
      return `${head}<h1>Planen är klar – snyggt!</h1><p class="lead">Ta en lugn vecka. Gör sedan en ny plan under Profil, med ett nytt mål eller samma igen.</p>`;
    }
    const wk = `Vecka ${t.w.index + 1} av ${pl.weeks.length} · ${S.PHASES[t.w.phase].name}${t.w.kind === 'deload' ? ' · lättare vecka' : ''}`;
    if (t.mode === 'rest') {
      return `${head}<h1>Vilodag</h1>
        <p class="lead">Det är under vilan kroppen blir starkare. Vill du röra på dig: en promenad, lätt cykling eller tio minuter rörlighet för vader, höftböjare och säte.</p>
        <div class="figs two"><div><b>${esc(wk.split(' · ')[0])}</b><span>${esc(wk.split(' · ').slice(1).join(' · '))}</span></div>
        ${t.next ? `<div><b>${esc(t.next.s.title)}</b><span>nästa pass, ${whenText(t.next.n)}</span></div>` : ''}</div>`;
    }
    const main = t.list[0];
    const l = state.log[main.id];
    const extra = t.list.slice(1);
    return `${head}<h1>${esc(main.title)}</h1>
      <p class="lead">${esc(main.intensity)}</p>
      <div class="figs two">
        <div><b>${main.minutes ? main.minutes + ' min' : 'Lopp'}</b><span>${esc(TYPE_LABEL[main.type])}</span></div>
        <div><b>${esc(wk.split(' · ')[0])}</b><span>${esc(wk.split(' · ').slice(1).join(' · '))}</span></div>
        ${extra.length ? `<div><b>+ ${esc(extra.map(s => s.title).join(', '))}</b><span>${off === 0 ? 'också idag' : 'samma dag'}</span></div>` : ''}
      </div>
      <div class="tnext">${l ? `<p class="tdone">${l.done ? '✓ Klart och loggat' : 'Markerat som överhoppat'}</p>` : main.type === 'race' ? '' : `<button class="tbig" data-timer="${main.id}">Starta passet</button>`}
        ${extra.filter(s => !state.log[s.id]).map(s => `<button class="ghost" data-timer="${s.id}">Starta ${esc(s.title)}</button>`).join('')}</div>`;
  }

  function viewToday() {
    const pl = state.plan;
    const t = todayInfo();
    const parts = [];
    const stop = pl.warnings.filter(x => x.level === 'stop').map(x => `<div class="alert stop">${esc(x.text)}</div>`).join('');
    if (t.w) {
      const a = S.assess(pl, state.log, t.w.index);
      if (a) parts.push(`<div class="alert ${a.level}"><b>${esc(a.title)}</b>${esc(a.text)}${a.action === 'hold' && t.w.index < pl.weeks.length - 1 && !pl.holds.includes(t.w.index + 1) ? `<div style="margin-top:10px"><button class="btn small" id="hold" data-holdweek="${t.w.index}">Lägg in en vecka på samma nivå</button></div>` : ''}</div>`);
    }
    if (t.mode === 'train') {
      parts.push(`<h2>${state.dayOff ? 'Pass den här dagen' : 'Dagens pass'}</h2><div class="tlist">${t.list.map(s => sessionHtml(s, true)).join('')}</div>`);
      if (t.list.some(s => ['quality', 'race', 'long'].includes(s.type))) parts.push(`<h3 style="margin-top:20px">Uppvärmning före fartpass</h3><ol class="focus">${pl.warmup.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`);
    }
    const y = !state.dayOff && t.yesterday && t.yesterday.list.filter(s => !state.log[s.id] && !s.optional && s.type !== 'race');
    if (y && y.length) parts.push(`<h2 style="margin-top:28px">Igår – inte loggat</h2><p class="focus">Logga gårdagens pass så kan appen säga till om du behöver hålla igen. Har du missat det: ta inte igen det, kör vidare enligt planen.</p><div class="tlist">${y.map(s => sessionHtml(s)).join('')}</div>`);
    if (!stop && !parts.length) return '';
    return `<section class="band"><div class="wrap">${stop}${parts.join('')}</div></section>`;
  }

  function todayBox(w, todayKey, start) {
    const k = S.DAYS.findIndex((d, i) => S.dateKey(S.addDays(start, i)) === todayKey);
    if (k < 0) return '';
    const ss = w.sessions.filter(s => s.day === k && s.type !== 'race' && !state.log[s.id]);
    if (!ss.length) return '';
    return ss.map(s => `<div class="todaybox"><div><small>Idag${s.optional ? ' (valfritt)' : ''}</small><b>${esc(s.title)}</b></div><button class="btn" data-timer="${s.id}">Starta</button></div>`).join('');
  }

  function findSession(id) {
    for (const w of state.plan.weeks) for (const s of w.sessions) if (s.id === id) return s;
    return null;
  }

  function startTimer(id, resume) {
    const s = findSession(id);
    if (!s || !window.StegvisTimer) return;
    window.StegvisTimer.open(s, state.plan, data => {
      state.log[id] = { done: true, rpe: data.rpe, pain: data.pain, seconds: data.seconds, at: new Date().toISOString() };
      state.open = null; save(); render();
    }, resume);
  }

  function viewWeek() {
    const pl = state.plan;
    const i = state.week;
    const w = pl.weeks[i];
    const now = currentWeekIndex(pl);
    const start = S.parseDate(w.date);
    const todayKey = S.dateKey(new Date());
    const a = S.assess(pl, state.log, i);
    const days = S.DAYS.map((d, k) => {
      const ss = w.sessions.filter(s => s.day === k);
      const dt = S.addDays(start, k);
      return `<div class="day ${S.dateKey(dt) === todayKey ? 'today' : ''}" id="day-${k}"><div>${d}<small>${fmtDate(dt)}</small></div><div>${ss.length ? ss.map(s => sessionHtml(s)).join('') : '<div class="rest">Vila – gärna en promenad eller 10 min rörlighet</div>'}</div></div>`;
    }).join('');
    const warn = i <= Math.max(now, 0) ? pl.warnings.filter(x => x.level === 'stop').map(x => `<div class="alert stop">${esc(x.text)}</div>`).join('') : '';
    return `<section class="band"><div class="wrap">
      <p class="focus">${esc(w.focus)}</p>
      ${warn}
      ${todayBox(w, todayKey, start)}
      ${a ? `<div class="alert ${a.level}"><b>${esc(a.title)}</b>${esc(a.text)}${a.action === 'hold' && i < pl.weeks.length - 1 && !pl.holds.includes(i + 1) ? `<div style="margin-top:10px"><button class="btn small" id="hold">Lägg in en vecka på samma nivå</button></div>` : ''}</div>` : ''}
      <div class="days7">${days}</div>
    </div></section>`;
  }

  function viewOverview() {
    const pl = state.plan;
    const max = Math.max(...pl.weeks.map(w => w.volume));
    const other = pl.warnings.filter(x => x.level !== 'stop');
    return `<section class="band"><div class="wrap">
      ${pl.warnings.filter(x => x.level === 'stop').map(x => `<div class="alert stop">${esc(x.text)}</div>`).join('')}
      ${other.map(x => `<div class="alert ${x.level}">${esc(x.text)}</div>`).join('')}
      <div class="cols">
        <div><h2>Så skyddar planen dig</h2>${pl.rules.map(r => `<div class="rule"><b>${esc(r.title)}</b><p>${esc(r.text)}</p></div>`).join('')}</div>
        <div><h2>Faserna</h2>${pl.phases.map(ph => `<div class="phase"><div><b>${esc(ph.name)}</b><br><small>v ${ph.start + 1}–${ph.start + ph.weeks}</small></div><div>${esc(ph.focus)}</div></div>`).join('')}
          ${pl.paces ? `<h3 style="margin-top:24px">Dina farter</h3><div class="rule"><b>Lugnt och långpass</b><p>${esc(pl.paces.easy)}</p></div><div class="rule"><b>Tröskel</b><p>${esc(pl.paces.tempo)}</p></div><div class="rule"><b>10 km-fart / 5 km-fart</b><p>${esc(pl.paces.p10)} / ${esc(pl.paces.p5)}</p></div>${pl.goal.targetPace ? `<div class="rule"><b>Målfart i loppet</b><p>ca ${esc(pl.goal.targetPace)} /km</p></div>` : ''}` : ''}
        </div>
      </div>
      <h2 style="margin-top:32px">Alla veckor</h2>
      <div class="weeklist">${pl.weeks.map(w => `<button class="wl ${w.phase === 'walkrun' ? 'walkrun' : ''} ${w.kind}" data-week="${w.index}"><span>Vecka ${w.index + 1}<br><small>${fmtDate(S.parseDate(w.date))}</small></span><span><span class="vb" style="display:block;width:${Math.max(3, w.volume / max * 100)}%"></span><small>${esc(S.PHASES[w.phase].name)}${w.kind === 'deload' ? ' · lättare' : w.kind === 'repeat' ? ' · samma nivå' : ''} · ${w.sessions.filter(s => s.type !== 'strength' && s.type !== 'cross').length} pass</small></span><span>${w.volume} min</span></button>`).join('')}</div>
    </div></section>`;
  }

  const canAnim = id => window.StegvisAnim && StegvisAnim.has(id);
  const exList = (arr, n0) => arr.map((e, i) => `<div class="ex"><b>${n0 ? `<span class="n">${n0 + i}</span>` : ''}${esc(e.name)}${e.rehab ? '<span class="rehab">för ditt skadeområde</span>' : ''}</b><span class="d">${esc(e.dose)}</span><p>${esc(e.how)}</p><span class="v">${esc(e.variant)}</span>${canAnim(e.id) ? `<button class="exbtn" data-anim="${esc(e.id)}" aria-expanded="false">▶ Visa rörelsen</button><div class="exanim" hidden></div>` : ''}</div>`).join('');

  // tips för passets fas, plus råd för ålder och skadeområden
  function strengthTips(s) {
    const pr = state.plan.strength && state.plan.strength[s.phase];
    if (!pr) return '';
    return `<div class="stips"><div class="alert"><b>Så kör du</b>${esc(pr.dose.tempo)}</div>${(pr.notes || []).map(n => `<div class="alert warn"><b>${esc(n.area)}</b>${esc(n.note)}</div>`).join('')}</div>`;
  }

  // styrkepassets övningslista: uppvärmning, programmets övningar, rörlighet
  function strengthList(s) {
    const pr = state.plan.strength && state.plan.strength[s.phase];
    const prog = pr && (pr[s.program] || pr.A);
    if (!prog) return '';
    const m = s.minutes < 30 ? '3 min' : '5 min';
    return `<div class="exl">
        <div class="ex sx"><b><span class="n">1</span>Uppvärmning</b><span class="d">${m}</span><p>Hopprep, rask promenad eller cykel. Bli varm och lite andfådd.</p></div>
        ${exList(prog, 2)}
        <div class="ex sx"><b><span class="n">${prog.length + 2}</span>Rörlighet</b><span class="d">${m}</span><p>Lugn stretch av vader, höftböjare och säte. Andas lugnt.</p></div>
      </div>`;
  }

  // hitta ett pass och dess vecka/dag
  function findSession(id) {
    for (const w of state.plan.weeks) { const s = w.sessions.find(x => x.id === id); if (s) return { s, w, date: S.addDays(S.parseDate(w.date), s.day) }; }
    return null;
  }

  function heroSession() {
    const f = findSession(state.sess);
    if (!f) return '';
    const { s, w, date } = f;
    const l = state.log[s.id];
    return `<p class="lead" style="margin:0 0 6px">${esc(WEEKDAY(date))} · vecka ${w.index + 1}</p>
      <h1>${esc(s.title)}</h1>
      <p class="lead">${esc([TYPE_LABEL[s.type], s.minutes ? s.minutes + ' min' : '', S.PHASES[w.phase].name].filter(Boolean).join(' · '))}${s.optional ? ' · valfritt' : ''}</p>
      ${l ? `<p class="sstat ${l.done ? 'done' : 'skip'}">${l.done ? '✓ Genomfört' : 'Hoppade över'}</p>` : ''}`;
  }

  function viewSession() {
    const f = findSession(state.sess);
    if (!f) return '';
    const { s, w } = f;
    const back = state.back === 'today' ? 'Idag' : `Vecka ${w.index + 1}`;
    if (s.type === 'strength' && strengthList(s)) {
      return `<section class="band"><div class="wrap">
      <button class="backlink" data-back="1">‹ ${esc(back)}</button>
      <h2 style="margin-top:8px">Övningarna – program ${esc(s.program || 'A')}</h2>
      ${strengthTips(s)}
      ${window.StegvisTimer ? `<div style="margin:16px 0 18px"><button class="btn small" data-timer="${s.id}">Starta passet med timer</button></div>` : ''}
      ${strengthList(s)}
      <div class="slog"><h3>Klar med passet?</h3>${logRow(s, state.log[s.id])}</div>
    </div></section>`;
    }
    return `<section class="band"><div class="wrap">
      <button class="backlink" data-back="1">‹ ${esc(back)}</button>
      <div class="spage">${sessionHtml(s, true)}</div>
    </div></section>`;
  }

  function openSession(id) {
    const f = findSession(id);
    if (!f) return;
    if (state.view !== 'session') state.back = state.view;
    state.week = f.w.index;
    state.sess = id;
    state.view = 'session';
    try { history.pushState({ sess: id }, ''); state.backable = true; } catch (e) { }
    render();
    window.scrollTo({ top: 0 });
  }

  function closeSession() {
    state.view = state.back === 'today' ? 'today' : 'week';
    state.sess = null;
    render();
    window.scrollTo({ top: 0 });
  }

  function viewProfile() {
    const p = state.profile;
    const g = S.GOALS[p.goal];
    const rows = [
      ['Ålder', p.age || '–'], ['Sömn', { good: 'Bra', ok: 'Okej', poor: 'Dålig' }[p.sleep]],
      ['Erfarenhet', { none: 'Börjar från noll', new: 'Nybörjare', some: 'Ett tag', experienced: 'Van löpare' }[p.experience] || '–'],
      ['Km per vecka', p.weeklyKm || '–'], ['Längsta pass', p.longestKm ? p.longestKm + ' km' : '–'], ['5 km-tid', p.fiveK || '–'],
      ['Ont nu', { none: 'Nej', mild: 'Lite', ongoing: 'Ja' }[p.painNow] + (p.painAreas.length ? ' – ' + p.painAreas.map(a => S.AREAS[a]).join(', ') : '')],
      ['Skador senaste året', p.pastInjuries.map(a => S.AREAS[a]).join(', ') || 'Inga'],
      ['Start', state.plan ? fmtDate(S.parseDate(state.plan.start)) : '–'], ['Mål', g ? g.label : '–'], ['Loppdatum', p.raceDate || '–'], ['Måltid', p.targetTime || '–'],
      ['Dagar', p.days.map(d => S.DAYS_SHORT[d]).join(', ')], ['Tid', `${p.weekdayMin} min vardag, ${p.longMin} min helg`],
      ['Styrka', `${p.strengthPerWeek} pass, ${{ none: 'kroppsvikt', home: 'hemma med vikter', gym: 'gym' }[p.equipment]}`]
    ];
    return `<section class="band"><div class="wrap" style="max-width:760px">
      <h2>Dina svar</h2>
      <p class="focus">Har något ändrats – en skada, mer tid, nytt mål? Uppdatera svaren så räknas planen om från nästa måndag. Loggen för gamla veckor försvinner då.</p>
      <dl class="prof" style="margin:18px 0">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      <div class="nav"><button class="btn" id="edit">Ändra profil</button><button class="btn sec" id="copy">Kopiera planen som text</button></div>
      <p id="copied" class="hint" hidden>Planen är kopierad.</p>
      <div class="nav" style="margin-top:30px"><button class="btn sec" id="reset">Börja om från början</button></div>
      <p id="resetAsk" class="alert warn" hidden>Allt raderas: svar, plan och logg. <button class="btn small" id="resetYes">Ja, radera</button></p>
    </div></section>`;
  }

  function renderApp() {
    const pl = state.plan;
    if (state.view === 'session' && !findSession(state.sess)) state.view = 'week';
    if (state.view === 'strength') state.view = 'today';
    $('hero').innerHTML = state.view === 'week' ? heroWeek() : state.view === 'today' ? heroToday() : state.view === 'session' ? heroSession() : heroPlan();
    $('hero').hidden = false;
    $('lanes').hidden = true;
    const foot = document.querySelector('footer');
    if (foot) foot.hidden = state.view === 'today';
    $('newPlan').hidden = false;
    $('newPlan').textContent = 'Ändra profil';
    const tabs = [['today', 'Idag'], ['week', 'Vecka'], ['overview', 'Översikt'], ['profile', 'Profil']];
    const body = { today: viewToday, week: viewWeek, overview: viewOverview, profile: viewProfile, session: viewSession }[state.view]();
    const onTab = state.view === 'session' ? (state.back === 'today' ? 'today' : 'week') : state.view;
    $('main').innerHTML = `<nav class="tabs band" style="padding-block:0" aria-label="Vyer"><div class="wrap scroll" style="display:flex;gap:4px">${tabs.map(([k, t]) => `<button data-view="${k}" class="${onTab === k ? 'on' : ''}">${t}</button>`).join('')}</div></nav>${body}`;
  }

  const HERO_START = $('hero').innerHTML;

  function render() {
    if (state.plan && state.mode !== 'wizard') renderApp();
    else { $('hero').innerHTML = HERO_START; renderWizard(); }
    snap();
  }

  function makePlan() {
    state.plan = S.buildPlan(state.profile, { start: startMonday(state.profile.startDate) });
    state.log = {};
    state.mode = 'app';
    state.view = 'overview';
    const now = currentWeekIndex(state.plan);
    state.week = Math.min(Math.max(now, 0), state.plan.weeks.length - 1);
    save();
    render();
    window.scrollTo({ top: 0 });
  }

  function planText() {
    const pl = state.plan;
    const out = [`Stegvis – ${pl.goal.label}, ${pl.weeks.length} veckor från ${pl.start}`, ''];
    for (const w of pl.weeks) {
      out.push(`Vecka ${w.index + 1} (${w.date}) – ${S.PHASES[w.phase].name}${w.kind === 'deload' ? ', lättare' : ''} – ca ${w.volume} min`);
      for (const s of w.sessions) out.push(`  ${S.DAYS_SHORT[s.day]}: ${s.title}${s.optional ? ' (valfritt)' : ''}`);
    }
    return out.join('\n');
  }

  /* ---------- händelser ---------- */
  document.addEventListener('submit', e => {
    if (e.target.id !== 'wizard') return;
    e.preventDefault();
    readForm();
    // man får gå fritt mellan stegen – allt kontrolleras först när planen skapas
    if (state.step < STEPS.length - 1) { state.step++; save(); render(); $('main').scrollIntoView({ block: 'start' }); return; }
    const miss = STEPS.findIndex((s, i) => stepError(i));
    if (miss >= 0) { state.step = miss; save(); render(); $('err').textContent = stepError(miss); $('err').hidden = false; $('main').scrollIntoView({ block: 'start' }); return; }
    makePlan();
  });

  document.addEventListener('change', e => {
    if (!$('wizard') || !$('wizard').contains(e.target)) return;
    readForm();
    const p = state.profile;
    const show = (id, on) => { if ($(id)) $(id).hidden = !on; };
    show('fs-run30', p.experience !== 'none');
    show('fs-volume', p.experience !== 'none');
    show('fs-5k', p.experience !== 'none');
    show('fs-areas', p.painNow !== 'none');
    show('fs-race', S.GOALS[p.goal] && S.GOALS[p.goal].race);
    if ($('startHint')) $('startHint').textContent = startText(p.startDate);
    if ($('raceHint')) $('raceHint').outerHTML = raceHint(p);
    save(); snap();
  });

  document.addEventListener('click', e => {
    const t = e.target.closest('button');
    if (!t) return;
    const d = t.dataset;
    if (t.id === 'back') { readForm(); state.step--; render(); return; }
    if (d.step !== undefined && $('wizard')) {
      readForm();
      state.step = +d.step; save(); render(); return;
    }
    if (t.id === 'newPlan') {
      if (state.mode === 'wizard' && state.plan) { state.mode = 'app'; render(); return; }
      state.mode = 'wizard'; state.step = 0; render(); return;
    }
    if (t.id === 'edit') { state.mode = 'wizard'; state.step = 0; render(); window.scrollTo({ top: 0 }); return; }
    if (t.id === 'prevD') { stepDay(-1); return; }
    if (t.id === 'nextD') { stepDay(1); return; }
    if (t.id === 'nowD') { state.dayOff = 0; render(); return; }
    if (d.view) { if (d.view === 'today') state.dayOff = 0; state.view = d.view; state.open = null; render(); window.scrollTo({ top: 0 }); return; }
    if (d.week !== undefined) { state.week = +d.week; state.view = 'week'; state.open = null; render(); window.scrollTo({ top: 0 }); return; }
    if (t.id === 'prevW') { stepWeek(-1); return; }
    if (t.id === 'nextW') { stepWeek(1); return; }
    if (t.id === 'nowW') { state.week = currentWeekIndex(state.plan); render(); return; }
    const blk = e.target.closest('.wstrip .wb[data-sid]');
    if (blk && state.view === 'week') { openSession(blk.dataset.sid); return; }
    if (d.day !== undefined) {
      if (d.gotoWeek !== undefined) { state.week = +d.gotoWeek; state.view = 'week'; }
      const k = +d.day;
      const onDay = state.plan.weeks[state.week].sessions.filter(s => s.day === k);
      if (onDay.length === 1) { state.view = 'week'; openSession(onDay[0].id); return; }
      render();
      const el = $('day-' + k);
      if (el) el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      return;
    }
    if (d.sess) { openSession(d.sess); return; }
    if (d.back) { if (history.state && history.state.sess === state.sess && state.backable) history.back(); else closeSession(); return; }
    if (d.log) {
      state.log[d.log] = { done: d.done === '1', rpe: $('rpe-' + d.log).value, pain: $('pain-' + d.log).value, at: new Date().toISOString() };
      state.open = null; save(); render(); return;
    }
    if (d.timer) { startTimer(d.timer); return; }
    if (d.unlog) { delete state.log[d.unlog]; save(); render(); return; }
    if (d.anim) {
      const box = t.nextElementSibling, open = box.hidden;
      box.hidden = !open;
      t.setAttribute('aria-expanded', open);
      t.textContent = open ? '✕ Dölj rörelsen' : '▶ Visa rörelsen';
      if (open) StegvisAnim.mount(box, d.anim, { force: true, label: 'Så gör du ' + t.closest('.ex').querySelector('b').firstChild.textContent });
      else box.textContent = '';
      return;
    }
    if (t.id === 'hold') {
      const base = d.holdweek !== undefined ? +d.holdweek : state.week;
      const holds = [...(state.plan.holds || []), base + 1];
      state.plan = S.buildPlan(state.profile, { holds, start: S.parseDate(state.plan.start), today: S.parseDate(state.plan.created) });
      save(); render(); return;
    }
    if (t.id === 'copy') {
      navigator.clipboard.writeText(planText()).then(() => { $('copied').hidden = false; }).catch(() => { $('copied').textContent = 'Kunde inte kopiera i den här vyn.'; $('copied').hidden = false; });
      return;
    }
    if (t.id === 'reset') { $('resetAsk').hidden = false; return; }
    if (t.id === 'resetYes') { try { localStorage.removeItem(KEY); } catch (e) { } state = { profile: { ...DEFAULT_PROFILE }, step: 0, plan: null, log: {}, view: 'today', week: null, open: null }; render(); return; }
  });

  /* ---------- byta vecka med svep och piltangenter ---------- */
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SLIDE_OUT = 170;   // ms – gamla veckan glider ut
  let sliding = false;
  const slideEls = () => [...document.querySelectorAll('#hero .wtop, #hero .wstrip, #hero .wkey, #main .band:last-child')];

  function stepWeek(dir) {
    if (!state.plan || sliding) return false;
    const to = state.week + dir;
    if (to < 0 || to >= state.plan.weeks.length) {
      // studs vid första/sista veckan
      if (!calm()) { const h = $('hero'); h.classList.remove('bump'); void h.offsetWidth; h.classList.add('bump'); }
      return false;
    }
    const go = () => {
      state.week = to;
      state.open = null;
      render();
      if (!calm()) slideEls().forEach(el => el.classList.add(dir > 0 ? 'in-r' : 'in-l'));
      sliding = false;
    };
    if (calm()) { go(); return true; }
    sliding = true;
    slideEls().forEach(el => el.classList.add(dir > 0 ? 'out-r' : 'out-l'));
    setTimeout(go, SLIDE_OUT);
    return true;
  }

  let sw = null;
  const NO_SWIPE = '.tabs, .scroll, input, select, textarea, #timer, .tm-confirm';
  document.addEventListener('touchstart', e => {
    if ((state.view !== 'week' && state.view !== 'today') || state.mode === 'wizard' || !state.plan || e.touches.length !== 1 || e.target.closest(NO_SWIPE)) { sw = null; return; }
    sw = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!sw) return;
    const dx = e.changedTouches[0].clientX - sw.x, dy = e.changedTouches[0].clientY - sw.y, dt = Date.now() - sw.t;
    sw = null;
    // tydligt sidledes, tillräckligt långt och inte en långsam scroll
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.6 || dt > 800) return;
    if (state.view === 'today') stepDay(dx < 0 ? 1 : -1); else stepWeek(dx < 0 ? 1 : -1);
  }, { passive: true });
  /* ---------- Flytta pass med drag och släpp i veckoremsan ----------
     Mus: dra direkt. Pekskärm: håll kvar fingret en kort stund, sedan dra. */
  let drag = null, eatClick = false;
  const HARD = ['quality', 'long', 'race'];
  function toast(msg) {
    let el = $('toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.classList.remove('on'), 3800);
  }
  function dragStart() {
    const r = drag.el.getBoundingClientRect();
    const g = drag.el.cloneNode(true);
    g.classList.add('ghost');
    g.style.width = r.width + 'px'; g.style.height = r.height + 'px';
    document.body.appendChild(g);
    drag.ghost = g; drag.dx = drag.x - r.left; drag.dy = drag.y - r.top; drag.on = true;
    drag.el.classList.add('dragging');
    document.body.classList.add('dragmode');
    sw = null;
    if (navigator.vibrate && drag.touch) try { navigator.vibrate(12); } catch (e) { }
    dragMove(drag.x, drag.y);
  }
  function dragMove(x, y) {
    drag.ghost.style.transform = `translate(${x - drag.dx}px,${y - drag.dy}px) rotate(-3deg)`;
    const under = document.elementFromPoint(x, y);
    const wd = under && under.closest('#hero .wd');
    document.querySelectorAll('#hero .wd.drop').forEach(el => el !== wd && el.classList.remove('drop'));
    if (wd) wd.classList.add('drop');
    drag.over = wd ? +wd.dataset.day : null;
  }
  function dragEnd(commit) {
    const d = drag; drag = null;
    clearTimeout(d.timer);
    if (!d.on) return;
    d.ghost.remove();
    document.body.classList.remove('dragmode');
    document.querySelectorAll('#hero .wd.drop').forEach(el => el.classList.remove('drop'));
    d.el.classList.remove('dragging');
    eatClick = true; setTimeout(() => { eatClick = false; }, 60);
    if (!commit || d.over == null) return;
    const w = state.plan.weeks[state.week];
    const s = w.sessions.find(x => x.id === d.sid);
    if (!s || s.day === d.over) return;
    const from = s.day;
    s.day = d.over;
    save(); render();
    const moved = document.querySelector(`#hero .wb[data-sid="${s.id}"]`);
    if (moved) moved.classList.add('landed');
    // varna milt om två tuffa pass hamnar dag efter dag
    const hardOn = k => w.sessions.some(x => x.day === k && HARD.includes(x.type));
    if (HARD.includes(s.type) && (hardOn(s.day - 1) || hardOn(s.day + 1) || w.sessions.some(x => x !== s && x.day === s.day && HARD.includes(x.type))))
      toast(`${s.title} flyttat till ${S.DAYS[s.day].toLowerCase()}. Obs: två tuffa pass i rad – försök ha en lugn dag emellan.`);
    else toast(`${s.title} flyttat från ${S.DAYS[from].toLowerCase()} till ${S.DAYS[s.day].toLowerCase()}.`);
  }
  document.addEventListener('pointerdown', e => {
    if (state.view !== 'week' || e.button > 0) return;
    const el = e.target.closest('#hero .wstrip .wb[data-sid]');
    if (!el) return;
    drag = { el, sid: el.dataset.sid, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, touch: e.pointerType !== 'mouse', on: false, over: null };
    if (drag.touch) drag.timer = setTimeout(() => { if (drag && !drag.on) dragStart(); }, 350);
  });
  document.addEventListener('pointermove', e => {
    if (!drag) return;
    drag.x = e.clientX; drag.y = e.clientY;
    if (drag.on) { dragMove(e.clientX, e.clientY); return; }
    const moved = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy);
    if (drag.touch) { if (moved > 10) { clearTimeout(drag.timer); drag = null; } }
    else if (moved > 6) dragStart();
  });
  document.addEventListener('pointerup', () => { if (drag) dragEnd(true); });
  // på pekskärm kan webbläsaren avbryta pekarhändelserna; då tar touch-händelserna över
  document.addEventListener('pointercancel', () => { if (drag && !(drag.on && drag.touch)) dragEnd(false); });
  document.addEventListener('touchmove', e => {
    if (!drag || !drag.on) return;
    e.preventDefault();
    const p = e.touches[0]; drag.x = p.clientX; drag.y = p.clientY; dragMove(p.clientX, p.clientY);
  }, { passive: false });
  document.addEventListener('touchend', () => { if (drag && drag.on) dragEnd(true); });
  document.addEventListener('click', e => { if (eatClick) { e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && drag) dragEnd(false); });
  document.addEventListener('contextmenu', e => { if (e.target.closest('#hero .wstrip .wb')) e.preventDefault(); });

  // en omladdning börjar alltid utan gammalt passläge i historiken
  try { if (history.state && history.state.sess) history.replaceState(null, ''); } catch (e) { }

  window.addEventListener('popstate', e => {
    if (!state.plan) return;
    const id = e.state && e.state.sess;
    if (id && findSession(id)) { if (state.view !== 'session') state.back = state.view; state.sess = id; state.view = 'session'; render(); window.scrollTo({ top: 0 }); }
    else if (state.view === 'session') closeSession();
  });

  document.addEventListener('keydown', e => {
    if ((state.view !== 'week' && state.view !== 'today') || state.mode === 'wizard' || !state.plan || document.getElementById('timer')) return;
    if (e.altKey || e.ctrlKey || e.metaKey || (e.target.closest && e.target.closest('input, select, textarea'))) return;
    const step = state.view === 'today' ? stepDay : stepWeek;
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
  });

  /* ---------- start ---------- */
  function snap() { window.claude?.hot?.snapshot?.(() => ({ profile: state.profile, step: state.step, mode: state.mode, view: state.view, week: state.week })); }

  function start(hot) {
    const saved = load();
    if (saved) Object.assign(state, saved);
    if (hot && hot.profile) Object.assign(state, hot);
    if (state.plan && (state.plan.version || 1) < 3) {
      // äldre planer saknar intervalldata för timern – räkna om med samma start
      const old = state.plan;
      state.plan = S.buildPlan(state.profile, { holds: old.holds || [], start: S.parseDate(old.start), today: S.parseDate(old.created) });
      save();
    }
    if (state.plan) {
      if (!state.mode) state.mode = 'app';
      if (state.week == null || !state.plan.weeks[state.week]) state.week = Math.min(Math.max(currentWeekIndex(state.plan), 0), state.plan.weeks.length - 1);
    } else state.mode = 'wizard';
    render();
    const r = state.plan && window.StegvisTimer && window.StegvisTimer.pending();
    if (r) { if (findSession(r.sid)) startTimer(r.sid, r); else window.StegvisTimer.forget(); }
  }
  window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
