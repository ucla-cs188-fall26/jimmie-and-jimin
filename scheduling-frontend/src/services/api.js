export const USE_MOCKS = false;

async function request(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();

  const headers = {
    ...options.headers,
  };

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrfResponse = await fetch('/api/csrf', {
      credentials: 'same-origin',
    });

    if (!csrfResponse.ok) {
      throw new Error('Could not get a security token.');
    }

    const { csrfToken } = await csrfResponse.json();

    headers['X-CSRFToken'] = csrfToken;
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(path, {
    ...options,
    method,
    headers,
    credentials: 'same-origin',
  });

  const data = await response.json().catch(() => {
    throw new Error(
      'Unexpected server response. Check the Django terminal.'
    );
  });

  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }

  return data;
}

function invitePath(token) {
  return `/api/invites/${encodeURIComponent(token)}`;
}

function chatPath(token, recipientId) {
  const group = `${invitePath(token)}/chat`;
  return recipientId ? `${group}/direct/${encodeURIComponent(recipientId)}` : group;
}

export const api = {
  listEvents() {
    return request('/api/events');
  },

  listJoinedEvents() {
    return request('/api/events/joined');
  },

  getEventTypes() {
    return request('/api/event-types');
  },

  guessEventType(name, description) {
    return request('/api/event-types/guess', {
      method: 'POST',
      body: JSON.stringify({ name, description }),
    });
  },

  updateSchedule(token, schedule) {
    return request(`${invitePath(token)}/schedule`, {
      method: 'PUT',
      body: JSON.stringify({ schedule }),
    });
  },

  createEvent(fields) {
    return request('/api/events', {
      method: 'POST',
      body: JSON.stringify(fields),
    });
  },

  deleteEvent(eventId) {
    return request(`/api/events/${encodeURIComponent(eventId)}`, {
      method: 'DELETE',
    });
  },

  getInvite(token) {
    return request(invitePath(token));
  },

  getDashboard(token) {
    return request(`${invitePath(token)}/dashboard`);
  },

  getSuggestions(token) {
    return request(`${invitePath(token)}/suggestions`);
  },

  setFinalTime(token, start, end) {
    return request(`${invitePath(token)}/final`, {
      method: 'PUT',
      body: JSON.stringify({ start, end }),
    });
  },

  clearFinalTime(token) {
    return request(`${invitePath(token)}/final`, { method: 'DELETE' });
  },

  getSlots(token) {
    return request(`${invitePath(token)}/slots`);
  },

  joinEvent(token, name) {
    return request(`${invitePath(token)}/join`, {
      method: 'PUT',
      body: JSON.stringify({ name }),
    });
  },

  getRsvps(token, signal) {
    return request(`${invitePath(token)}/rsvps`, { signal });
  },

  setRsvp(token, status) {
    return request(`${invitePath(token)}/rsvps`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
  },

  getMembership(token, signal) {
    return request(`${invitePath(token)}/membership`, { signal });
  },

  leaveEvent(token) {
    return request(`${invitePath(token)}/membership`, { method: 'DELETE' });
  },

  getAvailability(token) {
    return request(`${invitePath(token)}/availability`);
  },

  // name: only needed when joining; you're added only if this saves.
  saveAvailability(token, available, name) {
    return request(`${invitePath(token)}/availability`, {
      method: 'PUT',
      body: JSON.stringify(name ? { available, name } : { available }),
    });
  },

  getAuthConfig() {
    return request('/api/auth/config');
  },

  googleLogin(credential) {
    return request('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential }),
    });
  },

  calendarStatus() {
    return request('/api/calendar/status');
  },

  calendarDisconnect() {
    return request('/api/calendar/disconnect', { method: 'POST' });
  },

  calendarEvents(timeMin, timeMax) {
    const query = new URLSearchParams({ timeMin, timeMax });
    return request(`/api/calendar/events?${query}`);
  },

  // name: only needed when joining; you're added only if the sync works.
  syncBusy(token, name) {
    return request(`${invitePath(token)}/busy`, {
      method: 'POST',
      body: JSON.stringify(name ? { name } : {}),
    });
  },

  getChat(token, signal, recipientId) {
    return request(chatPath(token, recipientId), { signal });
  },

  sendChatMessage(token, text, recipientId) {
    return request(chatPath(token, recipientId), {
      method: 'POST',
      body: JSON.stringify({ text }),
    });
  },

  getGroupCalendar(token) {
    return request(`${invitePath(token)}/group-calendar`);
  },

  async connectCalendar() {
    throw new Error(
      'Google connection is not enabled. Use manual availability.'
    );
  },

  async shareAvailability() {
    throw new Error(
      'Use the manual availability form to share your times.'
    );
  },
};