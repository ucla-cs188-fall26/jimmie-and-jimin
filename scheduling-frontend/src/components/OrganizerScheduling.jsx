import { useLayoutEffect, useRef, useState } from 'react';

import BestTimes from './BestTimes.jsx';
import EventSchedulePanel from './EventSchedulePanel.jsx';
import FinalTime, { describeRange } from './FinalTime.jsx';
import { api } from '../services/api.js';

const STEPS = ['Set time range', 'Choose a time', 'Confirm'];
const LAYOUTS = [
  ['A', 'All steps'],
  ['B', 'Step by step'],
  ['C', 'Suggestions first'],
];

export default function OrganizerScheduling({
  token,
  event,
  refreshKey,
  layout,
  onLayoutChange,
  changing,
  onChangingChange,
  onScheduleSaved,
  onChanged,
}) {
  const [step, setStep] = useState(1);
  const [showPreferences, setShowPreferences] = useState(false);
  const [selected, setSelected] = useState(null);
  const [picking, setPicking] = useState('');
  const [pickError, setPickError] = useState('');
  const stepContent = useRef(null);
  const moveFocus = useRef(false);

  const guided = layout === 'B';
  const suggestionsFirst = layout === 'C';
  const confirmed = Boolean(event.finalTime) && !changing;
  const reviewedTime = selected && describeRange(selected, event.timeZone);

  useLayoutEffect(() => {
    if (guided && moveFocus.current) {
      moveFocus.current = false;
      stepContent.current?.querySelector('h3')?.focus();
    }
  }, [guided, step]);

  function goToStep(nextStep) {
    moveFocus.current = true;
    setStep(nextStep);
  }

  function resetFlow(nextStep = 1) {
    setStep(nextStep);
    setSelected(null);
    setPickError('');
  }

  function switchLayout(nextLayout) {
    if (nextLayout === layout) return;

    resetFlow();
    setShowPreferences(false);
    onLayoutChange(nextLayout);
  }

  function stopChanging() {
    onChangingChange(false);
    resetFlow();
  }

  function finishChange() {
    stopChanging();
    onChanged();
  }

  async function pick(slot) {
    setPicking(slot.start);
    setPickError('');

    try {
      await api.setFinalTime(token, slot.start, slot.end);
      finishChange();
    } catch (err) {
      setPickError(err.message);
    } finally {
      setPicking('');
    }
  }

  function select(slot) {
    if (guided) {
      setSelected(slot);
      goToStep(3);
    } else {
      pick(slot);
    }
  }

  const preferences = (
    <div
      id="organizer-schedule-preferences"
      ref={guided && step === 1 ? stepContent : null}
      hidden={(guided && step !== 1) || (suggestionsFirst && !showPreferences)}
    >
      <EventSchedulePanel
        key={refreshKey}
        token={token}
        event={event}
        title={layout === 'A' ? '1. Set the time range' : 'Set the time range'}
        onSaved={onScheduleSaved}
        startOpen={guided || suggestionsFirst}
        onNext={guided ? () => goToStep(2) : undefined}
      />
    </div>
  );

  const suggestions = (
    <div hidden={guided && step !== 2} ref={guided && step === 2 ? stepContent : null}>
      <BestTimes
        token={token}
        refreshKey={refreshKey}
        finalTime={event.finalTime}
        title={layout === 'A' ? '2. Pick a suggested time' : 'Pick a suggested time'}
        schedule={event.schedule}
        selecting={guided}
        picking={picking}
        onSelect={select}
        onBack={guided ? () => goToStep(1) : undefined}
      />
    </div>
  );

  const finalTime = (
    <FinalTime
      token={token}
      event={event}
      isOrganizer
      title={event.finalTime ? 'Final time' : '3. Final time'}
      changing={changing}
      disabled={Boolean(picking)}
      onStartChange={() => {
        resetFlow(guided ? 2 : 1);
        onChangingChange(true);
      }}
      onCancelChange={stopChanging}
      onChanged={finishChange}
    />
  );

  return (
    <section className={"organizer-scheduling scheduling-layout-" + layout.toLowerCase()} aria-labelledby="organizer-scheduling-title">
      <div className="panel scheduling-toolbar">
        <div>
          <h2 id="organizer-scheduling-title">Schedule event</h2>
          <p>{confirmed ? 'Your event has a confirmed time.' : 'Find a time that works for your group.'}</p>
        </div>
        <div className="button-row scheduling-switcher" role="group" aria-label="Scheduling layout">
          {LAYOUTS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={layout === id}
              disabled={Boolean(picking)}
              onClick={() => switchLayout(id)}
            >
              <span className="scheduling-layout-letter" aria-hidden="true">{id}</span>{label}
            </button>
          ))}
        </div>
      </div>

      {(confirmed || changing) && finalTime}

      {!confirmed && (
        <>
          {guided && (
            <ol className="scheduling-progress" aria-label="Scheduling progress">
              {STEPS.map((label, index) => (
                <li key={label} aria-current={step === index + 1 ? 'step' : undefined}>
                  <span aria-hidden="true">{step > index + 1 ? '✓' : index + 1}</span>
                  {label}
                </li>
              ))}
            </ol>
          )}
          {suggestionsFirst && (
            <button
              type="button"
              className="secondary scheduling-preferences-toggle"
              aria-controls="organizer-schedule-preferences"
              aria-expanded={showPreferences}
              onClick={() => setShowPreferences((open) => !open)}
            >
              {showPreferences ? 'Hide time range settings' : 'Edit time range'}
            </button>
          )}

          {!guided && pickError && <p className="error" role="alert">{pickError}</p>}
          {preferences}
          {suggestions}

          {guided && step === 3 && (
            <section className="panel scheduling-review" ref={stepContent}>
              <h3 className="scheduling-title" tabIndex={-1}>Confirm event time</h3>
              <p>Once you confirm, everyone with the invite can see this time.</p>
              <div className="scheduling-selection">
                <strong>{reviewedTime.date}</strong>
                <span>{reviewedTime.time} · {event.timeZone.replaceAll('_', ' ')}</span>
              </div>
              {pickError && <p className="error" role="alert">{pickError}</p>}
              <div className="button-row scheduling-actions">
                <button type="button" className="secondary" disabled={Boolean(picking)} onClick={() => goToStep(2)}>
                  Back to suggested times
                </button>
                <button type="button" disabled={Boolean(picking)} onClick={() => pick(selected)}>
                  {picking ? 'Saving…' : 'Confirm time'}
                </button>
              </div>
            </section>
          )}

          {layout === 'A' && !changing && finalTime}
        </>
      )}
    </section>
  );
}
