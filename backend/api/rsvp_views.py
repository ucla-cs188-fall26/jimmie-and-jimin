from django.contrib.auth import get_user_model
from django.http import JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_http_methods

from .db import db
from .joining import read_body


RSVP_STATUSES = ("interested", "going", "not-going")


def participant(user_id, name, status, viewer_id, is_organizer=False):
    return {
        "id": user_id,
        "name": name,
        "status": status,
        "isYou": user_id == viewer_id,
        "isOrganizer": is_organizer,
    }


@never_cache
@require_http_methods(["GET", "PUT"])
def event_rsvps(request, token):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Sign in to see event RSVPs."}, status=401)

    events = db["events"]
    event = events.find_one(
        {"inviteToken": token},
        {"eventId": 1, "organizerId": 1, "organizerRsvp": 1},
    )
    if event is None:
        return JsonResponse({"error": "Invite not found."}, status=404)

    user_id = str(request.user.pk)
    organizer_id = event["organizerId"]
    is_organizer = user_id == organizer_id
    attendees = db["attendees"]
    membership = {"eventId": event["eventId"], "attendeeId": user_id}
    member = None if is_organizer else attendees.find_one(membership, {"_id": 1})
    if not is_organizer and member is None:
        return JsonResponse({"error": "Join the event to see and share RSVPs."}, status=403)

    if request.method == "PUT":
        status = (read_body(request) or {}).get("status")
        if status not in RSVP_STATUSES:
            return JsonResponse(
                {"error": "Choose Interested, Going, or Not going."},
                status=400,
            )
        if is_organizer:
            result = events.update_one(
                {"_id": event["_id"]}, {"$set": {"organizerRsvp": status}},
            )
            if not result.matched_count:
                return JsonResponse({"error": "Invite not found."}, status=404)
        else:
            result = attendees.update_one(
                {"_id": member["_id"]}, {"$set": {"rsvp": status}},
            )
            if not result.matched_count:
                return JsonResponse({"error": "Join the event to share an RSVP."}, status=403)
        return JsonResponse({"status": status})

    people = list(attendees.find(
        {"eventId": event["eventId"]},
        {"_id": 0, "attendeeId": 1, "name": 1, "rsvp": 1},
    ))
    organizer_member = next((person for person in people if person["attendeeId"] == organizer_id), {})
    organizer_name = organizer_member.get("name")
    if not organizer_name:
        organizer = request.user if is_organizer else (
            get_user_model().objects.filter(pk=organizer_id).only("first_name", "username").first()
        )
        if organizer:
            organizer_name = organizer.first_name or organizer.username

    roster = [participant(
        organizer_id, organizer_name or "Organizer", event.get("organizerRsvp"), user_id,
        is_organizer=True,
    )]
    roster.extend(
        participant(person["attendeeId"], person.get("name") or "Attendee", person.get("rsvp"), user_id)
        for person in sorted(people, key=lambda person: (person.get("name") or "").casefold())
        if person["attendeeId"] != organizer_id
    )
    return JsonResponse({"participants": roster})
