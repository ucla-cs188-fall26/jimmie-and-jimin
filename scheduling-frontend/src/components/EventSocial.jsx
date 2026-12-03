import { useState } from 'react';

import EventChat from './EventChat.jsx';
import EventRsvps from './EventRsvps.jsx';

export default function EventSocial({ token, userId }) {
  const [participants, setParticipants] = useState(null);

  return (
    <>
      {userId && (
        <EventRsvps
          token={token}
          participants={participants}
          setParticipants={setParticipants}
        />
      )}
      <EventChat token={token} userId={userId} participants={participants} />
    </>
  );
}
