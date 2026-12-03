import { useState } from 'react';

const DURATIONS = [30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 480];

const DAY_LABELS = {
  any: 'any day',
  weekdays: 'weekdays',
  weekends: 'weekends',
};

export function clockLabel(clock) {
  if (clock === '24:00') return 'midnight';

  const [h, m] = clock.split(':').map(Number);
  const suffix = h < 12 ? 'AM' : 'PM';
  const hour = h % 12 || 12;

  return m ? `${hour}:${String(m).padStart(2, '0')} ${suffix}` : `${hour} ${suffix}`;
}

export function durationLabel(total) {
  const h = Math.floor(total / 60);
  const m = total % 60;

  if (!h) return `${m} min`;
  if (!m) return h === 1 ? '1 hr' : `${h} hr`;
  return `${h} hr ${m} min`;
}

function toMinutes(clock) {
  const [h, m] = clock.split(':').map(Number);
  return h * 60 + m;
}

// Mirrors the server's rules, so the form can say what's wrong right away.
export function scheduleProblem(schedule) {
  if (!schedule.windowStart || !schedule.windowEnd) return 'Pick a start and end time.';

  const span = toMinutes(schedule.windowEnd) - toMinutes(schedule.windowStart);

  if (span < schedule.durationMinutes) {
    return 'The time window is shorter than the event.';
  }

  return '';
}

/**
 * One line like "🍽 Lunch · 11:30 AM–1:30 PM · 1 hr · any day", with a
 * Change button that opens the full settings.
 */
export default function ScheduleEditor({
  presets,
  schedule,
  onChange,
  source,
  disabled,
  startOpen = false,
}) {
  const [open, setOpen] = useState(startOpen);

  if (!schedule) return null;

  const preset = presets.find((p) => p.type === schedule.type);
  const label = preset ? preset.label : 'Custom';
  const emoji = preset ? preset.emoji : '🗓';

  function pickType(type) {
    const next = presets.find((p) => p.type === type);

    if (!next) {
      onChange({ ...schedule, type: 'custom' });
      return;
    }

    onChange({
      type: next.type,
      windowStart: next.windowStart,
      windowEnd: next.windowEnd,
      durationMinutes: next.durationMinutes,
      days: next.days,
    });
  }

  // Changing a time or length makes it a custom schedule.
  function edit(field, value) {
    const next = { ...schedule, [field]: value };
    const original = presets.find((p) => p.type === schedule.type);

    const stillPreset = original &&
      ['windowStart', 'windowEnd', 'durationMinutes', 'days']
        .every((key) => original[key] === next[key]);

    onChange({ ...next, type: stillPreset ? schedule.type : 'custom' });
  }

  const problem = scheduleProblem(schedule);

  return (
    <div className="schedule-editor">
      <div className="schedule-summary">
        <span>
          <span aria-hidden="true">{emoji}</span>{' '}
          <strong>{label}</strong>
          {' · '}
          {clockLabel(schedule.windowStart)}–{clockLabel(schedule.windowEnd)}
          {' · '}
          {durationLabel(schedule.durationMinutes)}
          {' · '}
          {DAY_LABELS[schedule.days]}
        </span>

        <button
          type="button"
          className="text-button"
          onClick={() => setOpen(!open)}
          disabled={disabled}
          aria-expanded={open}
        >
          {open ? 'Done' : 'Change'}
        </button>
      </div>

      {source && !open && (
        <small className="schedule-source">
          {source === 'ai'
            ? '✨ Guessed by AI from the name. Change it if it’s off.'
            : source === 'keywords'
              ? 'Guessed from the name. Change it if it’s off.'
              : 'Suggestions will look at these hours.'}
        </small>
      )}

      {open && (
        <fieldset className="schedule-fields" disabled={disabled}>
          <legend className="visually-hidden">When could it happen?</legend>

          <label>
            Kind of event
            <select
              value={schedule.type}
              onChange={(e) => pickType(e.target.value)}
            >
              {presets.map((p) => (
                <option key={p.type} value={p.type}>
                  {p.emoji} {p.label}
                </option>
              ))}
              <option value="custom">🗓 Custom</option>
            </select>
          </label>

          <div className="two-columns">
            <label>
              Earliest start
              <input
                type="time"
                step={900}
                value={schedule.windowStart}
                onChange={(e) => edit('windowStart', e.target.value)}
                required
              />
            </label>

            <label>
              Latest end
              <select
                value={schedule.windowEnd === '24:00' ? '24:00' : 'time'}
                onChange={(e) => edit(
                  'windowEnd',
                  e.target.value === '24:00' ? '24:00' : '23:00'
                )}
              >
                <option value="time">A time</option>
                <option value="24:00">Midnight</option>
              </select>
              {schedule.windowEnd !== '24:00' && (
                <input
                  type="time"
                  step={900}
                  value={schedule.windowEnd}
                  onChange={(e) => edit('windowEnd', e.target.value)}
                  required
                />
              )}
            </label>
          </div>

          <div className="two-columns">
            <label>
              How long
              <select
                value={schedule.durationMinutes}
                onChange={(e) => edit('durationMinutes', Number(e.target.value))}
              >
                {DURATIONS.map((d) => (
                  <option key={d} value={d}>{durationLabel(d)}</option>
                ))}
              </select>
            </label>

            <label>
              Days
              <select
                value={schedule.days}
                onChange={(e) => edit('days', e.target.value)}
              >
                <option value="any">Any day</option>
                <option value="weekdays">Weekdays only</option>
                <option value="weekends">Weekends only</option>
              </select>
            </label>
          </div>
        </fieldset>
      )}

      {problem && <p className="error" role="alert">{problem}</p>}
    </div>
  );
}
