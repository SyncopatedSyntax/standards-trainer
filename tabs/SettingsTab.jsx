import { useState, useEffect } from 'react';
import { ProgressBackup, SupportBanner, TextSizeSetting, AboutCard } from '@fretworks/design';
import { btn, panel, labelCss, GRADE_UI } from '../components/ui.jsx';
import { TOOL, ACCENT } from '../lib/tool.js';
import { PREFIX } from '../lib/store.js';
import { DEFAULT_RULES, RULE_LIMITS, sameRules, rulesExample, maxShakyDays } from '../lib/srs.js';

// The review rules, written out and editable (lib/srs.js RULES). Zak asked to
// see the logic behind each answer and to change it, with a way back to the
// defaults. Every number is a stepper for small moves and a field you can type
// into for big or fine ones (2.25×, 45 days). What is saved is always the
// consistent version (normRules), so the screen never shows one thing and
// schedules another.

// Quick picks for the longest gap; any number of days can be typed as well.
const GAP_PICKS = [[30, '1 month'], [60, '2 months'], [90, '3 months'], [180, '6 months'], [0, 'No limit']];

const fmt = (v, decimals) => (decimals ? String(Number(v.toFixed(decimals))) : String(Math.round(v)));
const days = n => (n === 1 ? '1 day' : `${n} days`);
const roughly = n => (n >= 28 && n % 30 <= 3 ? ` · about ${Math.round(n / 30)} month${Math.round(n / 30) === 1 ? '' : 's'}` : n >= 14 && n % 7 === 0 ? ` · ${n / 7} weeks` : '');

// − [ value ] +. The field commits on blur or Return; anything that is not a
// number puts the old value back.
function Stepper({ value, onChange, step, min, max, decimals = 0, prefix = '', suffix = '', label }) {
  const [draft, setDraft] = useState(fmt(value, decimals));
  useEffect(() => { setDraft(fmt(value, decimals)); }, [value, decimals]);
  const commit = v => {
    const n = parseFloat(String(v).replace(',', '.'));
    if (!Number.isFinite(n)) { setDraft(fmt(value, decimals)); return; }
    const c = Math.min(max, Math.max(min, n));
    onChange(decimals ? Number(c.toFixed(decimals)) : Math.round(c));
    setDraft(fmt(c, decimals));
  };
  const nudge = d => commit(Number((value + d).toFixed(decimals || 0)));
  const side = { width: '40px', minHeight: '44px', border: 'none', background: 'transparent', color: '#ddd', fontSize: '20px', fontWeight: 700, cursor: 'pointer' };
  return (
    <div style={{ display: 'flex', alignItems: 'center', border: '1px solid #3d3960', borderRadius: '10px', overflow: 'hidden', flexShrink: 0 }}>
      <button onClick={() => nudge(-step)} disabled={value <= min} aria-label={`Less ${label}`} style={{ ...side, opacity: value <= min ? 0.3 : 1 }}>−</button>
      <label style={{ display: 'flex', alignItems: 'center', fontFamily: 'var(--font-mono)', fontSize: '14px', color: '#fff' }}>
        {prefix && <span aria-hidden="true" style={{ color: '#9a96b0' }}>{prefix}</span>}
        <input value={draft} inputMode={decimals ? 'decimal' : 'numeric'} aria-label={label}
          onChange={e => setDraft(e.target.value)} onBlur={e => commit(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
          style={{ width: decimals ? '46px' : '44px', textAlign: 'center', background: 'transparent', border: 'none', color: '#fff', fontFamily: 'var(--font-mono)', outline: 'none', padding: '0 2px' }} />
        {suffix && <span aria-hidden="true" style={{ color: '#9a96b0', paddingRight: '2px' }}>{suffix}</span>}
      </label>
      <button onClick={() => nudge(step)} disabled={value >= max} aria-label={`More ${label}`} style={{ ...side, opacity: value >= max ? 0.3 : 1 }}>+</button>
    </div>
  );
}

function Row({ title, colour = '#fff', note, children }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 0', borderTop: '1px solid #1f1d2e' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: '13.5px', fontWeight: 800, color: colour }}>{title}</div>
        <div style={{ fontSize: '12px', color: '#9a96b0', lineHeight: 1.45, marginTop: '2px' }}>{note}</div>
      </div>
      {children}
    </div>
  );
}

function Example({ rules }) {
  const line = (g, title) => {
    const ex = rulesExample(g, rules);
    return (
      <div style={{ marginBottom: '8px' }}>
        <b style={{ color: GRADE_UI[g].text }}>{title}</b>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: '#fff', margin: '2px 0' }}>{ex.gaps.join(' · ')} days</div>
        <div>{ex.solidAt ? `solid at answer ${ex.solidAt}, day ${ex.solidDay}` : 'never solid'}</div>
      </div>
    );
  };
  return (
    <div style={{ background: '#0f0e17', border: '1px solid #242235', borderRadius: '9px', padding: '10px', fontSize: '12px', color: '#c9c5da', lineHeight: 1.5, marginTop: '4px' }}>
      <div style={{ ...labelCss, marginBottom: '8px' }}>What that does</div>
      {line('got', 'Got it every time')}
      {line('almost', 'Almost every time')}
      <div><b style={{ color: GRADE_UI.shaky.text }}>Shaky</b> — back in the days you pick ({days(rules.shaky)} suggested, up to {maxShakyDays(rules)}), then it climbs again from there.</div>
    </div>
  );
}

export default function SettingsTab({ rules, onSetRules, onResetRules }) {
  const [confirmReset, setConfirmReset] = useState(false);
  const isDefault = sameRules(rules, DEFAULT_RULES);
  const L = RULE_LIMITS;
  const set = k => v => onSetRules({ [k]: v });
  return (
    <div style={{ padding: '14px', maxWidth: '560px', margin: '0 auto' }}>
      <SupportBanner />

      <div style={{ ...panel, marginBottom: '12px' }}>
        <div style={labelCss}>How reviews are scheduled</div>
        <div style={{ fontSize: '12.5px', color: '#c9c5da', lineHeight: 1.55, marginBottom: '4px' }}>
          Each skill has a <b style={{ color: '#fff' }}>gap</b>: the days until it comes back.
          A new skill starts at 1 day, and your answer sets the next gap.
        </div>

        <Row title="Got it" colour={GRADE_UI.got.text} note={`the gap × ${rules.got}`}>
          <Stepper label="Got it multiplier" value={rules.got} onChange={set('got')} step={0.1} decimals={2} min={L.got[0]} max={L.got[1]} prefix="×" />
        </Row>
        <Row title="Almost" colour={GRADE_UI.almost.text} note={`the gap × ${rules.almost} · never more than Got it`}>
          <Stepper label="Almost multiplier" value={rules.almost} onChange={set('almost')} step={0.1} decimals={2} min={L.almost[0]} max={rules.got} prefix="×" />
        </Row>
        <Row title="Shaky" colour={GRADE_UI.shaky.text} note={`asks how many days each time — this is the suggestion it lights, ${days(rules.shaky)}. Choices go up to ${days(maxShakyDays(rules))}, one under Solid.`}>
          <Stepper label="Suggested Shaky gap in days" value={rules.shaky} onChange={set('shaky')} step={1} min={L.shaky[0]} max={Math.min(L.shaky[1], (rules.maxGap || Infinity) - 1)} suffix="d" />
        </Row>
        <Row title="Solid" note={`once a skill’s gap reaches ${days(rules.solid)}. A tune is learned when every skill that counts for it is solid.`}>
          <Stepper label="Solid from, in days" value={rules.solid} onChange={set('solid')} step={1} min={Math.max(L.solid[0], rules.shaky + 1)} max={rules.maxGap || L.solid[1]} suffix="d" />
        </Row>
        <div style={{ padding: '10px 0', borderTop: '1px solid #1f1d2e' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#fff' }}>Longest gap</div>
              <div style={{ fontSize: '12px', color: '#9a96b0', lineHeight: 1.45, marginTop: '2px' }}>
                {rules.maxGap ? `no skill waits longer than ${days(rules.maxGap)}${roughly(rules.maxGap)}` : 'no limit: a well-known tune can go unseen for a year or more'}
              </div>
            </div>
            {rules.maxGap > 0 && (
              <Stepper label="Longest gap in days" value={rules.maxGap} onChange={set('maxGap')} step={1} min={Math.max(L.maxGap[0], rules.solid)} max={L.maxGap[1]} suffix="d" />
            )}
          </div>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '9px' }}>
            {GAP_PICKS.map(([d, label]) => (
              <button key={d} onClick={() => onSetRules({ maxGap: d })} aria-pressed={rules.maxGap === d}
                style={{ ...btn(rules.maxGap === d), minHeight: '40px', padding: '6px 12px' }}>{label}</button>
            ))}
          </div>
        </div>

        <Example rules={rules} />

        <button onClick={() => { if (!confirmReset) { setConfirmReset(true); return; } onResetRules(); setConfirmReset(false); }}
          onBlur={() => setConfirmReset(false)} disabled={isDefault}
          style={{ ...btn(confirmReset, '#ff6363'), width: '100%', minHeight: '44px', marginTop: '10px', fontSize: '13px', opacity: isDefault ? 0.45 : 1, cursor: isDefault ? 'default' : 'pointer' }}>
          {isDefault ? 'Using the defaults' : confirmReset ? 'Tap again to reset all five' : '↺ Reset to defaults'}
        </button>
        <div style={{ fontSize: '11.5px', color: '#9a96b0', marginTop: '8px', lineHeight: 1.55 }}>
          Defaults: Got it × {DEFAULT_RULES.got}, Almost × {DEFAULT_RULES.almost}, Shaky suggests {days(DEFAULT_RULES.shaky)},
          solid at {DEFAULT_RULES.solid} days, longest gap {DEFAULT_RULES.maxGap} days.
          Changes apply to every tune straight away. Your answers are never changed — only when things come back.
        </div>
      </div>

      <TextSizeSetting accent={ACCENT} ink="#1a1033" />

      <div style={{ ...panel, marginBottom: '12px' }}>
        <div style={labelCss}>Backup</div>
        <ProgressBackup toolKey={TOOL.key} prefix={PREFIX} />
        <div style={{ fontSize: '10px', color: '#666', marginTop: '10px', lineHeight: 1.6 }}>
          Your repertoire, schedule, answer history and notes all live on this device.
          For the whole toolbox at once, use <b>Backup</b> on the launcher — it copies every
          trainer's progress to a private GitHub repo in one go.
        </div>
      </div>

      <AboutCard buildId={typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : 'dev'} accent={ACCENT} ink="#1a1033" />
    </div>
  );
}
