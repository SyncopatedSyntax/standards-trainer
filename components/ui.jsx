import { ACCENT } from '../lib/tool.js';

// Small shared UI primitives, the same set Focused Chord Trainer uses so the
// two apps look like siblings.

// Toggle/pill button style. `on` highlights it in `color`.
export const btn = (on, color = ACCENT) => ({
  padding: '5px 9px', borderRadius: '7px', cursor: 'pointer', fontSize: '12px', fontWeight: 700,
  border: `1px solid ${on ? color : '#2a2840'}`, background: on ? color + '22' : '#13121f',
  color: on ? color : '#888', minHeight: '32px', touchAction: 'manipulation',
});
export const panel = { background: '#13121f', border: '1px solid #2a2840', borderRadius: '11px', padding: '12px' };

// The three answers, as every screen shows them — in the order of the
// buttons (lib/srs.js GRADES). `color` fills the chosen button, `text` is the
// result written out, `ink` is text on the filled button.
export const GRADE_UI = {
  got: { label: 'Got it', mark: '✓', color: '#00b894', text: '#00b894', ink: '#04241c' },
  almost: { label: 'Almost', mark: '≈', color: '#e8a838', text: '#f0b54a', ink: '#2a1d05' },
  shaky: { label: 'Shaky', mark: '↺', color: '#ff6363', text: '#ff8f8f', ink: '#2a0808' },
};
export const gradeText = g => `${GRADE_UI[g].mark} ${GRADE_UI[g].label}`;
// An answer button's two lines: the answer, and when it would bring the skill
// back ("in 8 days") — so the choice is visible before it is made. Zak once
// found Almost sending a skill further out than Got it; with the outcome on
// the button, a rule like that cannot hide.
export const answerBtnInner = { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '1px', lineHeight: 1.2 };
export function AnswerLabel({ label, when }) {
  return (
    <>
      <span>{label}</span>
      {when && <span style={{ fontSize: '11px', fontWeight: 600, opacity: 0.85 }}>{when}</span>}
    </>
  );
}
export const labelCss = { fontSize: '10px', color: '#888', letterSpacing: '1px', textTransform: 'uppercase', fontWeight: 700, marginBottom: '6px' };

// Labelled text input.
export function Field({ label, value, onChange, placeholder, mono }) {
  return (
    <div>
      <div style={labelCss}>{label}</div>
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        style={{ width: '100%', background: '#0f0e17', border: '1px solid #2a2840', borderRadius: '8px', padding: '8px 10px', color: '#fff', fontSize: '13px', outline: 'none', fontFamily: mono ? 'monospace' : 'inherit' }} />
    </div>
  );
}

// Shared first-run / nothing-here card. The library starts empty, so every tab
// needs one of these rather than rendering a blank panel.
export function EmptyState({ icon, title, body, action, onAction }) {
  return (
    <div style={{ textAlign: 'center', padding: '40px 20px', maxWidth: '360px', margin: '0 auto' }}>
      <div style={{ fontSize: '42px', marginBottom: '10px' }}>{icon}</div>
      <div style={{ fontSize: '16px', fontWeight: 800, color: '#fff', marginBottom: '6px' }}>{title}</div>
      <div style={{ fontSize: '13px', color: '#999', lineHeight: 1.6, marginBottom: action ? '18px' : 0 }}>{body}</div>
      {action && (
        <button onClick={onAction} style={{ background: '#4ecdc4', color: '#111', border: 'none', padding: '12px 24px', borderRadius: '10px', fontSize: '14px', fontWeight: 900, cursor: 'pointer', minHeight: '44px', touchAction: 'manipulation' }}>
          {action}
        </button>
      )}
    </div>
  );
}

// Multi-line field, for a tune's notes. Rows are generous because a 32-bar form written out
// four bars to a line needs the room, and it grows rather than scrolling
// internally — a nested scroll area on a phone is a trap.
export function TextArea({ label, value, onChange, placeholder, rows = 8 }) {
  return (
    <div>
      <div style={labelCss}>{label}</div>
      <textarea value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} rows={rows}
        style={{ width: '100%', background: '#0f0e17', border: '1px solid #2a2840', borderRadius: '8px', padding: '10px', color: '#fff', fontSize: '13px', outline: 'none', fontFamily: 'var(--font-mono)', lineHeight: 1.7, resize: 'vertical' }} />
    </div>
  );
}

