import { useEffect, useState } from 'react';
import { api } from '../services/api.js';

const OPTIONS = [
  { status: 'interested', label: 'Interested' },
  { status: 'going', label: 'Going' },
  { status: 'not-going', label: 'Not going' },
];

export function RsvpDot({ status, announce = false }) {
  const option = OPTIONS.find((item) => item.status === status);
  const label = option?.label || 'No response';
  return (
    <span
      className={`rsvp-dot rsvp-${option?.status || 'pending'}`}
      role={announce ? 'img' : undefined}
      aria-label={announce ? `RSVP: ${label}` : undefined}
      aria-hidden={announce ? undefined : true}
      title={announce ? label : undefined}
    />
  );
}

export default function EventRsvps({ token, participants, setParticipants }) {
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (saving) return;

    const controller = new AbortController();
    let nextCheck;

    async function load() {
      try {
        const data = await api.getRsvps(token, controller.signal);
        if (controller.signal.aborted) return;
        setParticipants(data.participants);
        setLoadError('');
      } catch (err) {
        if (controller.signal.aborted) return;
        if ([401, 403, 404].includes(err.status)) {
          setParticipants(null);
          setLoadError(err.message);
          return;
        }
        setLoadError(err.message);
      }
      nextCheck = window.setTimeout(load, 4000);
    }

    load();
    return () => {
      controller.abort();
      window.clearTimeout(nextCheck);
    };
  }, [saving, setParticipants, token]);

  async function save(status) {
    setSaving(true);
    setSaveError('');
    try {
      const result = await api.setRsvp(token, status);
      setParticipants((current) => current?.map((person) => (
        person.isYou ? { ...person, status: result.status } : person
      )));
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const ownStatus = participants?.find((person) => person.isYou)?.status;

  return (
    <section className="panel event-rsvps" aria-labelledby="event-rsvp-title">
      <h2 id="event-rsvp-title">Who's coming?</h2>
      {loadError && <p role="status">{loadError}</p>}
      {participants ? (
        <>
          <div className="button-row" role="group" aria-label="Your RSVP">
            {OPTIONS.map(({ status, label }) => (
              <button
                key={status}
                type="button"
                className={ownStatus === status ? '' : 'secondary'}
                aria-pressed={ownStatus === status}
                disabled={saving}
                onClick={() => save(status)}
              >
                {label}
              </button>
            ))}
          </div>
          {saveError && <p className="error" role="alert">{saveError}</p>}
          <ul className="rsvp-list" aria-label="Event attendees">
            {participants.map((person) => {
              const status = OPTIONS.find((option) => option.status === person.status);
              return (
                <li key={person.id}>
                  <RsvpDot status={person.status} />
                  <span>
                    <strong>{person.name}</strong>
                    {person.isYou && ' (you)'}
                    {person.isOrganizer && <small> Organizer</small>}
                  </span>
                  <span className="rsvp-label">{status?.label || 'No response'}</span>
                </li>
              );
            })}
          </ul>
        </>
      ) : !loadError && <p role="status">Loading RSVPs…</p>}
    </section>
  );
}
