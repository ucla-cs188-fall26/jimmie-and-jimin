import { useState } from 'react';
import { api } from '../services/api.js';

export function describeRange(range, timeZone) {
  const start = new Date(range.start);
  const end = new Date(range.end);

  const date = new Intl.DateTimeFormat('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone,
  }).format(start);

  const clock = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric', minute: '2-digit', timeZone,
  });

  return { date, time: `${clock.format(start)} – ${clock.format(end)}` };
}

// Shows the locked-in time. The organizer can unlock it to pick another.
export default function FinalTime({
  token,
  event,
  isOrganizer,
  onChanged,
  changing = false,
  onStartChange,
  onCancelChange,
  title,
  disabled = false,
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const chosen = event.finalTime;

  if (!chosen) {
    return (
      <section className="panel final-time pending">
        {title ? <h3 className="scheduling-title">{title}</h3> : <span className="eyebrow">FINAL TIME</span>}
        <p>
          {isOrganizer
            ? 'Once you confirm a suggested time, it will appear here.'
            : 'The organizer hasn’t picked a final time yet.'}
        </p>
      </section>
    );
  }

  const label = describeRange(chosen, event.timeZone);

  async function unlock() {
    setBusy(true);
    setError('');

    try {
      await api.clearFinalTime(token);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel final-time" aria-label="Final time">
      {title ? (
        <>
          <h3 className="scheduling-title">{changing ? 'Current final time' : '✓ Time confirmed'}</h3>
          <p className="scheduling-date">{label.date}</p>
        </>
      ) : (
        <>
          <span className="eyebrow">✓ FINAL TIME</span>
          <h2>{label.date}</h2>
        </>
      )}
      <p className="best-time-clock">
        <time dateTime={chosen.start}>{label.time}</time>
        {' '}({event.timeZone})
      </p>

      {error && <p className="error" role="alert">{error}</p>}

      {isOrganizer && !changing && (
        <button
          type="button"
          className="secondary"
          onClick={onStartChange}
        >
          Change time
        </button>
      )}

      {isOrganizer && changing && (
        <>
          <p className="small">
            Pick a new time from the suggestions. This time stays
            locked in until you pick another one.
          </p>
          <div className="button-row">
            <button
              type="button"
              className="secondary"
              onClick={onCancelChange}
              disabled={busy || disabled}
            >
              Keep this time
            </button>
            <button
              type="button"
              className="text-button"
              onClick={unlock}
              disabled={busy || disabled}
            >
              {busy ? 'Clearing…' : 'Clear final time'}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
