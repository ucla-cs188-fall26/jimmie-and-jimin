import { useEffect, useState } from 'react';

import {
  startCalendarConnect,
  takeCalendarResult,
} from '../lib/calendarConnect.js';
import { api } from '../services/api.js';

// Remembers "sync as soon as I'm back from Google" across the redirect.
const PENDING_KEY = 'gather.syncAfterConnect';

// The name is kept too: you only join once the sync works, after Google.
function remember(token, name) {
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify({ token, name }));
  } catch { /* optional */ }
}

// True while we're waiting to sync this event after Google (not consumed).
export function hasPendingSync(token) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(PENDING_KEY) || 'null');
    return Boolean(saved && saved.token === token);
  } catch {
    return false;
  }
}

// The saved name if we were waiting to sync this event, else null.
function takePending(token) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(PENDING_KEY) || 'null');
    sessionStorage.removeItem(PENDING_KEY);
    return saved && saved.token === token ? saved : null;
  } catch {
    return null;
  }
}

// Lets someone in the event share when they're busy, straight from Google
// Calendar. Only busy times are shared, never what the events are.
export default function CalendarSync({
  token,
  defaultName = '',
  onSynced,
  hasTypedTimes = false,
  onUseManual,
}) {
  const [name, setName] = useState('');
  const [joined, setJoined] = useState(false);
  const [connected, setConnected] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // joinName: sent only when joining; the server adds you if this works.
  async function runSync(joinName) {
    setBusy(true);
    setError('');
    try {
      const result = await api.syncBusy(token, joinName);
      setJoined(true);
      const count = result.busy.length;
      onSynced?.(`Google Calendar synced. Shared ${count} busy ${count === 1 ? 'block' : 'blocks'}.`);
    } catch (err) {
      setError(err.message);
      if (/Reconnect|Connect your Google/.test(err.message)) {
        setConnected(false);
      }
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    let ignore = false;
    Promise.all([api.getAvailability(token), api.calendarStatus()])
      .then(([me, status]) => {
        if (ignore) return;
        // The first development-mode effect can be cleaned up before its
        // requests finish. Let the active effect read the one-time result.
        const result = takeCalendarResult();
        setName(me.name || defaultName);
        setJoined(Boolean(me.name));
        setConnected(status.connected);
        setReady(true);

        const pending = takePending(token);

        if (pending && !me.name && pending.name) setName(pending.name);

        if (result && !result.ok) {
          setError(result.message);
        } else if (pending && status.connected) {
          // Just came back from Google: join and sync in one step.
          runSync(me.name ? undefined : pending.name);
        } else if (result?.ok && !status.connected) {
          setError('Google Calendar did not stay connected. Try connecting again.');
        }
      })
      .catch((err) => {
        if (ignore) return;
        const result = takeCalendarResult();
        if (result && !result.ok) takePending(token);
        setError(result && !result.ok ? result.message : err.message);
      });

    return () => {
      ignore = true;
    };
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  // The signed-in user's name can arrive after this panel loads.
  useEffect(() => {
    if (!joined && defaultName) {
      setName((current) => current || defaultName);
    }
  }, [defaultName, joined]);

  async function onClick() {
    const joinName = joined ? undefined : name.trim();

    if (!connected) {
      // Off to Google; we join and sync when they come back.
      setBusy(true);
      remember(token, joinName);
      startCalendarConnect(window.location.hash || '#home');
      return;
    }

    await runSync(joinName);
  }

  return (
    <section className="panel form" style={{ marginBottom: 24 }}>
      <div>
        <span className="eyebrow">USE YOUR GOOGLE CALENDAR</span>
        <h2>Share when you’re busy</h2>
        <p>
          Everyone in this event sees a block that says “{name || 'Your name'}’s
          Busy”. They never see what the event is, only the time.
        </p>
      </div>

      {error && <p className="error" role="alert">{error}</p>}

      {!joined && (
        <label>
          Your display name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            disabled={busy}
          />
        </label>
      )}

      {hasTypedTimes && (
        <p className="small">
          You typed in your free times by hand. Syncing your calendar replaces
          them.
        </p>
      )}

      <button
        type="button"
        onClick={onClick}
        disabled={busy || !ready || (!joined && !name.trim())}
      >
        {busy
          ? 'Working…'
          : !ready
            ? 'Loading…'
            : !connected
              ? joined ? 'Connect and sync my calendar' : 'Join and sync my calendar'
              : joined ? 'Sync my calendar again' : 'Join and sync my calendar'}
      </button>

      {onUseManual && (
        <p className="small switch-method">
          Don’t use Google Calendar?{' '}
          <button type="button" className="text-button" onClick={onUseManual}>
            Add the times you’re free by hand
          </button>
        </p>
      )}
    </section>
  );
}
