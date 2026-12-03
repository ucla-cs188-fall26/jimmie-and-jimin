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
export default function EventSchedulePanel({ token, event, onSaved }) {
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
      await api.updateSchedule(token, draft);
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel schedule-panel" style={{ marginBottom: 24 }}>
      <span className="eyebrow">WHEN COULD IT HAPPEN?</span>
      <p className="small">
        Suggested times only look inside these hours, in {event.timeZone}.
      </p>

      {presets.length > 0 && (
        <ScheduleEditor
          presets={presets}
          schedule={draft}
          onChange={setDraft}
          disabled={busy}
        />
      )}

      {error && <p className="error" role="alert">{error}</p>}

      {changed && (
        <div className="button-row">
          <button
            type="button"
            onClick={save}
            disabled={busy || Boolean(scheduleProblem(draft))}
          >
            {busy ? 'Saving…' : 'Save and update suggestions'}
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => setDraft(saved)}
            disabled={busy}
          >
            Cancel
          </button>
        </div>
      )}
    </section>
  );
}
