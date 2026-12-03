import { useEffect, useState } from 'react';
import { api } from '../services/api.js';

export default function LeaveEventButton({ token, eventName, onLeft }) {
  const [canLeave, setCanLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    api.getMembership(token, controller.signal)
      .then(({ canLeave }) => {
        if (!controller.signal.aborted) setCanLeave(canLeave);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });

    return () => controller.abort();
  }, [token, retry]);

  async function leave() {
    if (!window.confirm(
      `Leave “${eventName}”? Your shared availability will be removed and you’ll lose access to the group chat.`
    )) return;

    setLeaving(true);
    setError('');
    try {
      await api.leaveEvent(token);
      onLeft();
    } catch (err) {
      setError(err.message);
    } finally {
      setLeaving(false);
    }
  }

  if (!canLeave && !error) return null;

  return (
    <div>
      {canLeave && (
        <button type="button" className="danger" onClick={leave} disabled={leaving}>
          {leaving ? 'Leaving…' : 'Leave event'}
        </button>
      )}
      {error && (
        <p className="error" role="alert">
          {error}{' '}
          {!canLeave && (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setError('');
                setRetry((value) => value + 1);
              }}
            >
              Retry
            </button>
          )}
        </p>
      )}
    </div>
  );
}
