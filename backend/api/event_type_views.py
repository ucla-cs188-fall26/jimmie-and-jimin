import json

from django.http import JsonResponse
from django.views.decorators.http import require_GET, require_http_methods

from . import event_type_ai
from .db import db
from .event_types import (
    PRESETS,
    clean_schedule,
    default_schedule,
    keyword_type,
    schedule_for,
)


def guess_schedule(name, description):
    """Best guess for an event: the AI first when it's turned on, since it
    catches details keywords miss ("sunrise hike", "late-night study");
    then keywords (free and instant); then a general "hangout"."""
    if len(name.strip()) >= 3:
        guessed = event_type_ai.ai_schedule(name.strip(), description.strip())

        if guessed:
            return guessed, "ai"

    event_type = keyword_type(name) or keyword_type(description)

    if event_type:
        return schedule_for(event_type), "keywords"

    return default_schedule(), "default"


def read_json(request):
    try:
        data = json.loads(request.body)
    except (ValueError, UnicodeDecodeError):
        return None

    return data if isinstance(data, dict) else None


@require_GET
def event_types(request):
    return JsonResponse({
        "presets": PRESETS,
        "aiEnabled": event_type_ai.enabled(),
    })


@require_http_methods(["POST"])
def guess(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Please log in first."}, status=401)

    data = read_json(request)
    name = data.get("name") if data else None
    description = (data or {}).get("description", "")

    if not isinstance(name, str) or not isinstance(description, str):
        return JsonResponse(
            {"error": "Send name and description as text."}, status=400
        )

    schedule, source = guess_schedule(name[:100], description[:1000])

    return JsonResponse({"schedule": schedule, "source": source})


@require_http_methods(["PUT"])
def update_schedule(request, token):
    """The organizer changes when an event could happen."""
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Please log in first."}, status=401)

    event = db["events"].find_one({"inviteToken": token})

    if event is None:
        return JsonResponse({"error": "Invite not found."}, status=404)

    if event.get("organizerId") != str(request.user.pk):
        return JsonResponse(
            {"error": "Only the organizer can change this."}, status=403
        )

    data = read_json(request)

    try:
        schedule = clean_schedule((data or {}).get("schedule"))
    except ValueError as error:
        return JsonResponse({"error": f"Invalid schedule: {error}."}, status=400)

    db["events"].update_one(
        {"eventId": event["eventId"]}, {"$set": {"schedule": schedule}}
    )

    return JsonResponse({"schedule": schedule})
