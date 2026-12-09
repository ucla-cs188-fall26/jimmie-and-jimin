import { useLayoutEffect, useRef, useState } from 'react';

import BestTimes from './BestTimes.jsx';
import EventSchedulePanel from './EventSchedulePanel.jsx';
import FinalTime, { describeRange } from './FinalTime.jsx';
import { api } from '../services/api.js';

const STEPS = ['Set time range', 'Choose a time', 'Confirm'];

export default function OrganizerScheduling({
  token,
  event,
  refreshKey,
  changing,
  onChangingChange,
  onScheduleSaved,
  onChanged,
}) {
  const [step, setStep] = useState(1);
  const [selected, setSelected] = useState(null);
  const [saving, setSaving] = useState(false);
  const [pickError, setPickError] = useState('');
  const stepContent = useRef(null);
  const moveFocus = useRef(false);

  const confirmed = Boolean(event.finalTime) && !changing;

  useLayoutEffect(() => {
    if (moveFocus.current) {
      moveFocus.current = false;
      stepContent.current?.querySelector('h3')?.focus();
    }
  }, [step]);

  function goToStep(nextStep) {
    moveFocus.current = true;
    setPickError('');
    setStep(nextStep);
  }

  function stopChanging() {
    onChangingChange(false);
    setStep(1);
    setSelected(null);
    setPickError('');
  }

  function finishChange() {
    stopChanging();
    onChanged();
  }

  async function confirmTime() {
    setSaving(true);
    setPickError('');

    try {
      await api.setFinalTime(token, selected.start, selected.end);
      finishChange();
    } catch (err) {
      setPickError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const reviewedTime = selected && describeRange(selected, event.timeZone);

  return (
    <section className="organizer-scheduling" aria-labelledby="organizer-scheduling-title">
      <div className="panel scheduling-toolbar">
        <h2 id="organizer-scheduling-title">Schedule event</h2>
        <p>{confirmed ? 'Your event has a confirmed time.' : 'Find a time that works for your group.'}</p>
      </div>

      {(confirmed || changing) && (
        <FinalTime
          token={token}
          event={event}
          isOrganizer
          changing={changing}
          disabled={saving}
          onStartChange={() => {
            goToStep(2);
            onChangingChange(true);
          }}
          onCancelChange={stopChanging}
          onChanged={finishChange}
        />
      )}

      {!confirmed && (
        <>
          <ol className="scheduling-progress" aria-label="Scheduling progress">
            {STEPS.map((label, index) => (
              <li key={label} aria-current={step === index + 1 ? 'step' : undefined}>
                <span aria-hidden="true">{step > index + 1 ? '✓' : index + 1}</span>
                {label}
              </li>
            ))}
          </ol>

          <div hidden={step !== 1} ref={step === 1 ? stepContent : null}>
            <EventSchedulePanel
              key={refreshKey}
              token={token}
              event={event}
              onSaved={onScheduleSaved}
              onNext={() => goToStep(2)}
            />
          </div>

          <div hidden={step !== 2} ref={step === 2 ? stepContent : null}>
            <BestTimes
              token={token}
              refreshKey={refreshKey}
              finalTime={event.finalTime}
              schedule={event.schedule}
              onSelect={(slot) => {
                setSelected(slot);
                goToStep(3);
              }}
              onBack={() => goToStep(1)}
            />
          </div>

          {step === 3 && (
            <section className="panel scheduling-review" ref={stepContent}>
              <h3 className="scheduling-title" tabIndex={-1}>Confirm event time</h3>
              <p>Once you confirm, everyone with the invite can see this time.</p>
              <div className="scheduling-selection">
                <strong>{reviewedTime.date}</strong>
                <span>{reviewedTime.time} · {event.timeZone.replaceAll('_', ' ')}</span>
              </div>
              {pickError && <p className="error" role="alert">{pickError}</p>}
              <div className="button-row scheduling-actions">
                <button
                  type="button"
                  className="secondary"
                  disabled={saving}
                  onClick={() => goToStep(2)}
                >
                  Back to suggested times
                </button>
                <button type="button" disabled={saving} onClick={confirmTime}>
                  {saving ? 'Saving…' : 'Confirm time'}
                </button>
              </div>
            </section>
          )}
        </>
      )}
    </section>
  );
}
