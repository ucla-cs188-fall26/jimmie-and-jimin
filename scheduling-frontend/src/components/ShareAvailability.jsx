import { useEffect, useState } from 'react';

import { api } from '../services/api.js';
import AvailabilityForm from './AvailabilityForm.jsx';
import CalendarSync, { hasPendingSync } from './CalendarSync.jsx';

// How someone shares when they're free: sync Google Calendar (the default)
// or type times in by hand. They can switch back and forth; whichever they
// save last replaces the other.
export default function ShareAvailability({ token, event, defaultName, onShared }) {
  const [mode, setMode] = useState(null); // null while checking
  const [hasTypedTimes, setHasTypedTimes] = useState(false);

  useEffect(() => {
    let ignore = false;

    api.getAvailability(token)
      .then((data) => {
        if (ignore) return;
        const typed = Boolean(data.sharedAt);
        setHasTypedTimes(typed);
        // Coming back from Google means they chose the calendar.
        setMode(typed && !hasPendingSync(token) ? 'manual' : 'calendar');
      })
      .catch(() => {
        if (!ignore) setMode('calendar');
      });

    return () => {
      ignore = true;
    };
  }, [token]);

  if (mode === null) return null;

  if (mode === 'manual') {
    return (
      <AvailabilityForm
        token={token}
        event={event}
        defaultName={defaultName}
        onUseCalendar={() => setMode('calendar')}
        onSaved={() => {
          setHasTypedTimes(true);
          onShared('Your free times were saved.');
        }}
      />
    );
  }

  return (
    <CalendarSync
      token={token}
      defaultName={defaultName}
      hasTypedTimes={hasTypedTimes}
      onUseManual={() => setMode('manual')}
      onSynced={() => {
        setHasTypedTimes(false);
        onShared();
      }}
    />
  );
}
