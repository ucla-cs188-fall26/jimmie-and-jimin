import { useEffect, useState } from 'react';
import { api } from '../services/api.js';
import { clockLabel, durationLabel } from './ScheduleEditor.jsx';

function displaySlot(slot, timeZone) {
  const date = new Intl.DateTimeFormat('en-US', {
    weekday: 'long', month: 'short', day: 'numeric', year: 'numeric', timeZone,
  }).format(new Date(slot.start));
  const clock = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric', minute: '2-digit', timeZone,
  });
  return { date, time: `${clock.format(new Date(slot.start))} – ${clock.format(new Date(slot.end))}` };
}

export default function BestTimes({
  token,
  refreshKey,
  finalTime,
  title,
  schedule,
  selecting,
  picking,
  onSelect,
  onBack,
}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setError('');
    setData(null);
    api.getSuggestions(token)
      .then((result) => { if (!ignore) setData(result); })
      .catch((err) => { if (!ignore) setError(err.message); })
      .finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, [token, refreshKey, retry, schedule]);

  return (
    <section className="panel best-times" aria-labelledby="best-times-title">
      <h3 className="scheduling-title" id="best-times-title" tabIndex={-1}>{title}</h3>
      <p>{selecting ? 'Compare who can attend, then review the time you want.' : 'Compare who can attend, then confirm the time that works best.'}</p>
      {loading ? <p role="status">Finding your group’s best times…</p> : error ? (
        <div className="error" role="alert">
          {error}{' '}
          <button type="button" className="text-button" onClick={() => setRetry((n) => n + 1)}>Retry</button>
        </div>
      ) : data && (
        <>
          <div className="best-times-summary">
            <span><strong>{data.sharedCount} of {data.joinedCount}</strong> shared availability</span>
            <span>{durationLabel(data.durationMinutes)} · {clockLabel(data.searchStart)}–{clockLabel(data.searchEnd)}{data.days === 'any' ? '' : ` · ${data.days}`}</span>
            <span>{data.timeZone.replaceAll('_', ' ')}</span>
          </div>
          {data.slots.length ? (
            <ol className="best-times-list">
              {data.slots.map((slot, index) => {
                const label = displaySlot(slot, data.timeZone);
                return (
                  <li key={slot.start} className="best-time-card">
                    <div className="best-time-heading">
                      {index === 0 && <span className="badge">Best match</span>}
                      <strong>{slot.availableCount} of {data.joinedCount} can attend</strong>
                    </div>
                    <h4>{label.date}</h4>
                    <p className="best-time-clock"><time dateTime={slot.start}>{label.time}</time></p>
                    <details className="best-times-attendees">
                      <summary>See who can attend</summary>
                      {slot.availableNames.length > 0 && <p><strong>Available:</strong> {slot.availableNames.join(', ')}</p>}
                      {slot.unavailableNames.length > 0 && <p><strong>Unavailable:</strong> {slot.unavailableNames.join(', ')}</p>}
                      {slot.tightCount > 0 && <p>Tight for {slot.tightCount} {slot.tightCount === 1 ? 'person' : 'people'}.</p>}
                    </details>
                    <div className="best-time-action">
                      {finalTime && new Date(finalTime.start).getTime() === new Date(slot.start).getTime() ? (
                        <span className="badge">Current final time</span>
                      ) : (
                        <button
                          type="button"
                          className={index === 0 ? undefined : 'secondary'}
                          onClick={() => onSelect(slot)}
                          disabled={Boolean(picking)}
                        >
                          {picking === slot.start
                            ? 'Saving…'
                            : selecting ? 'Review this time' : finalTime ? 'Switch to this time' : 'Confirm this time'}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : (
            <div className="notice">
              {data.sharedCount === 0
                ? 'Share the invite and ask participants to submit availability to see suggestions.'
                : 'No upcoming options match what people shared. Times that have already passed are skipped, so add availability on a future date.'}
            </div>
          )}
          {data.unknownNames.length > 0 && (
            <p className="notice"><strong>Still waiting:</strong> {data.unknownNames.join(', ')}. Their availability is unknown.</p>
          )}
          <details className="best-times-attendees best-times-rules">
            <summary>How these times are ranked</summary>
            <p>Gather ranks times by who can attend, then by how much room people have around their other plans, then by the earliest time. People who haven’t shared are counted as unknown.</p>
          </details>
        </>
      )}
      {onBack && (
        <div className="button-row scheduling-actions">
          <button type="button" className="secondary" onClick={onBack}>Back to time range</button>
        </div>
      )}
    </section>
  );
}
