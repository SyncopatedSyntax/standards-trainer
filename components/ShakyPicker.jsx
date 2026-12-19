// "Back in how many days?" — what tapping Shaky asks (Zak, December 2026).
// How bad it was is the player's call: a near miss can wait a few days, a
// train wreck wants tomorrow. The pick becomes the skill's gap (lib/srs.js
// shakyChoices / updateSRS), so the next answer grows from it.
//
// The Settings number is the suggestion and is lit, so the usual answer is
// still one more tap. The top choice is one day under Solid — a Shaky never
// makes a skill solid — and follows Solid when the rules change.
//
//   rules      the review rules (for the choices and the suggestion)
//   selected   the number to light instead of the suggestion (today's pick,
//              or the editor's current choice)
//   onPick     called with the number of days
//   onCancel   back to the answer buttons; leave out where there is nothing
//              to go back to (the History editor)
import { btn, GRADE_UI } from './ui.jsx';
import { shakyChoices, normRules } from '../lib/srs.js';

const S = GRADE_UI.shaky;

export default function ShakyPicker({ rules, selected, onPick, onCancel, title = true }) {
  const R = normRules(rules);
  const choices = shakyChoices(R);
  const lit = selected ?? R.shaky;
  const cols = Math.min(choices.length, 7);
  return (
    <div className="st-pop" role="group" aria-label="Shaky — back in how many days?">
      {title && (
        <div style={{ fontSize: '12.5px', fontWeight: 800, color: S.text, marginBottom: '7px' }}>
          {S.mark} Shaky — back in how many days?
        </div>
      )}
      {/* 3px gaps: seven across stays at the 44px touch minimum even with Large text. */}
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: '3px' }}>
        {choices.map(n => {
          const on = n === lit;
          return (
            <button key={n} onClick={() => onPick(n)} aria-pressed={on}
              aria-label={n === 1 ? 'Back tomorrow' : `Back in ${n} days`}
              style={{ ...btn(on, S.color), minHeight: '46px', padding: '4px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', lineHeight: 1.1,
                ...(on ? { background: S.color, color: S.ink, borderColor: S.color } : { color: S.text, borderColor: S.color + '44' }) }}>
              <span style={{ fontSize: '15px', fontWeight: 900 }}>{n}</span>
              <span style={{ fontSize: '9.5px', fontWeight: 700, opacity: 0.85 }}>{n === 1 ? 'day' : 'days'}</span>
            </button>
          );
        })}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
        <div style={{ flex: 1, fontSize: '10.5px', color: '#888', lineHeight: 1.45 }}>
          Your call — how bad was it? {selected == null ? `${R.shaky === 1 ? '1 day' : `${R.shaky} days`} is your usual (Settings).` : ''} Up to {R.solid - 1}, one under Solid.
        </div>
        {onCancel && <button onClick={onCancel} style={{ ...btn(false), minHeight: '40px', padding: '6px 12px', color: '#bbb' }}>Cancel</button>}
      </div>
    </div>
  );
}
