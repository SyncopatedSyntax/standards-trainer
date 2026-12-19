// One tune: the facts it ships with, its skills and where they stand (each
// can be switched off for this tune — lib/srs.js withTuneSkills),
// its answer history, and your notes. The chart itself lives in iReal Pro or
// forScore — this app tracks what you know, not the music.

import { useState } from 'react';
import { btn, panel, labelCss, TextArea, GRADE_UI, AnswerLabel, answerBtnInner } from './ui.jsx';
import AnswerHistory from './AnswerHistory.jsx';
import ShakyPicker from './ShakyPicker.jsx';
import { StageBadge, UP_NEXT } from './TuneStatus.jsx';
import { ACCENT } from '../lib/tool.js';
import { cardId, isSkillSolid, todayStr, tuneStage, learnedOn, relativeDay, gradedToday, lastGrade, GRADES, dayLabel, tuneSkills, lastPlayed, agoLabel, previewAnswer, historyOf } from '../lib/srs.js';

export default function TuneDetail({ tune, active, upNext, srs, notes, skills, rules, onBack, onActivate, onDeactivate, onSetNote, onToggleNext, onGrade, onUngrade, onEditAnswer, onDeleteAnswer, onClearEarlier, onSetTuneSkill, onRemoveCustom }) {
  const today = todayStr();
  const isActive = active.includes(tune.id);
  const planned = !isActive && upNext.includes(tune.id);
  const stage = isActive ? tuneStage(srs, tune.id, skills, today, rules) : planned ? 'next' : null;
  const ready = stage === 'repertoire';
  const learned = isActive && stage !== 'learning' ? learnedOn(srs, tune.id, skills, rules) : null;
  const played = isActive ? lastPlayed(srs, tune.id, skills) : null;
  const counted = new Set(tuneSkills(skills, tune.id).map(s => s.id));
  const [confirmDrop, setConfirmDrop] = useState(false);
  const [askingShaky, setAskingShaky] = useState(null);   // the skill whose Shaky is asking how many days

  const fact = (k, v) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', fontSize: '12px', padding: '3px 0' }}>
      <span style={{ color: '#888' }}>{k}</span>
      <span style={{ color: '#ddd', textAlign: 'right' }}>{v}</span>
    </div>
  );

  return (
    <div style={{ padding: '14px', maxWidth: '640px', margin: '0 auto' }}>
      <button onClick={onBack} style={{ ...btn(false), marginBottom: '12px' }}>← All tunes</button>

      <div style={{ ...panel, marginBottom: '12px', borderColor: ready ? ACCENT + '66' : '#2a2840' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
          <div style={{ fontSize: '18px', fontWeight: 900, color: '#fff', fontFamily: 'var(--font-heading)' }}>{tune.title}</div>
          <StageBadge stage={stage} />
        </div>
        <div style={{ fontSize: '12px', color: '#888', marginTop: '2px' }}>{tune.composer}</div>
        {isActive && (
          <div style={{ fontSize: '11.5px', marginTop: '4px', lineHeight: 1.5 }}>
            {learned && (
              <span style={{ color: ACCENT }}>
                {learned.on ? `Learned ${dayLabel(learned.on, today).replace(/^(Today|Yesterday)$/, s => s.toLowerCase())}` : 'Learned before the history was kept'}
                {' · '}
              </span>
            )}
            <span style={{ color: '#999' }}>{played ? `Last played ${agoLabel(played, today)}` : 'Not played yet'}</span>
          </div>
        )}
        <div style={{ marginTop: '10px', borderTop: '1px solid #1a1928', paddingTop: '8px' }}>
          {fact('Usual key', tune.key === 'modal' ? 'modal — no single key' : tune.key)}
          {fact('Form', `${tune.form === 'through' ? 'through-composed' : tune.form}${tune.sections ? ` (${tune.sections.join('-')})` : ''} · ${tune.bars} bars`)}
          {fact('Feel', tune.feel)}
          {fact('Tempo', `${tune.tempoLo}–${tune.tempoHi} bpm`)}
        </div>
        {tune.why && <div style={{ fontSize: '12px', color: '#bbb', marginTop: '10px', lineHeight: 1.6, fontStyle: 'italic' }}>{tune.why}</div>}
      </div>

      {/* Two panels rather than one: the facts are why the tune is interesting,
          the guitar notes are what to do about it on this instrument. Mixing
          them would bury the practical half under the trivia. */}
      {tune.facts?.length > 0 && (
        <div style={{ ...panel, marginBottom: '12px' }}>
          <div style={labelCss}>Worth knowing</div>
          <ul style={{ margin: 0, paddingLeft: '17px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {tune.facts.map((f, i) => (
              <li key={i} style={{ fontSize: '12.5px', color: '#c8c6da', lineHeight: 1.65 }}>{f}</li>
            ))}
          </ul>
        </div>
      )}

      {tune.guitar?.length > 0 && (
        <div style={{ ...panel, marginBottom: '12px', borderColor: ACCENT + '33' }}>
          <div style={{ ...labelCss, color: ACCENT }}>On guitar</div>
          <ul style={{ margin: 0, paddingLeft: '17px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {tune.guitar.map((g, i) => (
              <li key={i} style={{ fontSize: '12.5px', color: '#c8c6da', lineHeight: 1.65 }}>{g}</li>
            ))}
          </ul>
        </div>
      )}

      {!isActive ? (
        <div style={{ ...panel, marginBottom: '12px', textAlign: 'center' }}>
          <div style={{ fontSize: '13px', color: '#bbb', marginBottom: '10px', lineHeight: 1.6 }}>
            Taking this on creates its four review cards. Nothing is scheduled until you do.
          </div>
          <button onClick={() => onActivate(tune.id)} style={{ ...btn(true), width: '100%', padding: '12px' }}>Start learning this</button>
          {/* Planning, not practice: a list of what to learn next, so growing
              the repertoire has a direction. Starting the tune takes it off. */}
          <button onClick={() => onToggleNext(tune.id)}
            style={{ ...btn(planned, UP_NEXT.colour), width: '100%', marginTop: '8px', minHeight: '40px', color: planned ? '#ddd' : '#999' }}>
            {planned ? '✓ On your Up next list — remove' : '+ Add to Up next'}
          </button>
        </div>
      ) : (
        <div style={{ ...panel, marginBottom: '12px' }}>
          <div style={labelCss}>Skills</div>
          <div style={{ fontSize: '11px', color: '#888', lineHeight: 1.55, marginBottom: '9px' }}>
            Switch off any you don't need for this tune — the head of a vocal tune you only comp on, say.
            It stops coming up and stops counting toward learned; its answers are kept, so switching it back on restores it.
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {skills.map(s => {
              const id = cardId(tune.id, s.id);
              const card = srs[id];
              const solid = isSkillSolid(card);
              const on = counted.has(s.id);
              const last = on && counted.size === 1;   // at least one always stays on
              const toggle = (
                <button role="switch" aria-checked={on} aria-label={`${s.label} counts for this tune`} disabled={last}
                  onClick={() => onSetTuneSkill(tune.id, s.id, !on)}
                  title={last ? 'At least one skill stays on' : undefined}
                  style={{ ...btn(on), minHeight: '36px', minWidth: '52px', padding: '4px 10px', opacity: last ? 0.45 : 1, cursor: last ? 'default' : 'pointer' }}>
                  {on ? 'On' : 'Off'}
                </button>
              );
              if (!on) {
                return (
                  <div key={s.id} style={{ background: '#0f0e17', border: '1px dashed #2a2840', borderRadius: '9px', padding: '9px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ color: '#444', fontSize: '14px' }}>–</span>
                      <span style={{ fontSize: '13px', fontWeight: 700, color: '#777', flex: 1 }}>{s.label}</span>
                      {toggle}
                    </div>
                    <div style={{ fontSize: '11px', color: '#666', marginTop: '4px', lineHeight: 1.5 }}>Not counted for this tune.</div>
                  </div>
                );
              }
              // Answered today: the chosen button stays lit and a line says it
              // was saved. Tapping again does not grade twice — another button
              // changes today's answer instead (lib/srs.js gradeCard).
              const done = gradedToday(card, today);
              const chosen = done ? lastGrade(card) : null;
              const pick = g => chosen === g
                ? { ...btn(true, GRADE_UI[g].color), ...answerBtnInner, flex: 1, minHeight: '50px', fontSize: '13px', background: GRADE_UI[g].color, color: GRADE_UI[g].ink, borderColor: GRADE_UI[g].color, fontWeight: 800 }
                : { ...btn(false, GRADE_UI[g].color), ...answerBtnInner, flex: 1, minHeight: '50px', fontSize: '13px', color: GRADE_UI[g].text, borderColor: GRADE_UI[g].color + '44' };
              return (
                <div key={s.id} style={{ background: '#0f0e17', border: `1px solid ${solid ? ACCENT + '55' : '#2a2840'}`, borderRadius: '9px', padding: '9px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ color: solid ? ACCENT : '#555', fontSize: '14px' }}>{solid ? '●' : '○'}</span>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: '#fff', flex: 1 }}>{s.label}</span>
                    <span style={{ fontSize: '10px', color: '#888', fontFamily: 'var(--font-mono)' }}>{relativeDay(card?.nextDue, today)}</span>
                    {toggle}
                  </div>
                  <div style={{ fontSize: '11px', color: '#888', margin: '4px 0 7px', lineHeight: 1.5 }}>{s.blurb}</div>
                  {askingShaky === s.id ? (
                    <ShakyPicker rules={rules}
                      selected={chosen === 'shaky' ? historyOf(card).hist.find(e => e.d === today)?.days ?? null : null}
                      onPick={n => { setAskingShaky(null); onGrade(id, 'shaky', n); }} onCancel={() => setAskingShaky(null)} />
                  ) : (
                  <div style={{ display: 'flex', gap: '6px' }}>
                    {GRADES.map(g => (
                      <button key={g} onClick={() => (g === 'shaky' ? setAskingShaky(s.id) : onGrade(id, g))} aria-pressed={chosen === g} style={pick(g)}>
                        <AnswerLabel label={chosen === g ? `✓ ${GRADE_UI[g].label}` : GRADE_UI[g].label}
                          when={g === 'shaky' ? (chosen === 'shaky' ? relativeDay(card.nextDue, today) : 'you pick') : relativeDay(previewAnswer(card, g, today, rules).nextDue, today)} />
                      </button>
                    ))}
                  </div>
                  )}
                  {done && askingShaky !== s.id && (
                    <div key={chosen} className="st-pop" role="status" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '7px', fontSize: '11px', color: '#aaa', lineHeight: 1.5 }}>
                      <span style={{ flex: 1 }}>
                        <b style={{ color: GRADE_UI[chosen].text }}>Saved for today</b> — next review {relativeDay(card.nextDue, today)}. Tap another button to change it.
                      </span>
                      <button onClick={() => onUngrade(id)} style={{ ...btn(false), minHeight: '40px', padding: '6px 12px', color: '#bbb' }}>Undo</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {isActive && <AnswerHistory tune={tune} srs={srs} skills={skills} today={today} rules={rules} onEdit={onEditAnswer} onDelete={onDeleteAnswer} onClearEarlier={onClearEarlier} />}

      <div style={{ ...panel, marginBottom: '12px' }}>
        <TextArea label="Notes" value={notes[tune.id] || ''} onChange={v => onSetNote(tune.id, v)}
          rows={5}
          placeholder={'Which recording, which iReal Pro or forScore chart, a fingering, the intro, what went wrong last time.'} />
      </div>

      {isActive && (
        <div style={{ ...panel }}>
          {confirmDrop ? (
            <div style={{ display: 'flex', gap: '8px' }}>
              <button onClick={() => { onDeactivate(tune.id); setConfirmDrop(false); onBack(); }} style={{ ...btn(true, '#ff6363'), flex: 1 }}>Drop it — loses the schedule and history</button>
              <button onClick={() => setConfirmDrop(false)} style={btn(false)}>Cancel</button>
            </div>
          ) : (
            <button onClick={() => setConfirmDrop(true)} style={{ ...btn(false, '#ff6363'), width: '100%', color: '#ff8f8f', borderColor: '#ff636333' }}>
              Drop from repertoire
            </button>
          )}
          {tune.custom && !confirmDrop && (
            <button onClick={() => { onRemoveCustom(tune.id); onBack(); }} style={{ ...btn(false), width: '100%', marginTop: '8px', color: '#888' }}>
              Delete this tune entirely
            </button>
          )}
          <div style={{ fontSize: '10px', color: '#666', marginTop: '8px' }}>Your notes are kept either way.</div>
        </div>
      )}
    </div>
  );
}
