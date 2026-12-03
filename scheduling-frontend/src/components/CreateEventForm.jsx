import { useEffect, useRef, useState } from 'react';

import { api } from '../services/api.js';
import ScheduleEditor, { scheduleProblem } from './ScheduleEditor.jsx';

function currentMonth(timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date());

  const get = (type) =>
    parts.find((part) => part.type === type).value;

  return `${get('year')}-${get('month')}`;
}

function pick(preset) {
  if (!preset) return null;

  const { type, windowStart, windowEnd, durationMinutes, days } = preset;
  return { type, windowStart, windowEnd, durationMinutes, days };
}

export default function CreateEventForm({ onCreate, busy }) {
  const [fields, setFields] = useState(() => ({
    name: '',
    description: '',
    month: currentMonth('America/Los_Angeles'),
    timeZone: 'America/Los_Angeles',
  }));

  const [presets, setPresets] = useState([]);
  const [schedule, setSchedule] = useState(null);
  const [source, setSource] = useState('');
  const [guessing, setGuessing] = useState(false);
  // Once the organizer picks settings themselves, stop guessing over them.
  const chosenByHand = useRef(false);

  useEffect(() => {
    api.getEventTypes()
      .then((result) => {
        setPresets(result.presets);
        const hangout = result.presets.find((p) => p.type === 'hangout');
        setSchedule((current) => current || pick(hangout));
        setSource((current) => current || 'default');
      })
      .catch(() => {
        // Without presets the server still guesses when the event is created.
      });
  }, []);

  // Guess the kind of event from the name, once the organizer pauses typing.
  useEffect(() => {
    const name = fields.name.trim();

    if (chosenByHand.current || name.length < 3) return undefined;

    let ignore = false;

    const timer = setTimeout(() => {
      setGuessing(true);

      api.guessEventType(name, fields.description.trim())
        .then((result) => {
          if (!ignore && !chosenByHand.current) {
            setSchedule(result.schedule);
            setSource(result.source);
          }
        })
        .catch(() => {
          // Keep the current settings; the organizer can still pick.
        })
        .finally(() => {
          if (!ignore) setGuessing(false);
        });
    }, 700);

    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [fields.name, fields.description]);

  function changeSchedule(next) {
    chosenByHand.current = true;
    setSchedule(next);
    setSource('');
  }

  function update(e) {
    const { name, value } = e.target;

    setFields((previous) => {
      const next = {
        ...previous,
        [name]: value,
      };

      if (name === 'timeZone') {
        next.month = currentMonth(value);
      }

      return next;
    });
  }

  async function submit(e) {
    e.preventDefault();

    if (!fields.name.trim()) {
      return;
    }

    if (schedule && scheduleProblem(schedule)) {
      return;
    }

    await onCreate({
      ...fields,
      // null lets the server guess (e.g. if presets failed to load).
      schedule: schedule || null,
      name: fields.name.trim(),
      description: fields.description.trim(),
    });
  }

  return (
    <form className="panel form" onSubmit={submit}>
      <div>
        <span className="eyebrow">START A PLAN</span>
        <h2>Make room for a good time.</h2>
        <p>
          Create an event for this month, then invite your friends.
        </p>
      </div>

      <label>
        Event name
        <input
          name="name"
          value={fields.name}
          onChange={update}
          placeholder="Game night"
          required
          maxLength={100}
          disabled={busy}
        />
      </label>

      <label>
        Description
        <textarea
          name="description"
          value={fields.description}
          onChange={update}
          placeholder="What should everyone know?"
          rows={3}
          maxLength={1000}
          disabled={busy}
        />
      </label>

      {schedule && (
        <div className="schedule-block">
          <span className="schedule-heading">
            When could it happen?
            {guessing && <small> Thinking…</small>}
          </span>
          <ScheduleEditor
            presets={presets}
            schedule={schedule}
            onChange={changeSchedule}
            source={source}
            disabled={busy}
          />
        </div>
      )}

      <div className="two-columns">
        <label>
          Current month
          <input
            type="month"
            name="month"
            value={fields.month}
            readOnly
          />
        </label>

        <label>
          Event time zone
          <select
            name="timeZone"
            value={fields.timeZone}
            onChange={update}
            disabled={busy}
          >
            <option value="America/Los_Angeles">
              Pacific — Los Angeles
            </option>
            <option value="America/Denver">
              Mountain — Denver
            </option>
            <option value="America/Chicago">
              Central — Chicago
            </option>
            <option value="America/New_York">
              Eastern — New York
            </option>
            <option value="UTC">UTC</option>
          </select>
        </label>
      </div>

      <button
        type="submit"
        disabled={
          busy ||
          !fields.name.trim() ||
          Boolean(schedule && scheduleProblem(schedule))
        }
      >
        {busy ? 'Creating…' : 'Create event →'}
      </button>
    </form>
  );
}