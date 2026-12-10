import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import AccountPanel from './components/AccountPanel.jsx';
import CalendarPanel from './components/CalendarPanel.jsx';
import EventSocial from './components/EventSocial.jsx';
import LeaveEventButton from './components/LeaveEventButton.jsx';
import GroupCalendar from './components/GroupCalendar.jsx';
import ShareAvailability from './components/ShareAvailability.jsx';
import LoginPage from './components/LoginPage.jsx';
import CreateEventForm from './components/CreateEventForm.jsx';
import OrganizerAvailability from './components/OrganizerAvailability.jsx';
import OrganizerScheduling from './components/OrganizerScheduling.jsx';
import FinalTime from './components/FinalTime.jsx';

import { api } from './services/api.js';
import { monthLabel } from './lib/dates.js';

function readRoute() {
  const [page, rawToken] = window.location.hash.slice(1).split('/');

  let token = '';

  try {
    token = decodeURIComponent(rawToken || '');
  } catch {
    // The API will reject invalid invite tokens.
  }

  return {
    page: ['invite', 'dashboard', 'login'].includes(page) ? page : 'home',
    token,
  };
}

function go(page, token) {
  window.location.hash = token
    ? `${page}/${encodeURIComponent(token)}`
    : page;
}

function jumpToSection(id) {
  const section = document.getElementById(id);
  if (!section) return;

  section.focus({ preventScroll: true });
  section.scrollIntoView({ block: 'start' });
}

function SectionMenu({ items, onJump }) {
  return (
    <nav className="page-section-menu" aria-label="On this page">
      <p>On this page</p>
      <ul>
        {items.map(([id, label]) => (
          <li key={id}>
            <button type="button" onClick={() => onJump(id)}>
              {label}
              <span aria-hidden="true">↓</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function PageSection({ id, label, children }) {
  return (
    <section className="page-section" id={id} aria-label={label} tabIndex={-1}>
      {children}
    </section>
  );
}

function EventList({ events, joined }) {
  if (events.length === 0) {
    return (
      <p>
        {joined
          ? 'You haven’t joined any events yet. Open an invite link to join.'
          : 'You haven’t created any events yet.'}
      </p>
    );
  }

  return (
    <div className="event-list">
      {events.map((event) => (
        <button
          type="button"
          key={event.eventId}
          className="event-card"
          onClick={() => go(
            joined ? 'invite' : 'dashboard',
            event.inviteToken
          )}
        >
          <span className="event-icon" aria-hidden="true">
            {joined ? '↗' : '✦'}
          </span>

          <span>
            <strong>{event.name}</strong>
            <small>{monthLabel(event.month)}</small>
            <small>
              {joined
                ? 'View or edit your availability'
                : 'View your organizer dashboard'}
            </small>
          </span>

          <span aria-hidden="true">→</span>
        </button>
      ))}
    </div>
  );
}

export default function App() {
  const [route, setRoute] = useState(readRoute);
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState('organizing');
  const [pendingSection, setPendingSection] = useState(null);

  const [organizedEvents, setOrganizedEvents] = useState([]);
  const [joinedEvents, setJoinedEvents] = useState([]);

  const [event, setEvent] = useState(null);
  const [attendees, setAttendees] = useState([]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [revision, setRevision] = useState(0);
  const [changingTime, setChangingTime] = useState(false);
  const keepMessage = useRef(false);

  function refresh() {
    setRevision((value) => value + 1);
  }

  useEffect(() => {
    function onHashChange() {
      setRoute(readRoute());

      if (keepMessage.current) {
        keepMessage.current = false;
      } else {
        setMessage('');
      }
    }

    window.addEventListener('hashchange', onHashChange);

    return () => {
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  useEffect(() => {
    setChangingTime(false);
    window.scrollTo(0, 0);
  }, [route.page, route.token]);

  useLayoutEffect(() => {
    if (!pendingSection) return;
    jumpToSection(pendingSection);
    setPendingSection(null);
  }, [activeTab, pendingSection]);

  useEffect(() => {
    let ignore = false;

    setLoading(true);
    setError('');
    setOrganizedEvents([]);
    setJoinedEvents([]);
    setEvent(null);
    setAttendees([]);

    async function load() {
      try {
        if (route.page === 'login') {
          return;
        }

        if (route.page === 'home') {
          const [organized, joined] = await Promise.all([
            api.listEvents(),
            api.listJoinedEvents(),
          ]);

          if (!ignore) {
            setOrganizedEvents(organized);
            setJoinedEvents(joined);
          }
        } else {
          const [details, dashboard] = await Promise.all([
            api.getInvite(route.token),

            route.page === 'dashboard'
              ? api.getDashboard(route.token)
              : Promise.resolve(null),
          ]);

          if (!ignore) {
            setEvent(details);
            setAttendees(dashboard?.attendees || []);
          }
        }
      } catch (err) {
        if (!ignore) {
          setError(err.message);
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      ignore = true;
    };
  }, [route.page, route.token, revision, user?.userId]);

  async function createEvent(fields) {
    setBusy(true);
    setError('');
    setMessage('');

    try {
      const created = await api.createEvent(fields);
      go('dashboard', created.inviteToken);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteEvent() {
    const confirmed = window.confirm(
      `Delete “${event.name}”? This also removes everyone’s ` +
      'availability and chat messages. The invite link will stop working. ' +
      'This can’t be undone.'
    );

    if (!confirmed) return;

    setBusy(true);
    setError('');

    try {
      await api.deleteEvent(event.eventId);
      keepMessage.current = true;
      setMessage('Event deleted.');
      go('home');
    } catch (err) {
      keepMessage.current = false;
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const inviteLink =
    `${window.location.origin}/#invite/` +
    encodeURIComponent(route.token);

  async function copyInvite() {
    setError('');

    try {
      await navigator.clipboard.writeText(inviteLink);
      setMessage('Invite link copied.');
    } catch {
      setError(
        'Could not copy automatically. Copy the link from the box.'
      );
    }
  }

  const isHome = route.page === 'home';
  const isOrganizer = route.page === 'dashboard';
  const isJoinedTab = activeTab === 'joined';
  const accountItem = ['account-section', user ? 'Account' : 'Sign in'];
  const homeItems = [
    ['create-event', 'Create event'],
    ['organized-events', 'Organized events'],
    ['joined-events', 'Joined events'],
  ];
  if (user) homeItems.push(['personal-calendar', 'My calendar']);

  const eventItems = [
    ['event-overview', isOrganizer ? 'Event details & invite' : 'Event details'],
    isOrganizer ? ['event-schedule', 'Schedule event'] : ['event-final-time', 'Final time'],
    ['event-availability', 'Share availability'],
    ['event-social', user ? 'RSVPs & chat' : 'Group chat'],
    ['event-calendar', 'Group calendar'],
  ];
  if (isOrganizer) eventItems.push(['attendee-availability', 'Attendee availability']);

  const sectionItems = loading ? [] : isHome ? homeItems : event ? eventItems : [];
  const menuItems = user ? [...sectionItems, accountItem] : [accountItem, ...sectionItems];

  function navigateSection(id) {
    const tab = id === 'joined-events' ? 'joined' : 'organizing';
    const switchesTab = id === 'joined-events' || id === 'organized-events' || id === 'create-event';
    if (isHome && switchesTab && tab !== activeTab) {
      setPendingSection(id);
      setActiveTab(tab);
    } else {
      jumpToSection(id);
    }
  }

  function onAvailabilityShared(text) {
    if (text) setMessage(text);
    refresh();
  }

  // Use the first name as the default when someone joins.
  const firstName = (user?.displayName || '').trim().split(/\s+/)[0] || '';

  const accountSection = (
    <PageSection key="account" id="account-section" label="Your account">
      <AccountPanel onUserChange={setUser} />
    </PageSection>
  );

  return (
    <div className="app">
      <header className="site-header">
        <div className="topbar">
          <a className="brand" href="#home">
            <span className="brand-icon">g</span>
            gather
            <span className="brand-period">.</span>
          </a>
          <a
            className="button my-events-link"
            href="#home"
            aria-current={route.page === 'home' ? 'page' : undefined}
          >
            My events
          </a>
        </div>
      </header>

      <main className={route.page === 'login' ? undefined : 'page-with-section-menu'}>
        {route.page === 'login' ? (
          <LoginPage onSignedIn={() => go('home')} />
        ) : (
          <>
            <SectionMenu items={menuItems} onJump={navigateSection} />

            <div className="page-content">
              <div className="hero">
                <span className="eyebrow">LESS BACK-AND-FORTH. MORE HANGING OUT.</span>
                <h1>
                  {isHome
                    ? 'Your plans, all together.'
                    : isOrganizer ? 'Find your time together.' : 'Make time for a good time.'}
                </h1>
                <p>
                  {isHome
                    ? 'Manage the events you organize and the ones you’ve joined.'
                    : isOrganizer
                      ? 'See who has responded and browse their available times.'
                      : 'Join this event and share when you’re available.'}
                </p>
              </div>

              {!user && accountSection}

              {error && (
                <div className="error" role="alert">
                  {error}{' '}
                  <button type="button" className="text-button" onClick={refresh}>Retry</button>
                </div>
              )}

              {message && <div className="success" role="status">{message}</div>}

              {loading ? (
                <p role="status">Loading your plans…</p>
              ) : isHome ? (
                <>
                  <div className="button-row event-categories" role="group" aria-label="Event categories">
                    <button
                      type="button"
                      className={isJoinedTab ? 'secondary' : ''}
                      aria-pressed={!isJoinedTab}
                      onClick={() => setActiveTab('organizing')}
                    >
                      Organizing ({organizedEvents.length})
                    </button>
                    <button
                      type="button"
                      className={isJoinedTab ? '' : 'secondary'}
                      aria-pressed={isJoinedTab}
                      onClick={() => setActiveTab('joined')}
                    >
                      Joined ({joinedEvents.length})
                    </button>
                  </div>

                  <div className={isJoinedTab ? '' : 'layout'}>
                    {!isJoinedTab && (
                      <PageSection id="create-event" label="Create event">
                        <CreateEventForm busy={busy} onCreate={createEvent} />
                      </PageSection>
                    )}

                    <PageSection
                      id={isJoinedTab ? 'joined-events' : 'organized-events'}
                      label={isJoinedTab ? 'Joined events' : 'Organized events'}
                    >
                      <div className="panel">
                        <span className="eyebrow">
                          {isJoinedTab ? 'YOU’RE INVITED' : 'YOU’RE THE ORGANIZER'}
                        </span>
                        <h2>{isJoinedTab ? 'Events you’ve joined' : 'Events you organize'}</h2>
                        <p>
                          {isJoinedTab
                            ? 'Open an event to view or edit your availability.'
                            : 'Open an event to see your group’s availability.'}
                        </p>
                        {!error && (
                          <EventList
                            events={isJoinedTab ? joinedEvents : organizedEvents}
                            joined={isJoinedTab}
                          />
                        )}
                      </div>
                    </PageSection>
                  </div>

                  {user && (
                    <PageSection id="personal-calendar" label="My calendar">
                      <CalendarPanel key={user.userId} />
                    </PageSection>
                  )}
                </>
              ) : event && (
                <>
                  <PageSection id="event-overview" label="Event details">
                    <div className="panel event-banner">
                      <div>
                        <span className="eyebrow">{monthLabel(event.month)}</span>
                        <h2>{event.name}</h2>
                        <p>{event.description || 'No description yet.'}</p>
                        <small>Time zone: {event.timeZone}</small>
                      </div>
                      {isOrganizer && (
                        <div className="invite-tools">
                          <label>
                            Shareable invite link
                            <input readOnly value={inviteLink} />
                          </label>
                          <div className="button-row">
                            <button type="button" className="secondary" onClick={copyInvite}>Copy link</button>
                          </div>
                          <button type="button" className="danger" onClick={deleteEvent} disabled={busy}>
                            {busy ? 'Deleting…' : 'Delete event'}
                          </button>
                        </div>
                      )}
                      {!isOrganizer && user && (
                        <LeaveEventButton
                          key={`${route.token}-${user.userId}`}
                          token={route.token}
                          eventName={event.name}
                          onLeft={() => {
                            keepMessage.current = true;
                            setMessage('You left the event.');
                            setActiveTab('joined');
                            go('home');
                          }}
                        />
                      )}
                    </div>
                  </PageSection>

                  {isOrganizer ? (
                    <PageSection id="event-schedule" label="Scheduling">
                      <OrganizerScheduling
                        key={route.token}
                        token={route.token}
                        event={event}
                        refreshKey={revision}
                        changing={changingTime}
                        onChangingChange={setChangingTime}
                        onScheduleSaved={(schedule) => {
                          setEvent((current) => current === event ? { ...current, schedule } : current);
                        }}
                        onChanged={refresh}
                      />
                    </PageSection>
                  ) : (
                    <PageSection id="event-final-time" label="Final time">
                      <FinalTime token={route.token} event={event} isOrganizer={false} onChanged={refresh} />
                    </PageSection>
                  )}

                  <PageSection id="event-availability" label="Share availability">
                    <ShareAvailability
                      key={`share-${route.token}`}
                      token={route.token}
                      event={event}
                      defaultName={firstName}
                      onShared={onAvailabilityShared}
                    />
                  </PageSection>

                  <PageSection id="event-social" label={user ? 'RSVPs and chat' : 'Group chat'}>
                    <EventSocial
                      key={`${route.token}-${user?.userId || 'guest'}`}
                      token={route.token}
                      userId={user?.userId}
                    />
                  </PageSection>

                  <PageSection id="event-calendar" label="Group calendar">
                    <GroupCalendar token={route.token} refreshKey={revision} />
                  </PageSection>

                  {isOrganizer && (
                    <PageSection id="attendee-availability" label="Attendee availability">
                      <OrganizerAvailability attendees={attendees} timeZone={event.timeZone} />
                    </PageSection>
                  )}
                </>
              )}

              {user && accountSection}
            </div>
          </>
        )}

        <footer>Gather · Scheduling prototype</footer>
      </main>
    </div>
  );
}
