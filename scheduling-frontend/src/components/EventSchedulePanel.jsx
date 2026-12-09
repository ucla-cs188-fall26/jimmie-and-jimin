import { useEffect, useState } from 'react';

import { api } from '../services/api.js';
import ScheduleEditor, { scheduleProblem } from './ScheduleEditor.jsx';

// Events made before event types existed search noon–8 PM for one hour.
const LEGACY = {
  type: 'hangout',
  windowStart: '12:00',
  windowEnd: '20:00',
  durationMinutes: 60,
  days: 'any',
};

function same(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

// Lets the organizer change which hours the suggestions look at.
export default function EventSchedulePanel({
  token,
  event,
  onSaved,
  title,
  onNext,
  startOpen,
}) {
  const saved = event.schedule || LEGACY;

  const [presets, setPresets] = useState([]);
  const [draft, setDraft] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getEventTypes()
      .then((result) => setPresets(result.presets))
      .catch((err) => setError(err.message));
  }, []);

  const changed = !same(draft, saved);

  async function save() {
    setBusy(true);
    setError('');

    try {
      const { schedule } = await api.updateSchedule(token, draft);
      setDraft(schedule);
      onSaved(schedule);
      onNext?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel schedule-panel">
      <h3 className="scheduling-title" tabIndex={-1}>{title}</h3>
      <p>Set the hours and event length Gather should use to find possible times.</p>

      {presets.length > 0 && (
        <ScheduleEditor
          key={String(startOpen)}
          startOpen={startOpen}
          presets={presets}
          schedule={draft}
          onChange={setDraft}
          disabled={busy}
        />
      )}

      {error && <p className="error" role="alert">{error}</p>}

      {changed && (
        <div className="button-row scheduling-actions">
          <button
            type="button"
            onClick={save}
            disabled={busy || Boolean(scheduleProblem(draft))}
          >
            {busy ? 'Saving…' : onNext ? 'Save and see suggested times' : 'Update suggested times'}
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => setDraft(saved)}
            disabled={busy}
          >
            Discard changes
          </button>
        </div>
      )}

      {onNext && !changed && (
        <div className="button-row scheduling-actions">
          <button type="button" onClick={onNext} disabled={busy}>
            See suggested times <span aria-hidden="true">→</span>
          </button>
        </div>
      )}
    </section>
  );
}
