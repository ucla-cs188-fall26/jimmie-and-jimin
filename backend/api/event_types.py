"""Kinds of events and the hours that make sense for each.

An event's "schedule" tells the suggester which hours to search, how long
the event lasts, and which days of the week fit:

    {"type": "lunch", "windowStart": "11:30", "windowEnd": "13:30",
     "durationMinutes": 60, "days": "any"}

Times are local to the event's time zone. windowEnd may be "24:00".
"""
import re

PRESETS = [
    {"type": "breakfast", "label": "Breakfast", "emoji": "🥞",
     "windowStart": "07:30", "windowEnd": "10:30",
     "durationMinutes": 60, "days": "any"},
    {"type": "brunch", "label": "Brunch", "emoji": "🥂",
     "windowStart": "10:00", "windowEnd": "14:00",
     "durationMinutes": 90, "days": "weekends"},
    {"type": "lunch", "label": "Lunch", "emoji": "🍽",
     "windowStart": "11:30", "windowEnd": "13:30",
     "durationMinutes": 60, "days": "any"},
    {"type": "coffee", "label": "Coffee", "emoji": "☕",
     "windowStart": "09:00", "windowEnd": "17:00",
     "durationMinutes": 60, "days": "any"},
    {"type": "dinner", "label": "Dinner", "emoji": "🍝",
     "windowStart": "17:30", "windowEnd": "21:00",
     "durationMinutes": 120, "days": "any"},
    {"type": "study", "label": "Study / work", "emoji": "📚",
     "windowStart": "09:00", "windowEnd": "22:00",
     "durationMinutes": 120, "days": "any"},
    {"type": "activity", "label": "Daytime activity", "emoji": "🥾",
     "windowStart": "09:00", "windowEnd": "19:00",
     "durationMinutes": 120, "days": "any"},
    {"type": "evening", "label": "Evening hangout", "emoji": "🎲",
     "windowStart": "18:00", "windowEnd": "23:00",
     "durationMinutes": 120, "days": "any"},
    {"type": "night_out", "label": "Night out", "emoji": "🎉",
     "windowStart": "20:00", "windowEnd": "24:00",
     "durationMinutes": 180, "days": "any"},
    {"type": "hangout", "label": "Hangout", "emoji": "👋",
     "windowStart": "12:00", "windowEnd": "20:00",
     "durationMinutes": 60, "days": "any"},
]

BY_TYPE = {preset["type"]: preset for preset in PRESETS}
TYPES = [preset["type"] for preset in PRESETS] + ["custom"]
DAYS = ["any", "weekdays", "weekends"]
DEFAULT_TYPE = "hangout"  # also what events made before this feature use

# Checked in order: the first match wins, so "dinner party" is a dinner and
# "game night" is an evening hangout rather than a night out.
KEYWORDS = [
    ("brunch", ["brunch"]),
    ("breakfast", ["breakfast"]),
    ("lunch", ["lunch", "luncheon"]),
    ("dinner", ["dinner", "supper", "dinners"]),
    ("coffee", ["coffee", "boba", "tea", "cafe", "café", "matcha"]),
    ("study", ["study", "studying", "homework", "cram", "work session",
               "project", "midterm", "final", "finals", "office hours"]),
    ("night_out", ["night out", "party", "drinks", "bar", "bars", "club",
                   "clubbing", "karaoke", "rave", "concert", "birthday"]),
    ("evening", ["game night", "movie night", "movies", "movie", "night",
                 "board games", "poker", "watch party"]),
    ("activity", ["hike", "hiking", "beach", "bowling", "picnic", "climb",
                  "climbing", "bouldering", "museum", "park", "soccer",
                  "basketball", "pickleball", "tennis", "volleyball", "gym",
                  "run", "bike", "shopping", "thrift", "zoo"]),
]

_TIME = re.compile(r"([01]\d|2[0-3]):[0-5]\d|24:00")


def minutes(clock):
    hours, mins = clock.split(":")
    return int(hours) * 60 + int(mins)


def default_schedule():
    return schedule_for(DEFAULT_TYPE)


def schedule_for(event_type):
    preset = BY_TYPE[event_type]
    return {key: preset[key] for key in (
        "type", "windowStart", "windowEnd", "durationMinutes", "days"
    )}


def keyword_type(text):
    """The preset type whose keywords appear in text, or None."""
    text = (text or "").lower()

    for event_type, words in KEYWORDS:
        for word in words:
            if re.search(rf"(?<![\w]){re.escape(word)}(?![\w])", text):
                return event_type

    return None


def clean_schedule(value):
    """Validate a schedule from a request or the AI. Returns a clean copy,
    or raises ValueError."""
    if not isinstance(value, dict):
        raise ValueError("schedule must be an object")

    event_type = value.get("type")
    start = value.get("windowStart")
    end = value.get("windowEnd")
    duration = value.get("durationMinutes")
    days = value.get("days")

    if event_type not in TYPES:
        raise ValueError("unknown event type")

    if not all(isinstance(t, str) and _TIME.fullmatch(t) for t in (start, end)):
        raise ValueError("times must be HH:MM")

    if start == "24:00":
        raise ValueError("window must start before midnight")

    if isinstance(duration, bool) or not isinstance(duration, int):
        raise ValueError("durationMinutes must be a whole number")

    if not 30 <= duration <= 8 * 60 or duration % 15:
        raise ValueError("duration must be 30 minutes to 8 hours, in 15s")

    if minutes(end) - minutes(start) < duration:
        raise ValueError("the window is shorter than the event")

    if days not in DAYS:
        raise ValueError("days must be any, weekdays or weekends")

    return {
        "type": event_type,
        "windowStart": start,
        "windowEnd": end,
        "durationMinutes": duration,
        "days": days,
    }
