"""Pure scheduling logic; availability uses local dates/times in the event zone."""
import calendar
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from .event_types import clean_schedule, default_schedule, minutes


def _instant(day, clock, zone):
    local = datetime.combine(day, time.fromisoformat(clock)).replace(tzinfo=zone)
    utc = local.astimezone(timezone.utc)
    # Ignore nonexistent local times during a clock change.
    if utc.astimezone(zone).replace(tzinfo=None) != local.replace(tzinfo=None):
        raise ValueError("Nonexistent local time")
    return utc


def _ranges(person, month, zone):
    ranges = []
    for block in person.get("available", []):
        try:
            day = date.fromisoformat(block["date"])
            if day.strftime("%Y-%m") != month:
                continue
            start = _instant(day, block["start"], zone)
            end = _instant(day, block["end"], zone)
            if end > start:
                ranges.append((start, end))
        except (KeyError, ValueError, TypeError):
            continue
    merged = []
    for start, end in sorted(ranges):
        if merged and start <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(end, merged[-1][1]))
        else:
            merged.append((start, end))
    return merged


def _busy_ranges(person):
    """Busy blocks synced from a person's Google Calendar (UTC instants)."""
    ranges = []
    for block in person.get("busy") or []:
        try:
            start = datetime.fromisoformat(block["start"])
            end = datetime.fromisoformat(block["end"])
            if start.tzinfo and end.tzinfo and end > start:
                ranges.append((start, end))
        except (KeyError, ValueError, TypeError):
            continue
    return ranges


def _typed_availability(person):
    return bool(person.get("sharedAt") and isinstance(person.get("available"), list))


def _synced_calendar(person):
    return bool(person.get("busySyncedAt"))


BUFFER = timedelta(minutes=30)  # breathing room wanted around other plans
MAX_SLOTS = 3


def _schedule(event):
    """The event's search window. Events made before event types existed
    use the original noon–8 PM, one-hour search."""
    saved = event.get("schedule") or {}
    try:
        return clean_schedule(saved)
    except ValueError:
        return default_schedule()


def _day_fits(day, days):
    if days == "weekdays":
        return day.weekday() < 5
    if days == "weekends":
        return day.weekday() >= 5
    return True


def recommend_times(event, attendees, now=None):
    """Top future options for the event, searched every 30 minutes inside
    the event's window (e.g. 11:30–1:30 for lunch) on days that fit.

    Ranked by how many people can come, then by how many of them would be
    squeezed right up against another plan, then soonest first. The options
    returned never overlap each other. Unknown is not the same as unavailable.
    """
    zone = ZoneInfo(event["timeZone"])
    month = event["month"]
    first = date.fromisoformat(month + "-01")
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        raise ValueError("now must include a time zone")

    schedule = _schedule(event)
    window_start = minutes(schedule["windowStart"])
    window_end = minutes(schedule["windowEnd"])
    duration = schedule["durationMinutes"]
    length = timedelta(minutes=duration)

    # Someone has responded if they typed their availability or synced their
    # calendar. A synced calendar means "free except when busy".
    submitted = [p for p in attendees
                 if _typed_availability(p) or _synced_calendar(p)]
    unknown = [p.get("name", "Unnamed participant") for p in attendees
               if not (_typed_availability(p) or _synced_calendar(p))]
    prepared = [(p.get("name", "Unnamed participant"),
                 _ranges(p, month, zone) if _typed_availability(p) else None,
                 _busy_ranges(p))
                for p in submitted]

    candidates = []
    for day_number in range(1, calendar.monthrange(first.year, first.month)[1] + 1):
        day = first.replace(day=day_number)
        if not _day_fits(day, schedule["days"]):
            continue
        for minute in range(window_start, window_end - duration + 1, 30):
            clock = f"{minute // 60:02}:{minute % 60:02}"
            try:
                start = _instant(day, clock, zone)
            except ValueError:
                continue
            end = start + length
            if start <= now:
                continue
            available, unavailable, squeezed = [], [], 0
            for name, ranges, busy in prepared:
                covered = (
                    (ranges is None or any(a <= start and b >= end for a, b in ranges))
                    and not any(a < end and b > start for a, b in busy)
                )
                (available if covered else unavailable).append(name)
                if covered and any(a < end + BUFFER and b > start - BUFFER
                                   for a, b in busy):
                    squeezed += 1
            if available:
                candidates.append((start, end, available, unavailable, squeezed))

    candidates.sort(key=lambda c: (-len(c[2]), c[4], c[0]))

    chosen = []
    for start, end, available, unavailable, squeezed in candidates:
        if any(start < b and end > a for a, b, *_ in chosen):
            continue
        chosen.append((start, end, available, unavailable, squeezed))
        if len(chosen) == MAX_SLOTS:
            break

    return {
        "slots": [{
            "start": start.isoformat(), "end": end.isoformat(),
            "availableCount": len(available),
            "availableNames": available, "unavailableNames": unavailable,
            "tightCount": squeezed,
        } for start, end, available, unavailable, squeezed in chosen],
        "joinedCount": len(attendees),
        "sharedCount": len(submitted), "unknownNames": unknown,
        "timeZone": event["timeZone"], "durationMinutes": duration,
        "searchStart": schedule["windowStart"],
        "searchEnd": schedule["windowEnd"],
        "days": schedule["days"], "eventType": schedule["type"],
        "stepMinutes": 30,
    }
