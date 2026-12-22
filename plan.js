/* Stegvis – träningsmotor.
   Ren logik utan DOM: tar emot en profil och returnerar en plan.
   Fungerar både i webbläsaren (window.Stegvis) och i Node (module.exports). */
(function (root) {
  'use strict';

  const DAYS = ['Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lördag', 'Söndag'];
  const DAYS_SHORT = ['Mån', 'Tis', 'Ons', 'Tor', 'Fre', 'Lör', 'Sön'];

  const AREAS = {
    knee: 'Knä',
    achilles: 'Hälsena',
    calf: 'Vad',
    shin: 'Smalben / benhinna',
    foot: 'Fot / hälsporre',
    hip: 'Höft / säte',
    back: 'Ländrygg',
    hamstring: 'Baksida lår'
  };

  const MEDICAL = {
    chest: 'Bröstsmärta eller tryck över bröstet vid ansträngning',
    dizzy: 'Yrsel eller svimning',
    heart: 'Hjärt-kärlsjukdom eller högt blodtryck',
    diabetes: 'Diabetes',
    pregnant: 'Gravid eller nyligen förlöst',
    surgery: 'Opererad senaste halvåret'
  };

  // weeks: [minst, standard, max]. peak: max löpminuter/vecka per nivå.
  const GOALS = {
    '5k-first': { label: 'Springa 5 km', short: '5 km', km: 5, weeks: [8, 10, 16], peak: { starter: 100, base: 120, mid: 150, adv: 180 }, longCap: 45, race: true, taper: [0.7] },
    '5k-fast': { label: 'Snabbare på 5 km', short: '5 km', km: 5, weeks: [6, 10, 16], peak: { starter: 120, base: 150, mid: 210, adv: 300 }, longCap: 75, race: true, taper: [0.7] },
    '10k': { label: 'Springa 10 km', short: '10 km', km: 10, weeks: [8, 12, 18], peak: { starter: 150, base: 180, mid: 240, adv: 330 }, longCap: 95, race: true, taper: [0.7] },
    half: { label: 'Halvmaraton', short: 'halvmaraton', km: 21.1, weeks: [10, 14, 22], peak: { starter: 200, base: 230, mid: 300, adv: 400 }, longCap: 135, race: true, taper: [0.8, 0.6] },
    marathon: { label: 'Maraton', short: 'maraton', km: 42.2, weeks: [14, 18, 26], peak: { starter: 240, base: 280, mid: 360, adv: 480 }, longCap: 180, race: true, taper: [0.75, 0.55] },
    health: { label: 'Bättre kondition och hälsa', short: 'kondition', weeks: [6, 12, 20], peak: { starter: 120, base: 150, mid: 200, adv: 260 }, longCap: 75, race: false, taper: [] },
    comeback: { label: 'Comeback efter uppehåll eller skada', short: 'comeback', weeks: [6, 10, 16], peak: { starter: 90, base: 120, mid: 180, adv: 240 }, longCap: 70, race: false, taper: [] }
  };

  // Gång–löp-steg: [löp min, gång min, repetitioner]
  const WALKRUN = [
    [1, 1.5, 8], [2, 1.5, 6], [3, 1.5, 5], [4, 1.5, 4], [5, 1.5, 4], [8, 1.5, 3],
    [10, 1.5, 2], [15, 1.5, 2], [20, 0, 1], [25, 0, 1], [30, 0, 1]
  ];

  const PHASES = {
    walkrun: { name: 'Gång–löp', focus: 'Vänja kroppen vid löpningens stötar. Senor och skelett anpassar sig långsammare än kondition, så vi går lugnt fram.' },
    grund: { name: 'Grund', focus: 'Lugn löpning som bygger aerob bas, plus styrka. Inga hårda pass ännu.' },
    bygg: { name: 'Uppbyggnad', focus: 'Ett kvalitetspass i veckan (fartlek, backar, tröskel). Längre långpass.' },
    spec: { name: 'Specifik', focus: 'Pass i målfart för ditt lopp. Volymen ligger stilla – kvaliteten ökar.' },
    taper: { name: 'Nedtrappning', focus: 'Mindre volym, kvar lite fart. Kroppen hinner återhämta sig inför loppet.' }
  };

  /* ---------- hjälpfunktioner ---------- */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const round5 = v => Math.max(5, Math.round(v / 5) * 5);

  function parseTime(s) {
    if (!s) return 0;
    const parts = String(s).trim().split(':').map(Number);
    if (parts.some(isNaN)) return 0;
    let t = 0;
    for (const x of parts) t = t * 60 + x;
    return parts.length === 1 ? t * 60 : t; // "25" tolkas som 25 min
  }

  function fmtPace(secPerKm) {
    const m = Math.floor(secPerKm / 60);
    const s = Math.round(secPerKm % 60);
    return s === 60 ? `${m + 1}:00` : `${m}:${String(s).padStart(2, '0')}`;
  }

  function mondayOf(d) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const wd = (x.getDay() + 6) % 7;
    x.setDate(x.getDate() - wd);
    return x;
  }

  function addDays(d, n) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() + n);
    return x;
  }

  function parseDate(s) {
    if (!s) return null;
    const [y, m, d] = s.split('-').map(Number);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d);
  }

  function dateKey(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  /* ---------- åldersgrupper ----------
     Ålder påverkar gradvis: återhämtning, senornas tålighet och (för unga) skelett som växer. */
  const AGE_BANDS = [
    { key: 'youth', max: 17, label: 'under 18', rate: 0.02, deloadEvery: 3, maxRunDays: 4, maxQ: 1, peakCap: 200, longCap: 90,
      title: 'Anpassad för en ung löpare', text: 'Skelettet växer fortfarande och tillväxtzonerna vid häl och knä är känsliga. Planen har ett tak för mängd och långpass, lättare vecka var 3:e vecka och högst ett hårt pass i veckan. Variera gärna med andra idrotter.' },
    { key: 'adult', max: 39, label: '18–39', rate: 0, deloadEvery: 4 },
    { key: 'forty', max: 49, label: '40–49', rate: 0.01, deloadEvery: 4,
      title: 'Lite lugnare ökning från 40', text: 'Senor blir stelare och återhämtningen tar något längre tid. Planen ökar därför lite långsammare, och tåhävningar för vad och hälsena är extra viktiga.' },
    { key: 'fifty', max: 59, label: '50–59', rate: 0.02, deloadEvery: 3,
      title: 'Mer återhämtning från 50', text: 'Lättare vecka var 3:e vecka i stället för var 4:e, och långsammare ökning. Tung styrketräning motverkar att muskelmassan minskar.' },
    { key: 'sixty', max: 200, label: '60+', rate: 0.03, deloadEvery: 3, maxRunDays: 4, maxQ: 1,
      title: 'Anpassad för 60+', text: 'Högst fyra löppass och ett hårt pass i veckan, så att det blir vilodagar emellan. Lättare vecka var 3:e vecka. Styrka och balans är nästan lika viktigt som löpningen.' }
  ];

  function ageBand(age) {
    const a = +age;
    if (!a) return { ...AGE_BANDS[1], unknown: true };
    return AGE_BANDS.find(b => a <= b.max);
  }

  /* ---------- bedömning av löparen ---------- */
  function level(p) {
    if (p.experience === 'none' || !p.canRun30) return 'starter';
    const km = +p.weeklyKm || 0;
    if (km < 15 || p.experience === 'new') return 'base';
    if (km <= 40 || p.experience === 'some') return 'mid';
    return 'adv';
  }

  function paces(p, lvl) {
    const t5 = parseTime(p.fiveK);
    const defaults = { starter: 480, base: 420, mid: 360, adv: 315 }; // lugn fart, s/km
    if (t5 >= 12 * 60 && t5 <= 60 * 60) {
      const p5 = t5 / 5;
      return {
        known: true,
        easy: [p5 * 1.22, p5 * 1.35],
        tempo: p5 * 1.07,
        p10: p5 * 1.04,
        p5: p5,
        half: p5 * 1.1,
        mar: p5 * 1.16,
        easyMid: p5 * 1.28
      };
    }
    return { known: false, easyMid: defaults[lvl] };
  }

  function goalPace(p) {
    const g = GOALS[p.goal];
    const t = parseTime(p.targetTime);
    if (!g || !g.km || !t) return 0;
    const pace = t / g.km;
    return pace > 150 && pace < 720 ? pace : 0;
  }

  /* ---------- veckodagar ---------- */
  function cyclicGaps(days) {
    const s = [...days].sort((a, b) => a - b);
    return s.map((d, i) => (i === s.length - 1 ? s[0] + 7 - d : s[i + 1] - d));
  }

  function chooseRunDays(avail, n, longDay) {
    const pool = avail.filter(d => d !== longDay);
    let best = null;
    const pick = (start, acc) => {
      if (acc.length === n - 1) {
        const days = [...acc, longDay];
        const gaps = cyclicGaps(days);
        const score = Math.min(...gaps) * 100 - gaps.filter(g => g === 1).length * 10 - Math.max(...gaps);
        if (!best || score > best.score) best = { score, days };
        return;
      }
      for (let i = start; i < pool.length; i++) pick(i + 1, [...acc, pool[i]]);
    };
    pick(0, []);
    return best ? best.days.sort((a, b) => a - b) : [longDay];
  }

  const dist = (a, b) => { const d = Math.abs(a - b); return Math.min(d, 7 - d); };

  function chooseQualityDays(runDays, longDay, n) {
    if (n <= 0) return [];
    const pool = runDays.filter(d => d !== longDay && dist(d, longDay) >= 2);
    const fallback = runDays.filter(d => d !== longDay);
    const src = pool.length >= n ? pool : fallback;
    let best = null;
    const pick = (start, acc) => {
      if (acc.length === n) {
        const all = [...acc, longDay];
        let m = 9;
        for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) m = Math.min(m, dist(all[i], all[j]));
        // dagen före långpasset är sämst
        const pen = acc.includes((longDay + 6) % 7) ? 1 : 0;
        const score = m * 10 - pen * 5;
        if (!best || score > best.score) best = { score, days: acc };
        return;
      }
      for (let i = start; i < src.length; i++) pick(i + 1, [...acc, src[i]]);
    };
    pick(0, []);
    return best ? best.days : [];
  }

  function chooseStrengthDays(avail, runDays, qDays, longDay, n, lvl) {
    if (n <= 0) return [];
    const chosen = [];
    for (let k = 0; k < n; k++) {
      let best = null;
      for (const d of avail) {
        if (chosen.includes(d)) continue;
        let s = 0;
        if (d === longDay) s += 6;
        if (d === (longDay + 6) % 7) s += 4;
        if (chosen.some(c => dist(c, d) <= 1)) s += 8;
        if (!runDays.includes(d)) s += 1; // behåll vilodagar
        if (qDays.includes(d) && (lvl === 'mid' || lvl === 'adv')) s -= 2; // hårt på hårda dagar
        if (!best || s < best.s) best = { s, d };
      }
      if (best) chosen.push(best.d);
    }
    return chosen.sort((a, b) => a - b);
  }

  /* ---------- styrka ---------- */
  const EX = {
    squat: { name: 'Knäböj', how: 'Fötterna axelbrett, sitt ner bakåt tills låren är vågräta. Knäna följer tårna.', eq: { none: 'Kroppsvikt, tempo 3 s ner', home: 'Goblet squat med hantel/kettlebell', gym: 'Knäböj med skivstång eller goblet squat' } },
    split: { name: 'Bulgarisk utfallsböj', how: 'Bakre foten på en bänk/stol. Sänk dig rakt ner, främre knät över foten.', eq: { none: 'Kroppsvikt', home: 'Med hantlar', gym: 'Med hantlar eller i smithmaskin' } },
    lunge: { name: 'Utfall bakåt', how: 'Kliv bakåt, sänk bakre knät mot golvet, tryck tillbaka med främre benet.', eq: { none: 'Kroppsvikt', home: 'Med hantlar', gym: 'Med hantlar' } },
    rdl: { name: 'Rumänsk marklyft på ett ben', how: 'Fäll framåt i höften med rak rygg, bakre benet lyfts. Känn baksida lår.', eq: { none: 'Kroppsvikt, håll i en vägg vid behov', home: 'Hantel i motsatt hand', gym: 'Hantel eller kettlebell' } },
    bridge: { name: 'Höftlyft på ett ben', how: 'Ligg på rygg, ena foten i golvet. Lyft höften tills kropp och lår är i linje, 2 s stopp.', eq: { none: 'Kroppsvikt', home: 'Vikt på höften', gym: 'Hip thrust med skivstång (två ben)' } },
    calf: { name: 'Tåhävningar, raka ben', how: 'På en trappkant. Upp på 1 s, ner långsamt på 3 s under kanten. Ett ben i taget när det går.', eq: { none: 'Kroppsvikt, ett ben', home: 'Hantel i handen', gym: 'I maskin eller med hantel' } },
    soleus: { name: 'Tåhävningar, böjda knän', how: 'Som tåhävning men med knät lätt böjt – tränar soleus, löparens viktigaste vadmuskel.', eq: { none: 'Kroppsvikt, ett ben', home: 'Hantel på låret', gym: 'Sittande vadpress' } },
    sideplank: { name: 'Sidoplanka', how: 'Armbåge under axeln, kroppen rak. Svårare: lyft övre benet.', eq: { none: 'Kroppsvikt', home: 'Kroppsvikt', gym: 'Kroppsvikt' } },
    deadbug: { name: 'Dead bug', how: 'Ligg på rygg, armar och ben i luften. Sträck motsatt arm och ben långsamt, ländryggen kvar i golvet.', eq: { none: 'Kroppsvikt', home: 'Kroppsvikt', gym: 'Kroppsvikt' } },
    stepdown: { name: 'Step-down', how: 'Stå på en låda/trappsteg på ett ben. Sänk andra hälen långsamt mot golvet, knät rakt över foten.', eq: { none: 'Trappsteg', home: 'Trappsteg', gym: 'Låda' } },
    stepup: { name: 'Step-up', how: 'Kliv upp på en stol/låda, tryck med främre benet, kontrollerat ner.', eq: { none: 'Stol eller trappa', home: 'Med hantlar', gym: 'Med hantlar' } },
    pogo: { name: 'Pogohopp', how: 'Små, snabba hopp på fotbladet med nästan raka knän. Tyst och fjädrande.', eq: { none: 'Kroppsvikt', home: 'Kroppsvikt', gym: 'Kroppsvikt' }, plyo: true },
    skips: { name: 'Hoppsteg och enbenshopp', how: 'Hoppsteg med hög knälyft, sedan 3–5 kontrollerade hopp på ett ben framåt.', eq: { none: 'Kroppsvikt', home: 'Kroppsvikt', gym: 'Kroppsvikt' }, plyo: true },
    birddog: { name: 'Fågelhund', how: 'På alla fyra. Sträck motsatt arm och ben, håll 3 s, rak rygg.', eq: { none: 'Kroppsvikt', home: 'Kroppsvikt', gym: 'Kroppsvikt' } },
    clam: { name: 'Musslan med gummiband', how: 'Sidliggande, knäna böjda. Öppna övre knät utan att rulla bakåt.', eq: { none: 'Utan band', home: 'Gummiband runt knäna', gym: 'Gummiband eller abduktormaskin' } },
    wallsit: { name: 'Väggsittning (isometrisk)', how: 'Rygg mot väggen, knän i ca 60–90°. Smärtlindrande för knä/knäskål.', eq: { none: 'Kroppsvikt', home: 'Kroppsvikt', gym: 'Eller isometrisk benspark i maskin' } },
    isocalf: { name: 'Isometrisk tåhävning', how: 'Stå på tå på ett ben och håll still 30–45 s. Lugnar ofta en irriterad hälsena.', eq: { none: 'Kroppsvikt', home: 'Med hantel', gym: 'I maskin' } },
    tibialis: { name: 'Tålyft (tibialis)', how: 'Luta ryggen mot en vägg med hälarna en bit fram, lyft tårna mot smalbenen.', eq: { none: 'Mot vägg', home: 'Mot vägg', gym: 'Tibialismaskin eller vikt på foten' } },
    rathleff: { name: 'Tåhävning med handduk under tårna', how: 'Rulla en handduk under tårna så de böjs uppåt. Långsamma tåhävningar 3 s upp, 2 s stopp, 3 s ner.', eq: { none: 'Ett ben, kroppsvikt', home: 'Med ryggsäck med vikt', gym: 'Med hantel' } },
    shortfoot: { name: 'Kort fot och tågymnastik', how: 'Dra ihop fotvalvet utan att krulla tårna. Lyft stortån ensam, sedan de fyra andra.', eq: { none: 'Barfota', home: 'Barfota', gym: 'Barfota' } },
    nordic: { name: 'Nordic hamstring', how: 'Knäställ, fötterna fasthållna. Fäll framåt så långsamt du kan, ta emot med händerna.', eq: { none: 'Fötterna under soffa', home: 'Fötterna under soffa', gym: 'I maskin eller med partner' } },
    balance: { name: 'Enbensstående med rörelse', how: 'Stå på ett ben, lätt böjt knä. För andra foten framåt, åt sidan och bakåt och nudda golvet. Håll i något om det behövs.', eq: { none: 'Kroppsvikt', home: 'Kroppsvikt, sedan på en kudde', gym: 'På balansplatta' } },
    monster: { name: 'Monster walk', how: 'Gummiband runt anklarna, lätt böjda knän, gå i sidled och diagonalt.', eq: { none: 'Utan band, i lätt knäböj', home: 'Med gummiband', gym: 'Med gummiband' } }
  };

  const AGE_NOTES = {
    youth: ['Ung löpare', 'Teknik före vikt. Kroppsvikt och lätta vikter räcker långt – öka bara när rörelsen sitter perfekt.'],
    forty: ['40+', 'Prioritera tåhävningar (raka och böjda knän). Vad och hälsena är det som oftast strular från 40.'],
    fifty: ['50+', 'Våga ta i: tunga set med få repetitioner bromsar att muskelmassa och benmassa minskar. Balansövningen minskar risken för fall.'],
    sixty: ['60+', 'Styrka och balans är din bästa skadeförsäkring. Inga hopp i programmet – tunga, kontrollerade rörelser ger samma effekt med mindre risk.']
  };

  const AREA_EX = {
    knee: { ex: ['wallsit', 'stepdown', 'clam'], note: 'Höft- och lårstyrka avlastar knät. Väggsittning dämpar ofta knäskålssmärta.' },
    achilles: { ex: ['isocalf', 'soleus'], note: 'Senor behöver långsam, tung belastning. Undvik backar och snabba intervaller tills det är lugnt.' },
    calf: { ex: ['soleus', 'calf'], note: 'Vadmuskeln tar upp till ca 8 gånger kroppsvikten per steg – den måste vara stark.' },
    shin: { ex: ['tibialis', 'calf'], note: 'Ömhet på en punkt på skenbenet kan vara stressfraktur – låt en läkare undersöka det.' },
    foot: { ex: ['rathleff', 'shortfoot'], note: 'Tung tåhävning med handduk under tårna är väl beprövad vid hälsporre.' },
    hip: { ex: ['clam', 'monster', 'sideplank'], note: 'Sätesmusklerna håller bäckenet stabilt i varje steg.' },
    back: { ex: ['birddog', 'deadbug'], note: 'Bålstabilitet minskar rotation och svank i trötta lägen.' },
    hamstring: { ex: ['nordic', 'bridge'], note: 'Börja Nordic med få repetitioner – den ger kraftig träningsvärk de första gångerna.' }
  };

  function strengthProgram(p, phaseKey) {
    const band = ageBand(p.age);
    const eq = p.equipment || 'none';
    const areas = [...new Set([...(p.painAreas || []), ...(p.pastInjuries || [])])];
    const painNow = p.painNow && p.painNow !== 'none';
    const allowPlyo = (phaseKey === 'bygg' || phaseKey === 'spec') && !painNow && band.key !== 'sixty';
    const A = ['squat', 'rdl', 'calf', 'sideplank'];
    const B = [eq === 'none' ? 'lunge' : 'split', 'bridge', 'soleus', 'deadbug'];
    if (eq !== 'none') B.splice(1, 0, 'stepup');
    if (band.key === 'sixty' || band.key === 'fifty') B.push('balance');
    if (band.key === 'sixty') A.push('stepup');
    if (allowPlyo) { A.unshift('pogo'); B.unshift('skips'); }

    const extra = [];
    for (const a of areas) for (const id of (AREA_EX[a] || { ex: [] }).ex) if (!A.includes(id) && !B.includes(id) && !extra.includes(id)) extra.push(id);
    extra.forEach((id, i) => (i % 2 ? B : A).push(id));

    const doses = {
      walkrun: { sets: '2 set', reps: '10–15 rep', tempo: 'Lugnt tempo, fokus på teknik. Ska kännas lagom – du ska orka 2–3 rep till.' },
      grund: { sets: '2–3 set', reps: '10–15 rep', tempo: 'Kontrollerat, 3 s i den sänkande fasen. Lämna 2–3 rep i reserv.' },
      bygg: { sets: '3 set', reps: '6–10 rep', tempo: eq === 'none' ? 'Långsammare och på ett ben för att göra det tyngre.' : 'Öka vikten när du klarar alla rep. 1–2 rep i reserv.' },
      spec: { sets: '2–3 set', reps: '4–8 rep', tempo: eq === 'none' ? 'Explosivt upp, långsamt ner.' : 'Tungt och explosivt upp. Mindre volym än förra fasen.' },
      taper: { sets: '1–2 set', reps: '5–8 rep', tempo: 'Behåll rörelserna men halvera volymen. Ingen träningsvärk före loppet.' }
    };
    const dose = doses[phaseKey] || doses.grund;
    const mk = id => {
      const e = EX[id];
      const special = {
        balance: '2–3 × 30 s/ben', pogo: '2–3 × 20 s', skips: '2–3 × 20 m', sideplank: '2–3 × 30 s/sida', isocalf: '4–5 × 30–45 s',
        wallsit: '4–5 × 30–45 s', nordic: '2 × 3–6 rep', shortfoot: '2 × 10 rep', birddog: '2 × 8/sida', deadbug: '2–3 × 8/sida', monster: '2 × 10 m/riktning'
      };
      return { id, name: e.name, how: e.how, variant: e.eq[eq], dose: special[id] || `${dose.sets} × ${dose.reps}`, plyo: !!e.plyo, rehab: extra.includes(id) };
    };
    return {
      dose,
      A: A.map(mk),
      B: B.map(mk),
      notes: [
        ...(AGE_NOTES[band.key] && !band.unknown ? [{ area: AGE_NOTES[band.key][0], note: AGE_NOTES[band.key][1] }] : []),
        ...areas.filter(a => AREA_EX[a]).map(a => ({ area: AREAS[a], note: AREA_EX[a].note }))
      ]
    };
  }

  const WARMUP = [
    '5 min lugn jogg eller rask promenad',
    'Bensvingar framåt/bakåt och i sidled, 10 per ben',
    'Utfall med rotation, 5 per sida',
    'Höga knän och hälspark, 2 × 15 m',
    'Före fartpass: 3–4 stegringar à 15 s'
  ];

  /* ---------- pass ---------- */
  function paceText(pc, kind) {
    if (!pc.known) return '';
    switch (kind) {
      case 'easy': return `ca ${fmtPace(pc.easy[0])}–${fmtPace(pc.easy[1])} /km`;
      case 'tempo': return `ca ${fmtPace(pc.tempo)} /km`;
      case 'p10': return `ca ${fmtPace(pc.p10)} /km`;
      case 'p5': return `ca ${fmtPace(pc.p5)} /km`;
      case 'half': return `ca ${fmtPace(pc.half)} /km`;
      case 'mar': return `ca ${fmtPace(pc.mar)} /km`;
      default: return '';
    }
  }

  const INT = {
    walk: 'Rask promenad. Löpningen i lugn pratfart – det ska kännas lätt.',
    easy: 'Lugnt (RPE 3–4 av 10). Du ska kunna prata i hela meningar.',
    tempo: 'Tröskel (RPE 6–7). Kontrollerat ansträngt, du kan säga korta meningar.',
    hard: 'Hårt (RPE 8). Bara några ord i taget. Jämn fart – sista repetitionen ska gå lika fort som första.',
    race: 'Lopp! Börja lite lugnare än du tror och öka efter halva.'
  };

  function walkRunSession(step, idx) {
    const [run, walk, reps] = step;
    const main = run * reps + walk * Math.max(0, reps - 1);
    const minutes = Math.round(main + 10);
    const title = walk ? `Gång–löp ${reps} × ${run} min` : `Löp ${run} min i ett svep`;
    const steps = ['5 min rask promenad som uppvärmning'];
    steps.push(walk ? `${reps} omgångar: ${fmtMin(run)} löpning, ${fmtMin(walk)} gång (sista gången utan gång)` : `${run} min lugn löpning utan paus`);
    steps.push('5 min promenad och lätt stretch av vader och höftböjare');
    return { type: 'walkrun', title, minutes, run: run * reps, intensity: INT.walk, steps, idx, wr: [run, walk, reps] };
  }

  function fmtMin(m) {
    if (m < 1) return `${Math.round(m * 60)} s`;
    if (m % 1) return `${Math.floor(m)} min ${Math.round((m % 1) * 60)} s`;
    return `${m} min`;
  }

  function qualitySession(kind, minutes, prog, pc, p) {
    // prog = 0..1, hur långt in i fasen vi är
    const wu = minutes >= 45 ? 15 : 10;
    const cd = 10;
    const mainMin = Math.max(8, minutes - wu - cd);
    const s = { type: 'quality', minutes, intensity: INT.hard, steps: [] };
    s.steps.push(`${wu} min lugn uppvärmning + rörlighet + 3–4 stegringar`);
    if (kind === 'fartlek') {
      const reps = clamp(Math.round(mainMin / 2.5), 5, 10);
      s.title = `Fartlek ${reps} × 1 min`;
      s.steps.push(`${reps} × 1 min rask fart / 1½ min lugn jogg`);
      s.intensity = 'Rask men avslappnad (RPE 7). Fartleken ska kännas lekfull, inte maximal.';
      s.q = { reps, work: 60, rest: 90, workLabel: 'Rask fart', restLabel: 'Lugn jogg' };
    } else if (kind === 'hills') {
      const reps = clamp(Math.round(4 + prog * 6), 4, 10);
      s.title = `Backintervaller ${reps} × 45 s`;
      s.steps.push(`${reps} × 45 s uppför i en lagom brant backe, jogga lugnt ner`);
      s.intensity = 'Hårt uppför (RPE 8) med hög knälyft och korta steg. Backar ger styrka med mindre stötar.';
      s.q = { reps, work: 45, rest: 90, workLabel: 'Uppför backen', restLabel: 'Jogga lugnt ner' };
    } else if (kind === 'tempo') {
      const blocks = prog < 0.34 ? [2, 8] : prog < 0.67 ? [3, 8] : [3, 10];
      const fit = Math.min(blocks[1], Math.floor((mainMin - 2 * (blocks[0] - 1)) / blocks[0]));
      const len = Math.max(5, fit);
      s.title = `Tröskel ${blocks[0]} × ${len} min`;
      s.steps.push(`${blocks[0]} × ${len} min i tröskelfart ${paceText(pc, 'tempo')}, 2 min lugn jogg mellan`.replace('  ', ' '));
      s.intensity = INT.tempo;
      s.q = { reps: blocks[0], work: len * 60, rest: 120, workLabel: 'Tröskelfart', restLabel: 'Lugn jogg' };
    } else if (kind === 'i5') {
      const reps = clamp(Math.round(4 + prog * 3), 4, 7);
      s.title = `Intervaller ${reps} × 3 min`;
      s.q = { reps, work: 180, rest: 120, workLabel: '5 km-fart', restLabel: 'Jogg vila' };
      s.steps.push(`${reps} × 3 min (ca 600–800 m) i 5 km-fart ${paceText(pc, 'p5')}, 2 min jogg vila`.replace('  ', ' '));
    } else if (kind === 'i10') {
      const reps = clamp(Math.round(3 + prog * 3), 3, 6);
      s.title = `Intervaller ${reps} × 5 min`;
      s.steps.push(`${reps} × 5 min (ca 1 km) i 10 km-fart ${paceText(pc, 'p10')}, 90 s jogg vila`.replace('  ', ' '));
      s.intensity = 'Ansträngt (RPE 7–8). Fart du tror du kan hålla i ett 10 km-lopp.';
      s.q = { reps, work: 300, rest: 90, workLabel: '10 km-fart', restLabel: 'Jogg vila' };
    } else if (kind === 'sharpen') {
      s.title = 'Kort skärpning';
      s.steps.push('5 × 1 min i loppfart, 2 min jogg vila – ska kännas lätt');
      s.intensity = 'Loppfart men kort. Du ska gå därifrån pigg.';
      s.q = { reps: 5, work: 60, rest: 120, workLabel: 'Loppfart', restLabel: 'Jogg vila' };
    }
    s.steps.push(`${cd} min lugn nedjogg`);
    if (s.q) { s.q.wu = wu; s.q.cd = cd; }
    return s;
  }

  function longSession(minutes, phaseKey, goalKey, pc, prog) {
    const s = { type: 'long', title: `Långpass ${minutes} min`, minutes, intensity: INT.easy + ' Långsammare än du tror.', steps: [] };
    if (phaseKey === 'spec' && goalKey === 'half' && minutes >= 70) {
      const seg = prog > 0.5 ? 20 : 10;
      s.steps.push(`Lugnt i ${minutes - seg - 5} min`, `${seg} min i halvmaratonfart ${paceText(pc, 'half')}`.trim(), '5 min lugnt');
      s.title += ' med fart på slutet';
      s.parts = [[minutes - seg - 5, 'easy', 'Lugnt'], [seg, 'hard', 'Halvmaratonfart'], [5, 'easy', 'Lugnt']];
    } else if (phaseKey === 'spec' && goalKey === 'marathon' && minutes >= 90) {
      const seg = prog > 0.5 ? 20 : 15;
      s.steps.push(`Lugnt i ${minutes - 2 * seg - 15} min`, `2 × ${seg} min i maratonfart ${paceText(pc, 'mar')}, 5 min lugnt mellan`.replace('  ', ' '), '10 min lugnt');
      s.title += ' med maratonfart';
      s.parts = [[minutes - 2 * seg - 15, 'easy', 'Lugnt'], [seg, 'hard', 'Maratonfart'], [5, 'easy', 'Lugnt'], [seg, 'hard', 'Maratonfart'], [10, 'easy', 'Lugnt']];
    } else {
      s.steps.push(`${minutes} min lugn löpning ${paceText(pc, 'easy')}`.trim());
      s.parts = [[minutes, 'easy', 'Lugn löpning']];
      if (minutes >= 75) s.steps.push('Ta med vätska. Öva på energi (gel/sportdryck) om passet är över 90 min.');
    }
    return s;
  }

  function easySession(minutes, pc, strides) {
    const s = { type: 'easy', title: `Lugn löpning ${minutes} min`, minutes, intensity: INT.easy, steps: [`${minutes} min lugnt ${paceText(pc, 'easy')}`.trim()] };
    s.strides = !!strides;
    if (strides) {
      s.title += ' + stegringar';
      s.steps.push('Avsluta med 4–6 stegringar à 15–20 s: öka mjukt till snabb men avslappnad fart, gå tillbaka');
    }
    return s;
  }

  function pickQualityKind(phaseKey, goalKey, n, weekInPhase, p, slot) {
    const sensitive = (p.painAreas || []).concat(p.pastInjuries || []).some(a => a === 'achilles' || a === 'calf');
    if (phaseKey === 'bygg') {
      const cycle = sensitive ? ['fartlek', 'tempo'] : ['fartlek', 'hills', 'tempo'];
      return cycle[(weekInPhase + slot) % cycle.length];
    }
    if (phaseKey === 'spec') {
      const byGoal = {
        '5k-first': ['fartlek', 'i5'], '5k-fast': ['i5', 'tempo'], '10k': ['i10', 'tempo'],
        half: ['tempo', 'i10'], marathon: ['tempo', 'i10'], health: ['fartlek', 'tempo'], comeback: ['fartlek', 'tempo']
      }[goalKey] || ['tempo', 'fartlek'];
      return byGoal[slot % byGoal.length];
    }
    if (phaseKey === 'taper') return 'sharpen';
    return 'fartlek';
  }

  /* ---------- planen ---------- */
  function buildPlan(p, opts) {
    opts = opts || {};
    const holds = new Set(opts.holds || []);
    const today = opts.today ? new Date(opts.today) : new Date();
    const lvl = level(p);
    const goalKey = GOALS[p.goal] ? p.goal : 'health';
    const goal = GOALS[goalKey];
    const pc = paces(p, lvl);
    const gp = goalPace(p);
    const band = ageBand(p.age);
    const painNow = p.painNow || 'none';
    const past = p.pastInjuries || [];
    const areas = [...new Set([...(p.painAreas || []), ...past])];
    const otherCaution = past.length >= 2 || painNow !== 'none' || p.sleep === 'poor';
    const cautious = otherCaution || band.rate > 0;
    const deloadEvery = otherCaution ? 3 : band.deloadEvery;
    const warnings = [];
    const rules = [];

    let avail = (p.days && p.days.length ? [...p.days] : [1, 3, 6]).map(Number).sort((a, b) => a - b);
    if (avail.length < 2) { avail = [...new Set([...avail, (avail[0] + 3) % 7])].sort((a, b) => a - b); warnings.push({ level: 'info', text: 'Du valde bara en dag. Löpning behöver minst två pass i veckan för att kroppen ska anpassa sig, så vi lade till en dag.' }); }
    const weekdayMin = clamp(+p.weekdayMin || 45, 20, 120);
    const longMax = clamp(+p.longMin || 60, 30, 240);

    /* medicinska varningar */
    const med = (p.medical || []).filter(m => MEDICAL[m]);
    if (med.length) warnings.push({ level: 'stop', text: `Prata med läkare innan du börjar träna. Du angav: ${med.map(m => MEDICAL[m].toLowerCase()).join(', ')}. Planen kan följas när du fått klartecken.` });
    if (painNow === 'ongoing') warnings.push({ level: 'stop', text: 'Du har ont just nu. Låt en fysioterapeut bedöma skadan. Planen börjar med gång–löp och alternativ träning, och smärtan styr hur fort du går framåt.' });
    if ((p.painAreas || []).includes('shin')) warnings.push({ level: 'warn', text: 'Smärta i skenbenet som sitter på en tydlig punkt, eller som gör ont även i vila, kan vara en stressfraktur. Låt en läkare undersöka det innan du springer.' });
    if (p.sleep === 'poor') warnings.push({ level: 'info', text: 'Dålig sömn ökar skaderisken och sänker återhämtningen. Planen har därför en lättare vecka oftare.' });

    /* gång–löp-fas */
    const walkRun = lvl === 'starter' || painNow === 'ongoing';
    let wrStart = 0;
    if (walkRun) {
      if (painNow === 'ongoing' && lvl !== 'starter') wrStart = lvl === 'base' ? 3 : 5;
      else if ((+p.runsPerWeek || 0) >= 2 && (+p.longestKm || 0) >= 2) wrStart = 2;
    }
    const wrWeeks = [];
    if (walkRun) {
      let step = wrStart, n = 0, sinceRepeat = 0;
      while (step < WALKRUN.length) {
        const isHold = holds.has(wrWeeks.length);
        const repeat = isHold || (sinceRepeat === deloadEvery - 1 && step > wrStart);
        wrWeeks.push({ step: repeat ? Math.max(wrStart, step - 1) : step, repeat });
        if (repeat) sinceRepeat = 0; else { step++; sinceRepeat++; }
        if (++n > 30) break;
      }
    }

    /* antal veckor */
    const raceDate = goal.race ? parseDate(p.raceDate) : null;
    const start = opts.start ? new Date(opts.start) : (() => { const m = mondayOf(today); return addDays(m, ((today.getDay() + 6) % 7) === 0 ? 0 : 7); })();
    let total;
    let raceDay = null;
    let tooShort = false, needed = 0;
    if (raceDate && raceDate > start) {
      total = Math.floor((mondayOf(raceDate) - start) / 864e5 / 7) + 1;
      raceDay = (raceDate.getDay() + 6) % 7;
      // samma längd som planen själv föreslår utan datum är minimum för nybörjare mot 5 km
      needed = walkRun && goalKey === '5k-first' ? wrWeeks.length + 2 : goal.weeks[0] + (walkRun ? wrWeeks.length : 0);
      if (total < needed) {
        tooShort = true;
        warnings.push({ level: 'warn', text: `Det är ${total} veckor kvar till loppet. För ditt utgångsläge rekommenderar vi minst ${needed} veckor. Planen är byggd så säkert det går, men sätt hellre ett lägre mål, välj ett kortare lopp eller ett senare datum.` });
      }
      if (total > 30) total = 30;
      if (total < 2) total = 2;
    } else {
      total = goal.weeks[1] + (walkRun ? wrWeeks.length : 0);
      if (walkRun && goalKey === '5k-first') total = wrWeeks.length + 2;
      total = Math.min(total, 30);
    }
    total += [...holds].filter(h => h >= wrWeeks.length).length && !raceDate ? [...holds].filter(h => h >= wrWeeks.length).length : 0;

    if (lvl === 'starter' && (goalKey === 'half' || goalKey === 'marathon')) {
      warnings.push({ level: 'warn', text: `Ett ${goal.short} är ett stort steg från att börja springa. Planen bygger först upp till 30 minuters löpning och fortsätter sedan försiktigt. Ett 5 eller 10 km-lopp på vägen är ett bra delmål.` });
    }

    const wrCount = Math.min(wrWeeks.length, total);
    const runWeeks = total - wrCount;
    const taperLen = goal.race && runWeeks >= 6 ? goal.taper.length : goal.race && runWeeks >= 3 ? 1 : 0;

    /* fasindelning för löpveckorna */
    const buildLen = runWeeks - taperLen;
    let grundLen, byggLen, specLen;
    if (goal.race) {
      grundLen = Math.round(buildLen * (lvl === 'base' || walkRun || painNow !== 'none' ? 0.4 : 0.3));
      specLen = Math.round(buildLen * 0.3);
      byggLen = buildLen - grundLen - specLen;
    } else {
      grundLen = Math.round(buildLen * (goalKey === 'comeback' ? 0.6 : 0.4));
      byggLen = buildLen - grundLen;
      specLen = 0;
    }
    if (buildLen > 0 && grundLen < 1) grundLen = 1;

    /* volym */
    const runDaysCap = Math.min(avail.length, lvl === 'adv' ? 6 : 5, band.maxRunDays || 7);
    const availMin = Math.max(60, (runDaysCap - 1) * weekdayMin + longMax);
    const peakTarget = Math.min(goal.peak[lvl] || goal.peak.base, band.peakCap || 1e9);
    const longCap = Math.min(goal.longCap, band.longCap || 1e9);
    let currentMin = (+p.weeklyKm || 0) * pc.easyMid / 60;
    if (walkRun) currentMin = 90;
    if (painNow === 'mild') currentMin *= 0.8;
    currentMin = clamp(currentMin, 60, availMin);
    const peak = Math.max(Math.min(peakTarget, availMin), Math.min(currentMin, availMin));
    let rate = lvl === 'base' ? 0.07 : 0.08;
    rate -= Math.max(band.rate, otherCaution ? 0.02 : 0) + (otherCaution && band.rate ? 0.01 : 0);
    rate = Math.max(0.04, Math.round(rate * 100) / 100);
    if (band.key === 'youth' && goalKey === 'marathon') warnings.push({ level: 'warn', text: 'Maraton rekommenderas inte före 18 års ålder. Planen har ett tak för mängden, så den räcker inte för att genomföra ett maraton säkert. Välj hellre 10 km eller halvmaraton.' });
    if (band.key === 'youth' && goalKey === 'half' && +p.age < 16) warnings.push({ level: 'warn', text: 'Halvmaraton är långt för en växande kropp. 5 eller 10 km är bättre mål före 16 års ålder.' });
    if (peak < peakTarget * 0.85 && goal.race && !tooShort) warnings.push({ level: 'info', text: `Med den tid du har valt landar planen på ca ${Math.round(availMin)} min löpning i veckan. Det räcker för att genomföra loppet, men mer tid ger mer marginal.` });

    const weeks = [];
    let lastBuild = currentMin;
    let sinceDeload = 0;
    let topReached = currentMin;
    let recentLong = [];
    const priorLong = (+p.longestKm || 0) * pc.easyMid / 60;
    let longSeed = walkRun ? 30 : Math.max(priorLong, currentMin / Math.max(2, Math.min(avail.length, 4)));

    for (let i = 0; i < total; i++) {
      const date = addDays(start, i * 7);
      const w = { index: i, date: dateKey(date), sessions: [], hold: holds.has(i) };

      if (i < wrCount) {
        const wr = wrWeeks[i];
        w.phase = 'walkrun';
        w.kind = wr.repeat ? 'repeat' : 'build';
        const nRun = Math.min(avail.length, 3);
        // planen tar slut redan under gång–löp-fasen (för kort tid till loppet): loppet läggs ändå in sista veckan
        const wrRace = goal.race && i === total - 1;
        const longDay = wrRace && raceDay !== null ? raceDay : avail.includes(6) ? 6 : avail.includes(5) ? 5 : avail[avail.length - 1];
        const runDays = chooseRunDays([...new Set([...avail, longDay])], nRun, longDay);
        const sDays = chooseStrengthDays(avail, runDays, [], longDay, wrRace ? Math.min(1, +p.strengthPerWeek || 0) : clamp(+p.strengthPerWeek || 0, 0, 2), lvl);
        runDays.forEach(d => {
          if (wrRace && d === longDay) w.sessions.push({ day: d, type: 'race', title: `Lopp: ${goal.label}`, minutes: 0, intensity: INT.race, steps: raceStepsWalk(WALKRUN[wr.step], goalKey) });
          else if (!(wrRace && dist(d, longDay) < 2)) w.sessions.push({ day: d, ...walkRunSession(WALKRUN[wr.step], wr.step) });
        });
        addStrength(w, wrRace ? sDays.filter(d => dist(d, longDay) >= 3) : sDays, 'walkrun');
        if (!wrRace) addCross(w, avail, p, runDays, sDays, painNow);
        w.volume = w.sessions.filter(s => s.type === 'walkrun').reduce((a, s) => a + s.minutes, 0);
        w.runMin = w.sessions.filter(s => s.type === 'walkrun').reduce((a, s) => a + s.run, 0);
        w.longest = Math.max(...w.sessions.filter(s => s.type === 'walkrun').map(s => s.run));
        recentLong.push(WALKRUN[wr.step][2] === 1 ? WALKRUN[wr.step][0] : 30);
        w.focus = wrRace ? 'Loppvecka! Gå–spring hela loppet i din egen takt – det är helt okej att gå.' : wr.repeat ? 'Samma steg som förra veckan – senor och skelett får komma ikapp.' : PHASES.walkrun.focus;
        weeks.push(w);
        continue;
      }

      const k = i - wrCount; // index bland löpveckor
      let phaseKey, inPhase, phaseLen;
      if (k < grundLen) { phaseKey = 'grund'; inPhase = k; phaseLen = grundLen; }
      else if (k < grundLen + byggLen) { phaseKey = 'bygg'; inPhase = k - grundLen; phaseLen = byggLen; }
      else if (k < buildLen) { phaseKey = 'spec'; inPhase = k - grundLen - byggLen; phaseLen = specLen; }
      else { phaseKey = 'taper'; inPhase = k - buildLen; phaseLen = taperLen; }
      const prog = phaseLen > 1 ? inPhase / (phaseLen - 1) : 1;
      w.phase = phaseKey;

      let vol;
      if (phaseKey === 'taper') {
        vol = topReached * goal.taper[Math.max(0, goal.taper.length - taperLen + inPhase)];
        w.kind = 'taper';
      } else if (k > 0 && sinceDeload === deloadEvery - 1 && k < buildLen - 1) {
        vol = lastBuild * 0.75;
        w.kind = 'deload';
        sinceDeload = 0;
      } else if (w.hold || k === 0) {
        vol = k === 0 ? currentMin : lastBuild;
        w.kind = k === 0 ? 'build' : 'repeat';
        lastBuild = vol;
        sinceDeload++;
      } else {
        vol = Math.min(peak, lastBuild * (1 + rate));
        w.kind = 'build';
        lastBuild = vol;
        sinceDeload++;
      }
      topReached = Math.max(topReached, vol);

      // antal pass
      let nRun = { starter: 3, base: 3, mid: 4, adv: 5 }[lvl];
      if (vol > 250) nRun++;
      nRun = clamp(Math.min(nRun, runDaysCap, Math.floor(vol / 25)), 2, 6);

      // kvalitet
      const earlyCaution = (painNow !== 'none' || past.length > 0) && k < 4;
      let nQ = 0;
      if (phaseKey === 'bygg') nQ = 1;
      if (phaseKey === 'spec') nQ = nRun >= 5 && (lvl === 'mid' || lvl === 'adv') && w.kind !== 'deload' ? 2 : 1;
      if (phaseKey === 'taper') nQ = 1;
      if (earlyCaution && phaseKey !== 'taper') nQ = 0;
      if (nRun <= 2) nQ = Math.min(nQ, 1);
      if (w.kind === 'deload' && phaseKey === 'bygg') nQ = 0;
      if (band.maxQ) nQ = Math.min(nQ, band.maxQ);

      const longDay = raceDay !== null && i === total - 1 ? raceDay : avail.includes(6) ? 6 : avail.includes(5) ? 5 : avail[avail.length - 1];
      const runDays = chooseRunDays([...new Set([...avail, longDay])], nRun, longDay);
      const qDays = chooseQualityDays(runDays, longDay, nQ);

      // långpass med 10 %-regeln
      const frac = nRun <= 2 ? 0.45 : nRun === 3 ? 0.38 : 0.32;
      const maxRecent = Math.max(longSeed, ...recentLong.slice(-4));
      let long = Math.min(vol * frac, longCap, longMax, maxRecent * 1.1);
      if (w.kind === 'deload') long = Math.min(long, maxRecent * 0.8);
      long = round5(long);

      const isRaceWeek = goal.race && i === total - 1;
      const qMin = clamp(round5(vol * (phaseKey === 'spec' ? 0.22 : 0.2)), 30, weekdayMin);
      const others = runDays.filter(d => d !== longDay && !qDays.includes(d));
      let rest = vol - (isRaceWeek ? 0 : long) - qMin * qDays.length;
      let easy = others.length ? clamp(round5(rest / others.length), 20, Math.min(weekdayMin, Math.max(20, long - 5))) : 0;
      if (isRaceWeek) easy = clamp(round5(vol * 0.25), 20, 40);

      const strides = !earlyCaution && (phaseKey === 'grund' ? inPhase >= 2 : true) && phaseKey !== 'taper';
      let stridesPlaced = 0;
      for (const d of runDays) {
        if (d === longDay) {
          if (isRaceWeek) w.sessions.push({ day: d, type: 'race', title: `Lopp: ${goal.label}`, minutes: 0, intensity: INT.race, steps: raceSteps(goalKey, gp, pc) });
          else w.sessions.push({ day: d, ...longSession(long, phaseKey, goalKey, pc, prog) });
        } else if (qDays.includes(d)) {
          const slot = qDays.indexOf(d);
          const kind = pickQualityKind(phaseKey, goalKey, nQ, inPhase, p, slot);
          w.sessions.push({ day: d, ...qualitySession(kind, isRaceWeek ? 30 : qMin, prog, pc, p) });
        } else {
          const st = strides && stridesPlaced < (nRun >= 4 ? 2 : 1);
          if (st) stridesPlaced++;
          w.sessions.push({ day: d, ...easySession(easy, pc, st) });
        }
      }
      if (!isRaceWeek) recentLong.push(long);

      const sDays = chooseStrengthDays(avail, runDays, qDays, longDay, isRaceWeek ? Math.min(1, +p.strengthPerWeek || 0) : clamp(+p.strengthPerWeek || 0, 0, 2), lvl);
      addStrength(w, sDays.filter(d => !(isRaceWeek && dist(d, longDay) < 3)), phaseKey);
      if (!isRaceWeek) addCross(w, avail, p, runDays, sDays, painNow);

      w.volume = w.sessions.filter(s => ['easy', 'long', 'quality'].includes(s.type)).reduce((a, s) => a + s.minutes, 0);
      w.runMin = w.volume;
      w.longest = Math.max(0, ...w.sessions.filter(s => s.type === 'long').map(s => s.minutes));
      w.focus = w.kind === 'deload' ? 'Lättare vecka. Här blir du starkare – kroppen bygger om sig när belastningen sjunker.'
        : w.kind === 'repeat' ? 'Samma nivå som förra veckan, så att kroppen hinner ikapp.'
        : isRaceWeek ? 'Loppvecka! Kort och pigg. Sov ordentligt och ät som vanligt.'
        : PHASES[phaseKey].focus;
      weeks.push(w);
    }

    weeks.forEach(w => w.sessions.sort((a, b) => a.day - b.day || order(a.type) - order(b.type)));
    weeks.forEach(w => w.sessions.forEach((s, j) => { s.id = `${w.index}-${j}`; }));

    /* regler som förklarar planen */
    rules.push({ title: 'Långpasset växer högst 10 % åt gången', text: 'Jämfört med ditt längsta pass de senaste fyra veckorna. En stor studie (ca 588 000 löppass) fann att just plötsliga hopp i ett enskilt pass ökade risken för överbelastningsskador.' });
    if (walkRun) rules.push({ title: `${wrCount} veckor gång–löp innan du springer i ett svep`, text: 'Kondition kommer fort, men senor, ben och brosk behöver månader. Vi är långsammare än många nybörjarprogram, och varje steg upprepas regelbundet.' });
    rules.push({ title: `Volymen ökar max ${Math.round(rate * 100)} % per vecka`, text: cautious ? 'Lägre takt än standard eftersom du ' + cautionReasons(band, past, painNow, p.sleep) + '.' : 'Och planen slutar öka när den når den volym ditt mål kräver.' });
    if (band.title && !band.unknown) rules.push({ title: band.title, text: band.text });
    if (band.unknown) rules.push({ title: 'Ange gärna din ålder', text: 'Du lämnade åldern tom, så planen räknar som för en vuxen under 40. Från 40 år, och för den som är under 18, anpassas upplägget.' });
    rules.push({ title: `Var ${deloadEvery}:e vecka är lättare`, text: 'Ca 25 % mindre löpning. Det är då kroppen hinner reparera och förstärka sig.' });
    rules.push({ title: 'Ca 80 % av löpningen är lugn', text: 'Hårda pass ligger aldrig dagar i rad, och aldrig dagen före långpasset när det går att undvika.' });
    if ((painNow !== 'none' || past.length) && !walkRun) rules.push({ title: 'Inga hårda pass de första fyra veckorna', text: 'Eftersom du har eller har haft besvär bygger vi först tålighet med lugn löpning och styrka.' });
    if ((+p.strengthPerWeek || 0) > 0) rules.push({ title: `Styrka ${p.strengthPerWeek} gång${p.strengthPerWeek > 1 ? 'er' : ''} i veckan`, text: 'Starka vader, lår och säte tål mer belastning. Programmet ändras med faserna, och övningar för dina skadeområden är inlagda.' });
    else rules.push({ title: 'Lägg gärna till styrka', text: 'Du valde ingen styrketräning. Två korta pass i veckan är något av det bästa du kan göra för att undvika skador.' });
    rules.push({ title: 'Smärtregeln: max 3 av 10', text: 'Lite obehag (högst 3/10) under passet är okej om det har lagt sig till nästa morgon. Annars: backa en vecka. Logga hur passen kändes så föreslår appen när du ska ta det lugnare.' });

    const firstRun = weeks.findIndex(w => w.phase !== 'walkrun');
    const phases = [];
    weeks.forEach(w => { const last = phases[phases.length - 1]; if (last && last.key === w.phase) last.weeks++; else phases.push({ key: w.phase, name: PHASES[w.phase].name, focus: PHASES[w.phase].focus, start: w.index, weeks: 1 }); });

    const strength = {};
    for (const ph of phases) strength[ph.key] = strengthProgram(p, ph.key);

    return {
      version: 3,
      created: dateKey(today),
      start: dateKey(start),
      goal: { key: goalKey, label: goal.label, race: goal.race, raceDate: raceDate ? dateKey(raceDate) : '', targetPace: gp ? fmtPace(gp) : '' },
      level: lvl,
      ageBand: band.unknown ? '' : band.key,
      levelLabel: { starter: 'Nybörjare', base: 'Grundnivå', mid: 'Motionär', adv: 'Van löpare' }[lvl],
      paces: pc.known ? { easy: paceText(pc, 'easy'), tempo: paceText(pc, 'tempo'), p5: paceText(pc, 'p5'), p10: paceText(pc, 'p10') } : null,
      deloadEvery, rate, peak: Math.round(Math.max(...weeks.map(w => w.volume))), firstRun,
      strengthPerWeek: clamp(+p.strengthPerWeek || 0, 0, 2),
      weeks, phases, strength, warnings, rules, warmup: WARMUP, holds: [...holds],
      raceCheck: raceDate ? { weeks: total, needed, tooShort, before: !(raceDate > start) } : null
    };
  }

  function cautionReasons(band, past, painNow, sleep) {
    const r = [];
    if (band.rate && !band.unknown) r.push(band.key === 'youth' ? 'är under 18' : band.key === 'sixty' ? 'är 60 eller äldre' : `är ${band.label} år`);
    if (past.length >= 2) r.push('har haft flera skador senaste året');
    if (painNow !== 'none') r.push('har ont just nu');
    if (sleep === 'poor') r.push('sover dåligt');
    return r.join(' och ');
  }

  function order(t) { return { race: 0, long: 0, quality: 1, walkrun: 1, easy: 2, cross: 3, strength: 4 }[t] || 5; }

  // lopp för den som fortfarande är i gång–löp-fasen
  function raceStepsWalk(wr, goalKey) {
    const [run, walk] = wr;
    const st = ['Lätt frukost 2–3 timmar innan, något du ätit förut', '5 min rask promenad som uppvärmning', 'Ställ dig längst bak i startfältet och börja lugnt'];
    st.push(walk ? `Kör gång–löp hela vägen: ${fmtMin(run)} löpning, ${fmtMin(walk)} gång. Det är helt okej att gå i ett lopp.` : 'Spring i lugn pratfart. Gå en stund om du behöver – det är helt okej.');
    if (goalKey === 'half' || goalKey === 'marathon') st.push('Drick vid varje station. Bryt hellre än att kämpa igenom smärta.');
    st.push('Efteråt: gå 10 min, ät och drick. Två lugna dagar innan du tränar igen.');
    return st;
  }

  function raceSteps(goalKey, gp, pc) {
    const st = ['Lätt frukost 2–3 timmar innan, något du ätit förut', '10 min lugn jogg och några stegringar'];
    if (gp) st.push(`Målfart: ca ${fmtPace(gp)} /km. Första kilometern gärna 5–10 s långsammare.`);
    else st.push('Börja lugnt, öka efter halva om det känns bra');
    if (goalKey === 'half' || goalKey === 'marathon') st.push('Drick vid varje station. Ta energi var 30–40 min.');
    st.push('Efteråt: gå 10 min, ät och drick. Två lugna dagar innan du springer igen.');
    return st;
  }

  function addStrength(w, days, phaseKey) {
    days.forEach((d, i) => w.sessions.push({
      day: d, type: 'strength', title: `Styrka ${i % 2 ? 'B' : 'A'}`, program: i % 2 ? 'B' : 'A', phase: phaseKey,
      minutes: phaseKey === 'taper' ? 15 : 30, intensity: 'Kontrollerat. Lämna 1–3 repetitioner i reserv.',
      steps: ['5 min uppvärmning: hopprep, rask promenad eller cykel', `Program ${i % 2 ? 'B' : 'A'} – se övningslistan`, '5 min rörlighet: vader, höftböjare, säte']
    }));
  }

  function addCross(w, avail, p, runDays, sDays, painNow) {
    if (!p.crossTrain && painNow !== 'ongoing') return;
    const free = avail.filter(d => !runDays.includes(d) && !sDays.includes(d));
    if (!free.length) return;
    w.sessions.push({ day: free[0], type: 'cross', title: 'Alternativ träning 30 min', minutes: 30, optional: true, intensity: 'Lugnt till måttligt. Bygger kondition utan stötar.', steps: ['Cykel, crosstrainer, simning, vattenlöpning eller rask promenad', 'Valfritt – hoppa över om du känner dig sliten'] });
  }

  /* ---------- tidssegment för passtimern ----------
     Varje segment: { label, kind, sec, note }. sec = 0 betyder att användaren trycker vidare själv.
     kind: warm | run | walk | hard | rest | cool | easy | work | hold */
  function segments(s, plan) {
    const out = [];
    const add = (label, kind, sec, note) => out.push({ label, kind, sec: Math.round(sec), note: note || '' });
    if (s.type === 'walkrun' && s.wr) {
      const [run, walk, reps] = s.wr;
      add('Rask promenad', 'warm', 300, 'Uppvärmning');
      for (let i = 0; i < reps; i++) {
        add('Spring', 'run', run * 60, reps > 1 ? `Omgång ${i + 1} av ${reps}` : 'Lugn pratfart hela vägen');
        if (walk && i < reps - 1) add('Gå', 'walk', walk * 60, 'Andas ut, nästa löpning kommer');
      }
      add('Promenad', 'cool', 300, 'Nedvarvning. Stretcha vader och höftböjare efteråt.');
    } else if (s.type === 'quality' && s.q) {
      const q = s.q;
      add('Uppvärmning', 'warm', q.wu * 60 - 90, 'Lugn jogg, sedan rörlighet');
      add('Stegringar', 'warm', 90, '3–4 korta stegringar, gå tillbaka');
      for (let i = 0; i < q.reps; i++) {
        add(q.workLabel, 'hard', q.work, `${i + 1} av ${q.reps}`);
        if (i < q.reps - 1) add(q.restLabel, 'rest', q.rest, `Nästa: ${i + 2} av ${q.reps}`);
      }
      add('Nedjogg', 'cool', q.cd * 60, 'Lugnt, låt pulsen gå ner');
    } else if (s.type === 'long' && s.parts) {
      s.parts.forEach(([m, kind, label]) => add(label, kind === 'hard' ? 'hard' : 'easy', m * 60, kind === 'hard' ? 'Kontrollerat, jämn fart' : 'Pratfart'));
    } else if (s.type === 'easy') {
      add('Lugn löpning', 'easy', s.minutes * 60, 'Du ska kunna prata i hela meningar');
      if (s.strides) for (let i = 0; i < 5; i++) {
        add('Stegring', 'hard', 20, `${i + 1} av 5 – mjukt upp till snabb, avslappnad fart`);
        add('Gå tillbaka', 'walk', 60, 'Helt lugnt');
      }
    } else if (s.type === 'cross') {
      add('Alternativ träning', 'easy', s.minutes * 60, 'Cykel, simning, crosstrainer eller rask promenad');
    } else if (s.type === 'strength') {
      const pr = plan && plan.strength && plan.strength[s.phase];
      add('Uppvärmning', 'warm', 300, 'Hopprep, rask promenad eller cykel');
      const list = pr ? pr[s.program] || pr.A : [];
      list.forEach((e, ei) => {
        const m = e.dose.match(/^(\d+)(?:–(\d+))?/);
        const sets = m ? +(m[2] || m[1]) : 2;
        const t = e.dose.match(/(\d+)(?:–(\d+))?\s*s\b/);
        const hold = t ? +(t[2] || t[1]) : 0;
        const sides = /\/(sida|ben)/.test(e.dose) && hold;
        const reps = e.dose.replace(/^[^×]*×\s*/, '');
        for (let k = 0; k < sets; k++) {
          const note = `Set ${k + 1} av ${sets}${ei < list.length - 1 || k < sets - 1 ? '' : ' – sista!'}`;
          if (hold && sides) { add(`${e.name} – höger`, 'hold', hold, note); add(`${e.name} – vänster`, 'hold', hold, note); }
          else if (hold) add(e.name, 'hold', hold, note);
          else add(e.name, 'work', 0, `${note} · ${reps}`);
          if (k < sets - 1) add('Vila', 'rest', e.plyo ? 90 : 60, `Nästa: ${e.name}`);
        }
        if (ei < list.length - 1) add('Vila', 'rest', 60, `Nästa övning: ${list[ei + 1].name}`);
      });
      add('Rörlighet', 'cool', 300, 'Vader, höftböjare och säte');
      const byName = name => list.find(e => name === e.name || name.startsWith(e.name + ' – '));
      out.forEach(x => {
        if (x.kind === 'work' || x.kind === 'hold') {
          const ex = byName(x.label);
          if (ex) { x.ex = ex.id; if (x.kind === 'work') x.how = ex.how; }
        } else if (x.kind === 'rest') {
          const m = x.note.match(/^Nästa(?: övning)?: (.+)$/);
          const ex = m && byName(m[1]);
          if (ex) x.ex = ex.id;
        }
      });
    }
    return out.filter(x => x.sec > 0 || x.kind === 'work');
  }

  /* ---------- anpassning utifrån loggen ---------- */
  function assess(plan, log, weekIndex) {
    const w = plan.weeks[weekIndex];
    if (!w) return null;
    const entries = w.sessions.map(s => ({ s, l: log[s.id] })).filter(x => x.l);
    const prev = plan.weeks[weekIndex - 1];
    const prevEntries = prev ? prev.sessions.map(s => ({ s, l: log[s.id] })).filter(x => x.l) : [];
    const all = [...prevEntries, ...entries];
    const maxPain = Math.max(0, ...all.map(x => +x.l.pain || 0));
    const hardRpe = entries.filter(x => x.l.done && x.s.type === 'easy' && (+x.l.rpe || 0) >= 7).length;
    const key = w.sessions.filter(s => !s.optional && s.type !== 'strength');
    const missed = prev ? prev.sessions.filter(s => !s.optional && s.type !== 'strength' && log[s.id] && !log[s.id].done).length : 0;

    if (maxPain >= 6) return { level: 'stop', title: 'Pausa löpningen några dagar', text: 'Du har loggat smärta 6/10 eller mer. Vila från löpning 2–3 dagar, gör gärna alternativ träning som inte gör ont. Sök fysioterapeut om det inte släpper inom en vecka. Lägg in en extra vecka på samma nivå när du börjar igen.', action: 'hold' };
    if (maxPain >= 4) return { level: 'warn', title: 'Håll igen en vecka', text: 'Du har loggat smärta över 3/10. Upprepa veckan i stället för att öka, och byt gärna ett pass mot alternativ träning.', action: 'hold' };
    if (missed >= 2) return { level: 'info', title: 'Ta inte igen missade pass', text: `Du missade ${missed} pass förra veckan. Att trycka in dem nu ger ett farligt hopp i belastning. Upprepa hellre veckan.`, action: 'hold' };
    if (hardRpe >= 2) return { level: 'info', title: 'De lugna passen känns tunga', text: 'Flera lugna pass har känts ansträngande (RPE 7+). Sakta ner, sov mer – eller ta en extra lättare vecka.', action: 'hold' };
    if (entries.length && entries.length >= key.length && maxPain <= 2) return { level: 'ok', title: 'Snyggt jobbat', text: 'Allt loggat utan besvär. Fortsätt enligt planen.' };
    return null;
  }

  const api = { ageBand, segments, DAYS, DAYS_SHORT, AREAS, MEDICAL, GOALS, PHASES, EX, buildPlan, assess, level, parseTime, fmtPace, dateKey, parseDate, mondayOf, addDays, strengthProgram };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Stegvis = api;
})(typeof window !== 'undefined' ? window : this);
