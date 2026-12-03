import json
import re
from datetime import date, datetime, timezone

from django.http import JsonResponse
from django.views.decorators.http import require_http_methods

from .db import db
from .joining import clean_name, join_fields, name_required, save_sharing


@require_http_methods(["GET", "PUT"])
def availability(request, token):
    if not request.user.is_authenticated:
        return JsonResponse(
            {"error": "Please log in first."},
            status=401,
        )

    event = db["events"].find_one({"inviteToken": token})

    if event is None:
        return JsonResponse(
            {"error": "Invite not found."},
            status=404,
        )

    membership = {
        "eventId": event["eventId"],
        "attendeeId": str(request.user.pk),
    }

    attendees = db["attendees"]
    attendee = attendees.find_one(membership)

    if request.method == "GET":
        return JsonResponse({
            "name": attendee["name"] if attendee else "",
            "available": attendee.get("available", []) if attendee else [],
            "sharedAt": attendee.get("sharedAt") if attendee else None,
            "calendarSynced": bool(attendee and attendee.get("busySyncedAt")),
        })

    try:
        data = json.loads(request.body)

        if not isinstance(data, dict):
            raise ValueError
    except (ValueError, UnicodeDecodeError):
        data = None

    # New people send their name and are added only if the save works.
    name = clean_name((data or {}).get("name"))

    if attendee is None and name is None:
        return name_required()

    try:
        if data is None:
            raise ValueError

        available = data.get("available")

        if not isinstance(available, list) or len(available) > 100:
            raise ValueError

        cleaned = []

        for block in available:
            if not isinstance(block, dict):
                raise ValueError

            day = block.get("date")
            start = block.get("start")
            end = block.get("end")

            if not all(isinstance(v, str) for v in [day, start, end]):
                raise ValueError

            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day):
                raise ValueError

            date.fromisoformat(day)

            if day[:7] != event["month"]:
                raise ValueError

            for value in [start, end]:
                if not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", value):
                    raise ValueError

            if end <= start:
                raise ValueError

            cleaned.append({
                "date": day,
                "start": start,
                "end": end,
            })

    except (ValueError, UnicodeDecodeError):
        return JsonResponse(
            {
                "error": (
                    "Choose valid dates within the event month. "
                    "End times must be later than start times. "
                    "Use at most 100 time ranges."
                )
            },
            status=400,
        )

    cleaned.sort(key=lambda block: (block["date"], block["start"]))
    shared_at = datetime.now(timezone.utc).isoformat()

    membership_error = save_sharing(
        attendees, membership, attendee,
        {
            "$set": {
                "available": cleaned,
                "availabilityTimeZone": event["timeZone"],
                "sharedAt": shared_at,
                # Each person uses one method: typed times replace a synced
                # calendar.
                "busy": [],
                **join_fields(name),
            },
            "$unset": {"busySyncedAt": ""},
        },
    )
    if membership_error is not None:
        return membership_error

    return JsonResponse({
        "available": cleaned,
        "sharedAt": shared_at,
    })