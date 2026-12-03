import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api.js';
import { RsvpDot } from './EventRsvps.jsx';

const CHECK_INTERVAL = 4000;
const MESSAGE_LIMIT = 1000;
const messageTime = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

export default function EventChat({ token, userId, participants }) {
  const [open, setOpen] = useState(false);
  const [recipientId, setRecipientId] = useState('');
  const [directPeers, setDirectPeers] = useState([]);
  const people = participants || [];
  const contacts = people.filter((person) => person.id !== userId);
  const recipient = contacts.find((person) => person.id === recipientId);

  return (
    <section className="panel event-chat" aria-labelledby="event-chat-title">
      <div className="section-heading">
        <h2 id="event-chat-title">Group chat</h2>
        <button
          type="button"
          className="secondary"
          aria-expanded={open}
          aria-controls="event-chat-content"
          onClick={() => setOpen(!open)}
        >
          {open ? 'Hide chat' : 'Open chat'}
        </button>
      </div>

      <div id="event-chat-content" hidden={!open}>
        {!userId ? (
          <p>Sign in to use the group chat.</p>
        ) : (
          <div className={contacts.length ? 'chat-layout with-conversations' : 'chat-layout'}>
            {contacts.length > 0 && (
              <ConversationList
                contacts={contacts}
                directPeers={directPeers}
                selectedId={recipient?.id}
                onSelect={setRecipientId}
              />
            )}
            <div className="chat-thread">
              {recipient && (
                <div className="chat-thread-heading">
                  <h3>{recipient.name}</h3>
                  <p>Only you and {recipient.name} can see this conversation.</p>
                </div>
              )}
              <ChatConversation
                key={recipient?.id || 'group'}
                token={token}
                open={open}
                userId={userId}
                recipient={recipient}
                people={people}
                onDirectPeers={setDirectPeers}
                onOpenPrivate={setRecipientId}
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function initials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map((word) => [...word][0]).join('').toLocaleUpperCase();
}

function ConversationList({ contacts, directPeers, selectedId, onSelect }) {
  return (
    <nav className="chat-conversations" aria-label="Conversations">
      <button
        type="button"
        className="chat-conversation"
        aria-pressed={!selectedId}
        onClick={() => onSelect('')}
      >
        <span className="conversation-avatar group-avatar" aria-hidden="true">#</span>
        <span className="conversation-name">Group chat</span>
      </button>

      <div className="chat-private-conversations" role="group" aria-label="Private messages">
        <p className="chat-conversation-label" aria-hidden="true">Private messages</p>
        {contacts.map((person) => (
          <button
            key={person.id}
            type="button"
            className="chat-conversation"
            aria-pressed={selectedId === person.id}
            onClick={() => onSelect(person.id)}
          >
            <span className="conversation-avatar" aria-hidden="true">{initials(person.name)}</span>
            <span className="conversation-person">
              <span className="conversation-name">
                {person.name}
                <RsvpDot status={person.status} announce />
              </span>
              {directPeers.includes(person.id) && <small>Has messages</small>}
            </span>
          </button>
        ))}
      </div>
    </nav>
  );
}

function ChatConversation({ token, open, userId, recipient, people, onDirectPeers, onOpenPrivate }) {
  const [messages, setMessages] = useState([]);
  const [canSend, setCanSend] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [sendError, setSendError] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const list = useRef(null);
  const followLatest = useRef(true);
  const recipientId = recipient?.id;

  useEffect(() => {
    if (!open) {
      setCanSend(false);
      return;
    }

    const controller = new AbortController();
    let nextCheck;

    async function load() {
      try {
        const data = await api.getChat(token, controller.signal, recipientId);
        if (controller.signal.aborted) return;
        setMessages(data.messages);
        onDirectPeers(data.directPeers || []);
        setLoadError('');
        setCanSend(true);
        nextCheck = window.setTimeout(load, CHECK_INTERVAL);
      } catch (err) {
        if (controller.signal.aborted) return;
        if ([401, 403, 404].includes(err.status)) setMessages([]);
        setLoadError(err.message);
        setCanSend(false);
      }
    }

    load();
    return () => {
      controller.abort();
      window.clearTimeout(nextCheck);
    };
  }, [token, open, recipientId, onDirectPeers, refresh]);

  useEffect(() => {
    if (open && list.current && followLatest.current) {
      list.current.scrollTop = list.current.scrollHeight;
    }
  }, [open, messages]);

  async function send(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !canSend || sending) return;

    setSending(true);
    setSendError('');
    try {
      const message = await api.sendChatMessage(token, text, recipientId);
      followLatest.current = true;
      setDraft('');
      setMessages((current) => (
        current.some(({ id }) => id === message.id) ? current : [...current, message]
      ));
      setRefresh((value) => value + 1);
    } catch (err) {
      if ([401, 403, 404].includes(err.status)) {
        setMessages([]);
        setCanSend(false);
      }
      setSendError(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      {loadError && (
        <p className="error" role="alert">
          {loadError}{' '}
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setLoadError('');
              setRefresh((value) => value + 1);
            }}
          >
            Retry
          </button>
        </p>
      )}

      <div
        className="event-chat-log"
        role="log"
        aria-label={recipient ? `Private messages with ${recipient.name}` : 'Chat messages'}
        ref={list}
        tabIndex={0}
        onScroll={(event) => {
          const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
          followLatest.current = scrollHeight - scrollTop - clientHeight < 32;
        }}
      >
        {messages.map((message) => {
          const person = people.find(({ id }) => id === message.authorId);
          const canMessage = !recipient && person && person.id !== userId;
          return (
            <article
              key={message.id}
              className={message.authorId === userId ? 'chat-message own-message' : 'chat-message'}
            >
              <header>
                <span className="chat-author">
                  {person && <RsvpDot status={person.status} announce />}
                  {canMessage ? (
                    <button
                      type="button"
                      className="text-button chat-author-button"
                      aria-label={`Message ${person.name} privately`}
                      onClick={() => onOpenPrivate(person.id)}
                    >
                      {message.authorName}
                    </button>
                  ) : <strong>{message.authorName}</strong>}
                </span>
                <time dateTime={message.sentAt}>{messageTime.format(new Date(message.sentAt))}</time>
              </header>
              <p>{message.text}</p>
            </article>
          );
        })}
      </div>

      {!messages.length && !loadError && !sendError && (
        <p role="status">{canSend ? 'No messages yet. Start the conversation.' : 'Loading chat…'}</p>
      )}
      {sendError && <p className="error" role="alert">{sendError}</p>}

      {canSend && (
        <form className="event-chat-compose" onSubmit={send}>
          <label>
            {recipient ? 'Your private message' : 'Your message'}
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={MESSAGE_LIMIT}
              rows={2}
              readOnly={sending}
              required
            />
          </label>
          <button type="submit" disabled={sending || !draft.trim()}>
            {sending ? 'Sending…' : 'Send'}
          </button>
        </form>
      )}
    </>
  );
}
