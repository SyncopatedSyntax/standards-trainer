// Smoke test for data/tunes.js — the shipped curriculum.
//
// The rest of the toolbox verifies music theory it generates. There is no
// generated theory here: this file is hand-written facts, and the failure mode
// is a wrong fact rather than a wrong formula. So these assertions pin the
// things that a typo would break silently — a form that does not match its bar
// count, a key that is not a key, a tune with no tier — plus one guard that
// matters more than the rest: nothing copyrighted may creep into this file.
//
//   node scripts/verify.mjs

import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { CORE_TUNES, TIERS, SKILLS, LETTER_FORMS } from '../data/tunes.js';
import { gradeCard, ungradeCard, gradedToday, updateSRS, todayStr, addDays, editAnswer, deleteAnswer, historyOf, tuneHistory, recentAnswers, hasUnloggedPast, earlierAnswers, clearEarlier, isSkillSolid, cardId, learnedOn, tuneStage, capDue, withRules, viewCard, previewAnswer, normRules, sameRules, rulesExample, DEFAULT_RULES, learnedTimeline, learnedThisMonth, withTuneSkills, tuneSkills, dueCards, tuneStatus, tuneIsReady, stats, forecast, lastPlayed, agoLabel, gradeOf, GRADES, lastGrade , shakyChoices, maxShakyDays } from '../lib/srs.js';
import { chartText, migrateCharts } from '../lib/migrate.js';

let failures = 0;
const check = (name, fn) => {
  try { fn(); console.log(`  ✓ ${name}`); }
  catch (e) { failures++; console.log(`  ✗ ${name}\n      ${e.message}`); }
};
const fail = m => { throw new Error(m); };

console.log('\ndata/tunes.js');

check('every tune has a unique, url-safe id', () => {
  const seen = new Set();
  for (const t of CORE_TUNES) {
    if (!t.id) fail(`"${t.title}" has no id`);
    if (!/^[a-z0-9-]+$/.test(t.id)) fail(`id "${t.id}" is not lowercase-kebab`);
    if (seen.has(t.id)) fail(`duplicate id "${t.id}"`);
    seen.add(t.id);
  }
});

check('every tune is attributed and described', () => {
  for (const t of CORE_TUNES) {
    if (!t.title?.trim()) fail(`${t.id}: no title`);
    if (!t.composer?.trim()) fail(`${t.id}: no composer`);
    if (!t.why?.trim()) fail(`${t.id}: no "why" — the teaching reason is the point of the list`);
    if (!t.feel?.trim()) fail(`${t.id}: no feel`);
  }
});

check('every tune carries researched facts and guitar notes', () => {
  for (const t of CORE_TUNES) {
    for (const [field, min] of [['facts', 2], ['guitar', 2]]) {
      const v = t[field];
      if (!Array.isArray(v)) fail(`${t.id}: ${field} must be an array`);
      if (v.length < min) fail(`${t.id}: only ${v.length} ${field} — the point is that each tune earns its place`);
      for (const line of v) {
        if (typeof line !== 'string' || !line.trim()) fail(`${t.id}: an empty ${field} entry`);
        // A one-clause note is almost always a placeholder someone meant to
        // come back to. Better to fail here than to ship "Nice tune."
        if (line.trim().length < 40) fail(`${t.id}: ${field} entry too thin to be worth reading — "${line}"`);
      }
    }
  }
});

check('guitar notes are actually about the guitar', () => {
  // Cheap but effective: a note that mentions nothing physical about the
  // instrument is general advice that has drifted into the wrong field.
  const GUITARISH = /string|fret|neck|position|pick|voicing|shape|grip|chord melody|octave|damp|thumb|comp|open|barre|triad|arpeggi|fingering|register|strum|mute|slide|vibrato/i;
  for (const t of CORE_TUNES) {
    if (!t.guitar.some(g => GUITARISH.test(g))) {
      fail(`${t.id}: no guitar note mentions anything specific to the instrument`);
    }
  }
});

check('every key is a real key (or explicitly modal)', () => {
  for (const t of CORE_TUNES) {
    if (t.key === 'modal') continue;
    if (!/^[A-G](b|#)?m?$/.test(t.key)) fail(`${t.id}: "${t.key}" is not a key name`);
  }
});

check('bar counts agree with the stated form', () => {
  for (const t of CORE_TUNES) {
    if (!Number.isInteger(t.bars) || t.bars <= 0) fail(`${t.id}: bars must be a positive integer`);
    if (t.form === 'blues') {
      if (t.bars !== 12) fail(`${t.id}: a blues is 12 bars, not ${t.bars}`);
    } else if (t.form === 'through') {
      // Through-composed: no repeating sections, so nothing to divide.
    } else if (LETTER_FORMS.test(t.form)) {
      const sections = t.form.length;
      if (t.sections !== undefined) {
        // Uneven sections, stated outright (Ipanema's 16-bar bridge, Alone
        // Together's 14-bar A sections): one length per letter, summing to bars.
        if (!Array.isArray(t.sections) || t.sections.length !== sections) fail(`${t.id}: sections must list ${sections} lengths for ${t.form}`);
        if (!t.sections.every(n => Number.isInteger(n) && n > 0)) fail(`${t.id}: section lengths must be positive integers`);
        const sum = t.sections.reduce((a, b) => a + b, 0);
        if (sum !== t.bars) fail(`${t.id}: sections add up to ${sum}, not ${t.bars}`);
        if (t.sections.every(n => n === t.sections[0])) fail(`${t.id}: equal sections need no 'sections' field`);
      } else if (t.bars % sections !== 0) {
        fail(`${t.id}: form ${t.form} is ${sections} sections but ${t.bars} bars does not divide evenly`);
      }
    } else {
      fail(`${t.id}: unknown form "${t.form}"`);
    }
  }
});

check('tempo ranges are sane', () => {
  for (const t of CORE_TUNES) {
    if (!(t.tempoLo < t.tempoHi)) fail(`${t.id}: tempoLo ${t.tempoLo} is not below tempoHi ${t.tempoHi}`);
    if (t.tempoLo < 40 || t.tempoHi > 400) fail(`${t.id}: tempo range ${t.tempoLo}–${t.tempoHi} is implausible`);
  }
});

check('tiers exist, and the list is in teaching order', () => {
  const known = new Set(TIERS.map(t => t.n));
  let last = 0;
  for (const t of CORE_TUNES) {
    if (!known.has(t.tier)) fail(`${t.id}: tier ${t.tier} is not in TIERS`);
    if (t.tier < last) fail(`${t.id}: tier ${t.tier} comes after tier ${last} — the array order IS the curriculum`);
    last = t.tier;
  }
  for (const tier of TIERS) {
    if (!CORE_TUNES.some(t => t.tier === tier.n)) fail(`tier ${tier.n} (${tier.label}) has no tunes`);
  }
});

check('the four skills are well-formed', () => {
  if (SKILLS.length !== 4) fail(`expected 4 skills, got ${SKILLS.length}`);
  const ids = new Set();
  for (const s of SKILLS) {
    if (!/^[a-z]+$/.test(s.id)) fail(`skill id "${s.id}" is not a plain lowercase word`);
    if (ids.has(s.id)) fail(`duplicate skill id "${s.id}"`);
    ids.add(s.id);
    if (!s.label || !s.blurb) fail(`skill ${s.id} is missing a label or blurb`);
  }
});

console.log('\nlib/srs.js — grading');

check('tapping Got it again the same day counts once', () => {
  const today = todayStr();
  const once = gradeCard(undefined, true, today);
  let many = once;
  for (let i = 0; i < 5; i++) many = gradeCard(many, true, today);
  for (const k of ['interval', 'nextDue', 'solid', 'seen']) if (many[k] !== once[k]) fail(`${k}: ${many[k]} after six taps, ${once[k]} after one`);
  // From a card already at a six-day gap, as in the bug report.
  const mature = { interval: 6, nextDue: today, seen: 2 };
  const a = gradeCard(mature, true, today), b = gradeCard(gradeCard(gradeCard(mature, true, today), true, today), true, today);
  if (a.nextDue !== b.nextDue || a.interval !== b.interval) fail(`mature card: one tap → ${a.interval}d, three taps → ${b.interval}d`);
});

check('changing your mind the same day replaces the answer', () => {
  const today = todayStr();
  const mature = { interval: 6, nextDue: today, seen: 2 };
  const flip = gradeCard(gradeCard(mature, true, today), false, today);
  const shaky = gradeCard(mature, false, today);
  for (const k of ['interval', 'nextDue', 'solid', 'seen']) if (flip[k] !== shaky[k]) fail(`Got it then Shaky: ${k} ${flip[k]}, Shaky alone: ${shaky[k]}`);
  if (flip.lastOk !== false) fail('lastOk should record the latest answer');
});

check('the next day builds on today', () => {
  const today = todayStr(), tomorrow = addDays(today, 1);
  const d1 = gradeCard(undefined, true, today), d2 = gradeCard(d1, true, tomorrow);
  if (d1.interval !== 3 || d2.interval !== 8 || d2.seen !== 2) fail(`two days of Got it: gaps ${d1.interval}, ${d2.interval}, seen ${d2.seen}`);
  if (d2.hist?.length !== 2 || d2.hist[0].d !== today || d2.hist[1].d !== tomorrow) fail('both days should be on record, oldest first');
});

// The rules, against numbers worked out by hand from the table in lib/srs.js —
// not from the engine, which would only prove it agrees with itself.
//   Got it ×2.5, Almost ×1.5, at least +1 day; Shaky → 1 (never past Almost);
//   solid at a 14-day gap; nothing past 60.
console.log('\nlib/srs.js — the rules: Got it, Almost, Shaky');
const D0 = '2026-05-01';
// Answer each one on the day the previous answer asked for; returns the gaps.
const walk = (answers, rules = DEFAULT_RULES) => {
  let c, day = D0; const gaps = [], days = [];
  for (const a of answers) { days.push(day); c = gradeCard(c, a, day, rules); gaps.push(c.interval); day = c.nextDue; }
  return { c, gaps, days, next: day };
};
const same = (got, want, what) => { if (got.join() !== want.join()) fail(`${what}: ${got.join(', ')} — expected ${want.join(', ')}`); };
const dayNo = d => Math.round((Date.parse(d) - Date.parse(D0)) / 86400000);

check('the defaults are the five numbers Zak agreed', () => {
  const want = { got: 2.5, almost: 1.5, shaky: 1, solid: 14, maxGap: 60 };
  for (const k of Object.keys(want)) if (DEFAULT_RULES[k] !== want[k]) fail(`${k}: ${DEFAULT_RULES[k]}, expected ${want[k]}`);
  if (!sameRules(normRules(DEFAULT_RULES), DEFAULT_RULES)) fail('the defaults must already be consistent');
});

check('Got it: 3, 8, 20, 50, then the 60-day longest gap — solid at the third', () => {
  // 1×2.5=2.5→3, 3×2.5=7.5→8, 8×2.5=20, 20×2.5=50, 50×2.5=125→60.
  same(walk(['got', 'got', 'got', 'got', 'got', 'got']).gaps, [3, 8, 20, 50, 60, 60], 'gaps');
  if (isSkillSolid(walk(['got', 'got']).c) || !isSkillSolid(walk(['got', 'got', 'got']).c)) fail('two Got its (8 days) are not solid; three (20 days) are');
  // Solid means the gap has REACHED the mark: exactly 20 counts, 21 does not.
  if (!isSkillSolid(walk(['got', 'got', 'got'], { solid: 20 }).c) || isSkillSolid(walk(['got', 'got', 'got'], { solid: 21 }).c)) fail('solid at exactly the mark');
});

check('Almost: 2, 3, 5, 8, 12, 18 — forward every time, and solid at the sixth', () => {
  // 1×1.5=1.5→2, 2×1.5=3, 3×1.5=4.5→5, 5×1.5=7.5→8, 8×1.5=12, 12×1.5=18.
  const r = walk(['almost', 'almost', 'almost', 'almost', 'almost', 'almost']);
  same(r.gaps, [2, 3, 5, 8, 12, 18], 'gaps');
  if (isSkillSolid(walk(['almost', 'almost', 'almost', 'almost', 'almost']).c) || !isSkillSolid(r.c)) fail('five Almosts (12 days) are not solid; six (18) are');
  if (dayNo(r.days[5]) !== 30) fail(`the sixth Almost falls on day ${dayNo(r.days[5])}, expected 30`);
  same(walk(['got', 'almost', 'got']).gaps, [3, 5, 13], 'got, almost, got (3, 3×1.5=4.5→5, 5×2.5=12.5→13)');
});

check('Shaky: back to a day from anywhere, then it climbs again', () => {
  same(walk(['got', 'got', 'got', 'shaky', 'got', 'got', 'got']).gaps, [3, 8, 20, 1, 3, 8, 20], 'got ×3, shaky, got ×3');
  if (isSkillSolid(walk(['got', 'got', 'got', 'shaky']).c)) fail('a Shaky ends solid');
  same(walk(['shaky', 'shaky', 'shaky', 'got']).gaps, [1, 1, 1, 3], 'shaky ×3 then got');
});

check('Shaky asks how many days: the pick becomes the gap, and never makes a skill solid', () => {
  // The choices: a spread under Solid, with the suggestion and the top one.
  same(shakyChoices(), [1, 2, 3, 5, 7, 10, 13], 'the choices with the defaults');
  if (maxShakyDays() !== 13) fail('the top choice is one under Solid (14)');
  const grid = [DEFAULT_RULES, { shaky: 4, solid: 10 }, { solid: 2 }, { shaky: 6, solid: 45, maxGap: 90 }, { solid: 200, maxGap: 0 }, { got: 2, almost: 1.2, shaky: 2, solid: 10, maxGap: 30 }];
  for (const R of grid) {
    const N = normRules(R), ch = shakyChoices(R);
    if (!ch.includes(N.shaky)) fail(`${JSON.stringify(R)}: the suggestion ${N.shaky} is not offered`);
    if (ch[ch.length - 1] !== N.solid - 1 || ch.some(n => n < 1 || n >= N.solid)) fail(`${JSON.stringify(R)}: choices ${ch} must run up to ${N.solid - 1}, one under Solid`);
    if (ch.join() !== [...new Set(ch)].sort((a, b) => a - b).join()) fail(`${JSON.stringify(R)}: choices out of order or repeated`);
    for (let gap = 1; gap <= 400; gap += gap < 30 ? 1 : 17) for (let pick = 1; pick <= N.solid + 5; pick += pick < 20 ? 1 : 9) {
      const u = updateSRS({ interval: gap }, 'shaky', D0, R, pick);
      const want = Math.min(N.solid - 1, pick);
      if (u.interval !== want || u.nextDue !== addDays(D0, want)) fail(`${JSON.stringify(R)} gap ${gap}, pick ${pick}: ${u.interval} days, expected ${want}`);
      if (u.solid) fail(`${JSON.stringify(R)} gap ${gap}, pick ${pick}: a Shaky made the skill solid`);
    }
    // No pick: exactly the suggestion rule, as before.
    for (let gap = 1; gap <= 60; gap++) {
      const a = updateSRS({ interval: gap }, 'shaky', D0, R), b = updateSRS({ interval: gap }, 'shaky', D0, R, undefined);
      if (a.interval !== b.interval) fail('no pick must be the suggestion');
      for (const bad of [0, -3, NaN, Infinity, '5', null]) if (updateSRS({ interval: gap }, 'shaky', D0, R, bad).interval !== a.interval) fail(`a nonsense pick (${bad}) must fall back to the suggestion`);
    }
  }
  // Saved on the answer, and the next answer grows from it.
  let c = gradeCard(undefined, 'shaky', D0, DEFAULT_RULES, 111, 5);
  if (c.interval !== 5 || c.nextDue !== addDays(D0, 5) || c.hist[0].days !== 5) fail(`Shaky, 5 days: ${c.interval}d, entry ${JSON.stringify(c.hist[0])}`);
  same(walk(['got', 'got']).gaps, [3, 8], 'reference');
  const g5 = gradeCard(c, 'got', addDays(D0, 5));
  if (g5.interval !== 13) fail(`Got it after a 5-day Shaky: ${g5.interval} days, expected 13 (5 × 2.5)`);
  if (gradeCard(c, 'almost', addDays(D0, 5)).interval !== 8) fail('Almost after a 5-day Shaky should be 8 (5 × 1.5)');
  if (gradeCard(undefined, 'got', D0, DEFAULT_RULES, 1, 7).hist[0].days !== undefined) fail('only a Shaky keeps a pick');
  if (gradeCard(undefined, 'shaky', D0, DEFAULT_RULES, 1, 2.6).hist[0].days !== 3) fail('a pick is a whole number of days');
  // Re-answering the same day replaces the pick; the preview agrees with the tap.
  const again = gradeCard(c, 'shaky', D0, DEFAULT_RULES, 222, 2);
  if (again.hist.length !== 1 || again.interval !== 2) fail('picking again the same day replaces the answer');
  for (let pick = 1; pick <= 16; pick++) {
    const p = previewAnswer(c, 'shaky', addDays(D0, 3), DEFAULT_RULES, pick), t = gradeCard(c, 'shaky', addDays(D0, 3), DEFAULT_RULES, 9, pick);
    if (p.interval !== t.interval || p.nextDue !== t.nextDue) fail(`preview of a ${pick}-day pick disagrees with the tap`);
  }
  // Editing: a move keeps the pick, null goes back to the suggestion, a new one replaces it.
  const today = addDays(D0, 2);
  const moved = editAnswer(c, D0, { d: addDays(D0, -1) }, today);
  if (moved.hist[0].days !== 5 || moved.interval !== 5) fail('moving a Shaky keeps its pick');
  const back = editAnswer(c, D0, { days: null }, today);
  if (back.hist[0].days !== undefined || back.interval !== 1) fail('days: null goes back to the suggestion');
  if (editAnswer(c, D0, { days: 9 }, today).interval !== 9) fail('a new pick replaces the old');
  if (editAnswer(c, D0, { g: 'got' }, today).hist[0].days !== undefined) fail('turning a Shaky into Got it drops the pick');
  if (editAnswer(gradeCard(undefined, 'got', D0), D0, { g: 'shaky' }, today).interval !== 1) fail('Got it turned into Shaky, no pick: the suggestion');
  if (editAnswer(gradeCard(undefined, 'got', D0), D0, { g: 'shaky', days: 4 }, today).interval !== 4) fail('Got it turned into Shaky with a pick');
  // A pick is stored as given and clamped by whatever rules apply now.
  const long = gradeCard(undefined, 'shaky', D0, { solid: 30 }, 1, 20);
  if (long.interval !== 20 || long.hist[0].days !== 20) fail('20 days under Solid 30');
  const view = withRules({ x: long }, DEFAULT_RULES).x;
  if (view.interval !== 13 || view.solid) fail(`the same pick under Solid 14: ${view.interval} days, solid ${view.solid}`);
  if (withRules({ x: long }, { solid: 30 }).x.interval !== 20) fail('and back to 20 under Solid 30');
});

check('the reported bug: Almost is never further out than Got it, from any gap, under any rules', () => {
  // What Zak saw: a skill with Almosts behind it came back TOMORROW on Got it.
  const after = s => { const c = walk(s).c; return ['got', 'almost', 'shaky'].map(g => previewAnswer(c, g, addDays(D0, 400)).interval); };
  same(after([]), [3, 2, 1], 'a new skill');
  same(after(['almost', 'almost']), [8, 5, 1], 'after Almost, Almost');
  same(after(['shaky']), [3, 2, 1], 'after Shaky');
  // Every gap, and a grid of rules including silly ones.
  for (let got = 1.1; got <= 5.001; got += 0.3) for (let almost = 1; almost <= got + 0.001; almost += 0.3)
    for (const maxGap of [0, 7, 30, 60, 365]) for (const shaky of [1, 3, 30]) {
      const R = normRules({ got, almost, maxGap, shaky });
      for (let gap = 1; gap <= 400; gap += gap < 30 ? 1 : 7) {
        const [G, A, S] = ['got', 'almost', 'shaky'].map(g => updateSRS({ interval: gap }, g, D0, R).interval);
        if (!(S <= A && A <= G)) fail(`gap ${gap}, ${JSON.stringify(R)}: Shaky ${S}, Almost ${A}, Got it ${G}`);
        if (R.maxGap && G > R.maxGap) fail(`gap ${gap}: Got it ${G} is past the longest gap ${R.maxGap}`);
        if (A < Math.min(gap + 1, R.maxGap || Infinity)) fail(`gap ${gap}: Almost ${A} did not move it forward`);
      }
    }
});

check('the learning example in the Guide: solid on day 27, next back on day 117', () => {
  const r = walk(['shaky', 'shaky', 'almost', 'almost', 'got', 'almost', 'got', 'got']);
  same(r.gaps, [1, 1, 2, 3, 8, 12, 30, 60], 'gaps');
  same(r.days.map(dayNo), [0, 1, 2, 4, 7, 15, 27, 57], 'practice days');
  if (!isSkillSolid(r.c) || dayNo(r.next) !== 117) fail(`solid ${isSkillSolid(r.c)}, next day ${dayNo(r.next)}`);
});

check('rulesExample, which Settings and the Guide print, says the same', () => {
  const g = rulesExample('got'), a = rulesExample('almost'), s = rulesExample('shaky');
  same(g.gaps, [3, 8, 20, 50, 60, 60], 'got'); if (g.solidAt !== 3 || g.solidDay !== 11) fail(`got solid at ${g.solidAt}, day ${g.solidDay}`);
  same(a.gaps, [2, 3, 5, 8, 12, 18], 'almost'); if (a.solidAt !== 6 || a.solidDay !== 30) fail(`almost solid at ${a.solidAt}, day ${a.solidDay}`);
  if (s.solidAt !== null) fail('Shaky every time is never solid');
  const R = { got: 2, almost: 1.2, shaky: 1, solid: 10, maxGap: 30 };
  // 1×2=2, 4, 8, 16, 30 (cap); solid at the fourth (16 ≥ 10), after 2+4+8 = 14 days.
  const e = rulesExample('got', R, 5); same(e.gaps, [2, 4, 8, 16, 30], 'custom got'); if (e.solidAt !== 4 || e.solidDay !== 14) fail(`custom: at ${e.solidAt}, day ${e.solidDay}`);
});

check('whatever is typed, the rules come out consistent', () => {
  const n = normRules;
  const eq = (r, want, what) => { for (const k of Object.keys(want)) if (r[k] !== want[k]) fail(`${what}: ${k} ${r[k]}, expected ${want[k]}`); };
  eq(n({ got: 2, almost: 4 }), { got: 2, almost: 2 }, 'Almost above Got it');
  eq(n({ shaky: 100, maxGap: 30 }), { shaky: 29, solid: 30, maxGap: 30 }, 'Shaky past the longest gap');
  eq(n({ solid: 500, maxGap: 45 }), { solid: 45 }, 'solid past the longest gap');
  eq(n({ solid: 1 }), { solid: 2 }, 'solid at or below Shaky');
  eq(n({ got: 'x', almost: NaN, shaky: null }), DEFAULT_RULES, 'garbage');
  eq(n(null), DEFAULT_RULES, 'nothing');
  eq(n({ maxGap: 0 }), { maxGap: 0, solid: 14 }, 'no limit');
  eq(n({ maxGap: 3 }), { maxGap: 7 }, 'a longest gap under a week');
  eq(n({ got: 2.345 }), { got: 2.35 }, 'two decimals');
  eq(n({ got: 99, almost: 0 }), { got: 5, almost: 1 }, 'out of range');
});

check('answers are stored with their grade and time, and old ones read as Got it / Shaky', () => {
  const c = gradeCard(undefined, 'almost', D0, DEFAULT_RULES, 1234);
  const e = c.hist[0];
  if (e.g !== 'almost' || e.ok !== false || e.t !== 1234) fail(`stored entry ${JSON.stringify(e)}`);
  if (lastGrade(c) !== 'almost' || c.lastG !== 'almost' || c.lastOk !== false) fail('lastGrade / lastG / lastOk');
  if (gradeOf({ d: D0, ok: true }) !== 'got' || gradeOf({ d: D0, ok: false }) !== 'shaky') fail('old entries');
  if (lastGrade({ last: D0, lastOk: true }) !== 'got' || lastGrade(null) !== null) fail('lastGrade of an older card');
  if (gradeCard(undefined, true, D0).hist[0].g !== 'got' || gradeCard(undefined, false, D0).hist[0].g !== 'shaky') fail('true / false still mean Got it / Shaky');
  // Changing today's answer replaces it — still one per day, with the new time.
  const twice = gradeCard(gradeCard(undefined, 'got', D0, DEFAULT_RULES, 1), 'almost', D0, DEFAULT_RULES, 2);
  if (twice.hist.length !== 1 || twice.hist[0].g !== 'almost' || twice.hist[0].t !== 2) fail('a second answer the same day should replace the first');
  // An edit can set any of the three, and keeps the time it was given.
  const ed = editAnswer(gradeCard(undefined, 'got', D0, DEFAULT_RULES, 77), D0, { g: 'almost' }, addDays(D0, 3));
  if (gradeOf(ed.hist[0]) !== 'almost' || ed.interval !== 2 || ed.hist[0].t !== 77) fail(`edit to Almost: ${JSON.stringify(ed.hist[0])}, gap ${ed.interval}`);
});

check('undo takes back only today, and a first answer undoes to never-reviewed', () => {
  const today = todayStr(), yesterday = addDays(today, -1);
  if (ungradeCard(gradeCard(undefined, true, today), today) !== null) fail('undoing a first-ever answer should leave no card');
  const old = { ef: 2.4, interval: 6, reps: 2, nextDue: today, seen: 3, last: yesterday };
  const back = ungradeCard(gradeCard(old, false, today), today);
  for (const k of Object.keys(old)) if (back[k] !== old[k]) fail(`undo changed ${k}`);
  if (ungradeCard(old, today) !== old) fail('a card not graded today must be left alone');
  if (!gradedToday(gradeCard(old, true, today), today) || gradedToday(old, today)) fail('gradedToday');
});

console.log('\nlib/srs.js — answer history');

// The independent re-derivation: fold the engine over a log, in date order,
// each answer dated its own day. The app's card must always equal this for
// whatever log it shows — that is the whole promise of the History list.
const fold = (log, base = null, rules = DEFAULT_RULES) => [...log].sort((a, b) => a.d.localeCompare(b.d))
  .reduce((st, e) => ({ ...st, ...updateSRS(st, gradeOf(e), e.d, rules, e.days) }), base);
const SCHED = ['interval', 'nextDue', 'solid'];
const sameSched = (got, want, what) => { for (const k of SCHED) if (got?.[k] !== want?.[k]) fail(`${what}: ${k} ${got?.[k]}, expected ${want?.[k]}`); };
// Deterministic pseudo-random sequences, so a failure reproduces.
let seed = 7;
// The high bits: this generator's low bits repeat in a short cycle, and taking
// `seed % n` meant a pick from four never landed on the fourth — the random
// runs below held no Shaky at all until December 2026.
const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >>> 16) % n; };
const T0 = '2026-03-01';
// A run of answers on random days, some days answered twice (a change of mind):
// half Got it, a quarter each Almost and Shaky — and half the Shakys with a
// picked number of days (some past the top choice, which the engine clamps).
function run() {
  let card, day = T0, len = 2 + rnd(12);
  const log = new Map();
  for (let i = 0; i < len; i++) {
    if (rnd(3)) day = addDays(day, 1 + rnd(9));
    const g = ['got', 'got', 'almost', 'shaky'][rnd(4)];
    const pick = g === 'shaky' && rnd(2) ? 1 + rnd(18) : undefined;
    card = gradeCard(card, g, day, undefined, undefined, pick); log.set(day, pick ? { g, days: pick } : { g });
  }
  return { card, log: [...log].map(([d, e]) => ({ d, ...e })), day };
}
// A different answer from the one given.
const other = g => GRADES.filter(x => x !== g)[rnd(2)];

check('the preview on each button is exactly what tapping it does', () => {
  for (let i = 0; i < 300; i++) {
    const { card, day } = run();
    const on = addDays(day, rnd(10));
    const R = [DEFAULT_RULES, { got: 2, almost: 1.2, shaky: 2, solid: 10, maxGap: 30 }, { maxGap: 0 }][rnd(3)];
    for (const g of GRADES) {
      const p = previewAnswer(card, g, on, R), c = gradeCard(card, g, on, R);
      if (p.interval !== c.interval || p.nextDue !== c.nextDue || p.solid !== c.solid) fail(`run ${i} ${g}: preview ${p.interval}d, tap ${c.interval}d`);
    }
  }
});

check('the schedule always equals the engine replayed over the listed answers', () => {
  for (let i = 0; i < 400; i++) {
    const { card, log } = run();
    sameSched(card, fold(log), `run ${i}`);
    if (card.hist.length !== log.length) fail(`run ${i}: ${card.hist.length} entries listed, ${log.length} days answered`);
    if (card.seen !== log.length) fail(`run ${i}: seen ${card.seen} for ${log.length} answers`);
  }
});

check('changing the rules reschedules every card from its answers, and changes no answer', () => {
  const R2 = { got: 2, almost: 1.2, shaky: 2, solid: 10, maxGap: 30 };
  for (let i = 0; i < 300; i++) {
    const { card, log } = run();
    const srs = { a: card };
    const v = withRules(srs, R2).a;
    sameSched(v, fold(log, null, R2), `run ${i} under other rules`);
    if (v.hist.map(e => `${e.d}${e.g}`).join() !== card.hist.map(e => `${e.d}${e.g}`).join()) fail(`run ${i}: the view changed the answers`);
    if (srs.a !== card) fail(`run ${i}: the stored card was touched`);
    sameSched(withRules(srs).a, card, `run ${i} under the defaults`);
  }
  // A card from before the history: judged by its gap, its due day pulled in.
  const legacy = { ef: 2.5, interval: 238, reps: 6, nextDue: addDays(T0, 238) };
  const v60 = viewCard(legacy, DEFAULT_RULES), v0 = viewCard(legacy, { maxGap: 0 }), vShort = viewCard({ interval: 6, nextDue: T0 }, DEFAULT_RULES);
  if (v60.nextDue !== addDays(T0, 60) || !v60.solid) fail(`legacy under 60: ${v60.nextDue}, solid ${v60.solid}`);
  if (v0.nextDue !== legacy.nextDue) fail('no limit must leave a long gap alone');
  if (vShort.solid) fail('a 6-day gap is not solid');
  if (withRules({ x: null }).x !== null) fail('an empty slot must pass through');
});

check('editing or deleting any answer re-derives the schedule from scratch', () => {
  for (let i = 0; i < 400; i++) {
    const { card, log, day } = run();
    const at = log[rnd(log.length)];
    const to2 = other(at.g);
    const flipped = editAnswer(card, at.d, { g: to2 }, day);
    sameSched(flipped, fold(log.map(e => e.d === at.d ? { d: e.d, g: to2 } : e)), `run ${i} change`);
    let to = addDays(at.d, -(1 + rnd(5)));
    while (log.some(e => e.d === to)) to = addDays(to, -1);
    const moved = editAnswer(card, at.d, { g: at.g, d: to }, day);
    sameSched(moved, fold([...log.filter(e => e.d !== at.d), { ...at, d: to }]), `run ${i} move (a Shaky keeps its pick)`);
    const gone = deleteAnswer(card, at.d);
    const rest = log.filter(e => e.d !== at.d);
    if (!rest.length) { if (gone !== null) fail(`run ${i}: deleting the only answer should leave no card`); continue; }
    sameSched(gone, fold(rest), `run ${i} delete`);
    if (gone.hist.some(e => e.d === at.d)) fail(`run ${i}: the deleted answer is still listed`);
  }
});

check('an edit never adds a second answer to a day, and never lands in the future', () => {
  const today = '2026-03-10';
  let c = gradeCard(undefined, true, '2026-03-05');
  c = gradeCard(c, true, '2026-03-07');
  const onto = editAnswer(c, '2026-03-07', { ok: false, d: '2026-03-05' }, today);
  if (onto.hist.length !== 1 || onto.hist[0].ok !== false) fail('moving onto an answered day should replace that day, leaving one entry');
  if (editAnswer(c, '2026-03-07', { ok: true, d: '2026-03-11' }, today) !== c) fail('a future day must be refused');
  if (editAnswer(c, '2026-03-06', { ok: false }, today) !== c) fail('editing a day with no answer must change nothing');
  if (deleteAnswer(c, '2026-03-06') !== c) fail('deleting a day with no answer must change nothing');
});

check('seen never goes down on an edit or delete — sync settles two devices by it', () => {
  for (let i = 0; i < 200; i++) {
    const { card, log, day } = run();
    const at = log[rnd(log.length)];
    const e = editAnswer(card, at.d, { g: other(at.g) }, day);
    if (!(e.seen > card.seen)) fail(`run ${i}: an edit should raise seen (${card.seen} → ${e.seen})`);
    const g = deleteAnswer(card, at.d);
    if (g && g.seen < card.seen) fail(`run ${i}: a delete lowered seen (${card.seen} → ${g.seen})`);
    const next = gradeCard(e, true, addDays(day, 1));
    if (next.seen !== e.seen + 1) fail(`run ${i}: answering after an edit should add one to seen`);
  }
});

check('cards saved before the history existed load unchanged and list what they can', () => {
  const today = todayStr(), y = addDays(today, -1), w = addDays(today, -8);
  // The shape saved two versions ago: the answer it took, plus the state from
  // before it (`prev`).
  const oldGrade = (base, ok, d) => {
    const { prev: _o, ...clean } = base || {};
    return { ...updateSRS(base, ok, d), seen: (base?.seen ?? 0) + 1, last: d, lastOk: ok, prev: base ? clean : null };
  };
  const legacy = { ef: 2.5, interval: 6, reps: 2, nextDue: y };     // no log, no seen
  const prevShaped = oldGrade(oldGrade(legacy, true, w), false, y);
  const h = historyOf(prevShaped);
  if (h.hist.length !== 1 || h.hist[0].d !== y || h.hist[0].ok !== false) fail('the last answer of a prev-shaped card should be its one listed entry');
  if (!hasUnloggedPast(prevShaped) || hasUnloggedPast(gradeCard(undefined, true, today))) fail('hasUnloggedPast');
  if (historyOf(legacy).hist.length !== 0) fail('a legacy card has no listable answers');
  const back = ungradeCard(gradeCard(prevShaped, true, today), today);
  sameSched(back, fold([{ d: y, ok: false }], historyOf(prevShaped).base), 'prev-shaped card after grade + undo');
  if (back.seen !== prevShaped.seen) fail(`seen ${back.seen}, was ${prevShaped.seen}`);
  const fixed = editAnswer(prevShaped, y, { ok: true }, today);
  sameSched(fixed, fold([{ d: y, ok: true }], historyOf(prevShaped).base), 'prev-shaped edit');
  const first = oldGrade(undefined, true, y);
  const firstBack = ungradeCard(gradeCard(first, false, today), today);
  sameSched(firstBack, fold([{ d: y, ok: true }]), 'first prev-shaped answer');
  if (deleteAnswer(first, y) !== null) fail('deleting the only answer of a first prev-shaped card should leave no card');
});

check('earlier answers can be cleared, leaving only the listed ones', () => {
  // The case Zak hit: Changes tapped four times under an old version (each
  // tap counted), nothing listed, every listed answer on the tune deleted —
  // and Changes still read solid. Under these rules four Got its reach 50 days.
  let legacy; for (let i = 0; i < 4; i++) legacy = updateSRS(legacy, true, T0);
  if (!isSkillSolid(legacy)) fail('setup: the legacy card should read solid');
  const skills = [{ id: 'head' }, { id: 'changes' }];
  const rows = earlierAnswers({ [cardId('t', 'changes')]: legacy }, 't', skills);
  if (rows.length !== 1 || rows[0].skill !== 'changes' || rows[0].gap !== 50) fail(`earlier rows: ${JSON.stringify(rows)}`);
  if (clearEarlier(legacy) !== null) fail('clearing a card with nothing listed should leave no card — not started');
  for (let i = 0; i < 200; i++) {
    const log = run().log;
    const card = log.reduce((c, e) => gradeCard(c, e.g, e.d, undefined, undefined, e.days), { ...legacy, seen: 3 });
    const cleared = clearEarlier(card);
    sameSched(cleared, fold(log), `run ${i} clear`);
    if (hasUnloggedPast(cleared)) fail(`run ${i}: still has an unlogged past`);
    if (!(cleared.seen > card.seen)) fail(`run ${i}: clearing lowered seen (${card.seen} → ${cleared.seen})`);
    if (clearEarlier(cleared) !== cleared) fail(`run ${i}: clearing twice must change nothing`);
  }
  const prevShaped = { ...updateSRS(legacy, true, T0), seen: 1, last: T0, lastOk: true, prev: legacy };
  sameSched(clearEarlier(prevShaped), fold([{ d: T0, ok: true }]), 'prev-shaped clear');
});

check('the history lists come out newest first — by time within a day — and stay within a tune', () => {
  const skills = [{ id: 'head' }, { id: 'changes' }, { id: 'form' }, { id: 'solo' }];
  const R = DEFAULT_RULES;
  const srs = {
    [cardId('a', 'head')]: gradeCard(gradeCard(undefined, true, '2026-03-01', R, 10), false, '2026-03-04', R, 400),
    [cardId('a', 'solo')]: gradeCard(undefined, true, '2026-03-04', R, 300),
    [cardId('b', 'form')]: gradeCard(undefined, true, '2026-03-03', R, 200),
    // Answered last of all on the 4th, on a tune further down the list.
    [cardId('c', 'head')]: gradeCard(undefined, 'almost', '2026-03-04', R, 900),
    // Saved before times were kept: after the timed ones that day.
    [cardId('c', 'form')]: { ...gradeCard(undefined, true, '2026-03-04'), hist: [{ d: '2026-03-04', g: 'got', ok: true }] },
  };
  const a = tuneHistory(srs, 'a', skills).map(e => `${e.d} ${e.skill}`);
  if (a.join(',') !== '2026-03-04 head,2026-03-04 solo,2026-03-01 head') fail(`tune a: ${a.join(', ')}`);
  const r = recentAnswers(srs, ['a', 'b', 'c'], skills, 4).map(e => `${e.tuneId}.${e.skill}`);
  if (r.join(',') !== 'c.head,a.head,a.solo,c.form') fail(`recent: ${r.join(', ')}`);
  if (recentAnswers(srs, ['a', 'b', 'c'], skills, Infinity).length !== 6) fail('Infinity should list every answer');
  if (recentAnswers(srs, ['b'], skills).length !== 1) fail('recentAnswers must only read the tunes it is given');
});

console.log('\nlib/srs.js — stages and the longest gap');

check('a tune is learned from the first day all four skills were solid together', () => {
  const skills = [{ id: 'head' }, { id: 'changes' }, { id: 'form' }, { id: 'solo' }];
  const D = n => addDays(T0, n);
  const srs = {};
  const answer = (skill, ok, d) => { srs[cardId('t', skill)] = gradeCard(srs[cardId('t', skill)], ok, d); };
  // Three Got its on each skill (3, 8, 20 days — solid), but solo's third one comes last, on day 9.
  for (const sk of ['head', 'changes', 'form']) { answer(sk, true, D(0)); answer(sk, true, D(1)); answer(sk, true, D(5)); }
  answer('solo', true, D(0)); answer('solo', true, D(1));
  if (learnedOn(srs, 't', skills).learned) fail('three solid skills are not a learned tune');
  if (tuneStage(srs, 't', skills, D(1)) !== 'learning') fail('should be learning');
  answer('solo', true, D(9));
  const l = learnedOn(srs, 't', skills);
  if (!l.learned || l.on !== D(9)) fail(`learned ${l.learned} on ${l.on}, expected ${D(9)}`);
  // Almosts get there too: six of them, and the skill is solid.
  const al = {};
  for (const sk of ['head', 'changes', 'form', 'solo']) { let c, d = D(0); for (let i = 0; i < 6; i++) { c = gradeCard(c, 'almost', d); d = c.nextDue; } al[cardId('u', sk)] = c; }
  const lu = learnedOn(al, 'u', skills);
  if (!lu.learned || lu.on !== D(30)) fail(`a tune answered Almost every time: learned ${lu.learned} on ${lu.on}, expected ${D(30)}`);
  // A slip afterwards needs a refresher; it does not unlearn the tune.
  answer('changes', false, D(12));
  if (tuneStage(srs, 't', skills, D(12)) !== 'refresher') fail('a learned tune with a shaky skill should need a refresher');
  if (learnedOn(srs, 't', skills).on !== D(9)) fail('a slip must not move the day it was learned');
  answer('changes', true, D(13)); answer('changes', true, D(14)); answer('changes', true, D(15));
  const later = D(16);
  for (const sk of ['head', 'form', 'solo']) answer(sk, true, later);
  answer('changes', true, later);
  if (tuneStage(srs, 't', skills, later) !== 'repertoire') fail(`expected repertoire, got ${tuneStage(srs, 't', skills, later)}`);
  // The rules decide it: with solid at 30 days, three Got its (20) are not enough.
  if (learnedOn(srs, 't', skills, { solid: 30 }).on === D(9)) fail('a higher solid mark must move the learned day');
  // Deleting the answer that completed it un-learns it — the stage follows the history.
  srs[cardId('t', 'solo')] = deleteAnswer(srs[cardId('t', 'solo')], D(9));
  if (learnedOn(srs, 't', skills).on === D(9)) fail('deleting the answer that completed the tune should move its learned day');
  // A tune solid before the history was kept is learned, with no day on record.
  const legacy = { ef: 2.5, interval: 15, reps: 3, nextDue: D(30) };
  const old = Object.fromEntries(skills.map(s => [cardId('o', s.id), legacy]));
  const lo = learnedOn(old, 'o', skills);
  if (!lo.learned || lo.on !== null) fail('a tune learned before the history should be learned, day unknown');
  if (tuneStage({}, 'none', skills, D(0)) !== 'learning') fail('a tune with no answers is learning');
});

check('the growth list: learned tunes newest first, the undated last, and a monthly count', () => {
  const skills = [{ id: 'head' }, { id: 'changes' }, { id: 'form' }, { id: 'solo' }];
  const srs = {};
  const learn = (t, d1, d2, d3) => { for (const s of skills) srs[cardId(t, s.id)] = gradeCard(gradeCard(gradeCard(undefined, true, d1), true, d2), true, d3); };
  learn('a', '2026-09-01', '2026-09-02', '2026-09-08');
  learn('b', '2026-10-01', '2026-10-02', '2026-10-09');
  learn('c', '2026-10-02', '2026-10-03', '2026-10-20');
  srs[cardId('d', 'head')] = gradeCard(undefined, true, '2026-10-05');
  const legacy = { ef: 2.5, interval: 15, reps: 3, nextDue: '2026-11-01' };
  for (const s of skills) srs[cardId('e', s.id)] = legacy;
  const tl = learnedTimeline(srs, ['e', 'a', 'b', 'c', 'd'], skills);
  const got = tl.map(x => `${x.tuneId}:${x.on}`).join(' ');
  if (got !== 'c:2026-10-20 b:2026-10-09 a:2026-09-08 e:null') fail(`timeline: ${got}`);
  if (learnedThisMonth(tl, '2026-10-23') !== 2) fail(`this month: ${learnedThisMonth(tl, '2026-10-23')}, expected 2`);
  if (learnedThisMonth(tl, '2026-11-01') !== 0) fail('a new month starts at zero');
  srs[cardId('a', 'form')] = gradeCard(srs[cardId('a', 'form')], false, '2026-10-21');
  if (learnedTimeline(srs, ['a'], skills)[0]?.on !== '2026-09-08') fail('a slip must not unlearn a tune or move its day');
});

check('skills switched off for a tune stop counting everywhere, and come back intact', () => {
  const ALL = [{ id: 'head' }, { id: 'changes' }, { id: 'form' }, { id: 'solo' }];
  const D = n => addDays(T0, n);
  const srs = {};
  for (const s of ['changes', 'form']) srs[cardId('v', s)] = gradeCard(gradeCard(gradeCard(undefined, true, D(0)), true, D(1)), true, D(3));
  const plain = ALL, comp = withTuneSkills(ALL, { v: ['changes', 'form'] });
  if (tuneSkills(comp, 'v').map(s => s.id).join() !== 'changes,form') fail('tuneSkills for the chosen tune');
  if (tuneSkills(comp, 'w').length !== 4 || tuneSkills(plain, 'v').length !== 4) fail('a tune with no choice, or a plain list, means all four');
  if (comp.length !== 4) fail('the list itself must stay the full four, for screens that show every skill');
  if (learnedOn(srs, 'v', plain).learned || tuneIsReady(srs, 'v', plain)) fail('with all four counting, the tune is not learned');
  if (learnedOn(srs, 'v', comp).on !== D(3) || !tuneIsReady(srs, 'v', comp)) fail('with Head and Solo off, it was learned on day 3');
  if (tuneStage(srs, 'v', comp, D(4)) !== 'repertoire') fail(`stage ${tuneStage(srs, 'v', comp, D(4))}, expected repertoire`);
  const due = dueCards(srs, ['v', 'w'], comp, D(4));
  if (due.some(c => c.tuneId === 'v')) fail(`v should have nothing due: ${due.filter(c => c.tuneId === 'v').map(c => c.skill)}`);
  if (due.filter(c => c.tuneId === 'w').length !== 4) fail('the other tune keeps all four fresh cards');
  const st = tuneStatus(srs, 'v', comp, D(4));
  if (st.fresh !== 0 || st.solid !== 2 || !st.ready) fail(`tuneStatus ${JSON.stringify(st)}`);
  const sa = stats(srs, ['v', 'w'], comp);
  if (sa.total !== 6 || sa.solid !== 2 || sa.fresh !== 4) fail(`stats ${JSON.stringify(sa)}`);
  if (forecast(srs, ['v'], comp, 7, D(4))[0].n !== 0) fail('the forecast must not count switched-off skills as due');
  if (tuneSkills(withTuneSkills(ALL, { v: ['bogus'] }), 'v').length !== 4 || tuneSkills(withTuneSkills(ALL, { v: [] }), 'v').length !== 4) fail('a bad choice must mean all four');
  srs[cardId('v', 'head')] = gradeCard(undefined, true, D(9));
  if (lastPlayed(srs, 'v', comp) !== D(3)) fail(`last played ${lastPlayed(srs, 'v', comp)}, expected ${D(3)} (Head is off)`);
  if (lastPlayed(srs, 'v', plain) !== D(9)) fail('with Head counting, its answer is the latest');
  if (lastPlayed(srs, 'w', comp) !== null) fail('a tune with no answers has not been played');
  const legacy = { ef: 2.5, interval: 15, reps: 3, nextDue: D(5) };
  if (lastPlayed({ [cardId('x', 'head')]: legacy }, 'x', plain) !== null) fail('a card with no day on record must not invent one');
  const ago = [agoLabel(D(10), D(10)), agoLabel(D(9), D(10)), agoLabel(D(0), D(23)), agoLabel(D(0), D(95))];
  if (ago.join('|') !== 'today|yesterday|23 days ago|3 months ago') fail(`agoLabel: ${ago.join('|')}`);
});

check('the longest gap caps every gap; no limit means none', () => {
  const seven = Array(7).fill('got');
  same(walk(seven).gaps, [3, 8, 20, 50, 60, 60, 60], 'two months');
  // 50×2.5 = 125, 125×2.5 = 312.5 → 313, 313×2.5 = 782.5 → 783.
  same(walk(seven, { maxGap: 0 }).gaps, [3, 8, 20, 50, 125, 313, 783], 'no limit');
  same(walk(seven, { maxGap: 45 }).gaps, [3, 8, 20, 45, 45, 45, 45], '45 days');
  for (let i = 0; i < 200; i++) {
    const { card } = run();
    for (const cap of [30, 60, 90, 180]) {
      const c = capDue(card, cap);
      if (c.nextDue > card.nextDue) fail(`run ${i}: the cap must never push a review later`);
      if (card.interval <= cap && c !== card) fail(`run ${i}: an interval under the cap must be left alone`);
      for (const k of ['interval', 'seen', 'hist', 'base']) if (c[k] !== card[k]) fail(`run ${i}: the cap changed ${k}`);
    }
  }
});

console.log('\nlib/migrate.js — the retired chart grid');

check('anything typed into the old grid moves into the notes, once', () => {
  const mem = new Map();
  globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
  const chart = { sections: [{ label: 'A', bars: ['Cm7', 'F7', 'B♭Δ', 'E♭Δ', 'Aø', 'D7', 'Gm', ''] }, { label: 'B', bars: ['', '', '', '', '', '', '', ''] }] };
  mem.set('js_charts', JSON.stringify({ 'autumn-leaves': chart, 'blue-monk': { sections: [{ label: 'A', bars: ['', ''] }] } }));
  const notes = migrateCharts({ 'autumn-leaves': 'Chet Baker recording', 'doxy': 'keep me' });
  const t = notes['autumn-leaves'];
  if (!t.startsWith('Chet Baker recording\n\n')) fail('the existing note must be kept, first');
  if (!t.includes('A: | Cm7 | F7 | B♭Δ | E♭Δ |') || !t.includes('| Aø | D7 | Gm | - |')) fail(`bars not written out:\n${t}`);
  if (notes['blue-monk'] !== undefined) fail('an empty grid must not create a note');
  if (notes.doxy !== 'keep me') fail('other notes must be untouched');
  if (mem.has('js_charts')) fail('the grid key should be removed once moved');
  if (JSON.parse(mem.get('js_notes'))['autumn-leaves'] !== t) fail('the notes must be saved');
  if (migrateCharts(notes) !== notes) fail('a second run must change nothing');
  // A note that already holds the text (another device moved it first) is not doubled.
  mem.set('js_charts', JSON.stringify({ 'autumn-leaves': chart }));
  if (migrateCharts(notes)['autumn-leaves'] !== t) fail('the text must not be added twice');
  if (!chartText({ sections: [{ label: 'A', bars: ['C'] }], from: 'blues-jazz' }).includes('generic form template')) fail('a template-started chart should say so');
  delete globalThis.localStorage;
});

console.log('\ndata/tunes.js — the guard');

// ── The one that actually matters ────────────────────────────────────────
// Real Book charts are under copyright. This file ships facts and nothing
// else; a future edit that "helpfully" pastes in the changes would turn the
// repo into a licensing problem. Fail loudly rather than let that ship.
check('no copyrighted material has crept into the data', () => {
  const BANNED = ['changes', 'chart', 'melody', 'head', 'notes', 'lyrics', 'chords', 'bars_detail'];
  for (const t of CORE_TUNES) {
    for (const k of Object.keys(t)) {
      if (BANNED.includes(k)) fail(`${t.id}: field "${k}" must not be shipped — the user enters that himself`);
    }
    // A stray chord symbol in a prose field is the other way this leaks in.
    // The facts and guitar notes are the likeliest route now that they exist:
    // describing a tune's harmony is fine, writing out its changes is not.
    const prose = ['why', 'feel', ...(t.facts || []), ...(t.guitar || [])];
    for (const text of prose) {
      if (/\|\s*[A-G][b#♭♯]?(m|maj|min|dim|aug|sus|Δ|ø|°)?\d?\s*\|/.test(text || '')) {
        fail(`${t.id}: prose looks like it contains a chart — "${String(text).slice(0, 60)}"`);
      }
      // Three or more absolute chord symbols in a row is a progression, not a
      // description of one.
      if (/([A-G][b#♭♯]?(m|maj|min|dim|aug|sus|Δ|ø|°)?\d?\s+){2,}[A-G][b#♭♯]?(m|maj|min|dim|aug|sus|Δ|ø|°)?\d/.test(text || '')) {
        fail(`${t.id}: prose spells out a chord sequence — "${String(text).slice(0, 60)}"`);
      }
    }
  }
});

// ── Dates, in every timezone ─────────────────────────────────────────────
// "Today" is the phone's own calendar day, and the arithmetic on day strings
// is plain calendar arithmetic, the same wherever the phone is. Both were
// wrong: todayStr() was the UTC date, so the day rolled over at 5pm in
// California and 8am in Singapore (last night's practice read as "today"), and
// local-time arithmetic made "tomorrow" today east of Greenwich and lost a day
// across clock changes. One run of this script only sees this machine's
// timezone, so the app's own helpers run in a child process under each zone
// below: todayStr() against the zone's own date (via Intl, at 32 instants
// across a European clock change), addDays/dayDiff against UTC arithmetic.
const DATE_ZONES = ['UTC', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Los_Angeles', 'Australia/Sydney', 'Pacific/Auckland', 'Asia/Kolkata'];
function dateErrors(file) {
  const text = readFileSync(new URL(file, import.meta.url), 'utf8');
  const grab = id => (text.match(new RegExp(`^\\s*(?:export\\s+)?const\\s+${id}\\s*=.*$`, 'm')) || [''])[0].replace(/^\s*export\s+/, '');
  const src = [grab('todayStr'), grab('addDays'), grab('dayDiff')].filter(Boolean).join('\n');
  if (!src.includes('addDays') || !src.includes('todayStr')) return [`todayStr or addDays not found in ${file}`];
  const probe = `const f = new Function(process.argv[1] + '; return { todayStr, addDays, dayDiff: typeof dayDiff === "undefined" ? null : dayDiff };')();
const RealDate = Date, local = new Intl.DateTimeFormat('en-CA', { timeZone: process.env.TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const ref = (s, n) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
let out = '';
for (let h = 0; h < 48 && !out; h += 1.5) {
  const t = Date.UTC(2026, 2, 28) + h * 3600000;
  globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(t); } static now() { return t; } };
  const got = f.todayStr(); globalThis.Date = RealDate;
  const want = local.format(new RealDate(t));
  if (got !== want) out = 'todayStr() at ' + new RealDate(t).toISOString() + ' = ' + got + ', expected the local day ' + want;
}
for (let i = 0; i < 730 && !out; i++) { const s = ref('2026-01-01', i);
  for (const n of [-1, 1, 6, 15, 38, 95, 238]) { const w = ref(s, n);
    if (f.addDays(s, n) !== w) { out = 'addDays(' + s + ', ' + n + ') = ' + f.addDays(s, n) + ', expected ' + w; break; }
    if (f.dayDiff && f.dayDiff(s, w) !== n) { out = 'dayDiff(' + s + ', ' + w + ') = ' + f.dayDiff(s, w) + ', expected ' + n; break; } } }
process.stdout.write(out);`;
  return DATE_ZONES
    .map(tz => [tz, execFileSync(process.execPath, ['-e', probe, src], { env: { ...process.env, TZ: tz } }).toString()])
    .filter(([, e]) => e).map(([tz, e]) => `${tz}: ${e}`);
}

console.log('\ndates — every timezone');
check('today is the local day, and day arithmetic is the same in every timezone', () => {
  const e = dateErrors('../lib/srs.js');
  if (e.length) fail(e.join('\n      '));
});

console.log(failures === 0 ? `\nAll checks passed. ${CORE_TUNES.length} tunes.\n` : `\n${failures} check(s) failed.\n`);
process.exit(failures === 0 ? 0 : 1);
