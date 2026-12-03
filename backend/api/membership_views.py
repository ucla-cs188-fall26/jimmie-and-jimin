from django.http import JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET, require_http_methods

from .db import db


@require_GET
def joined_events(request):
    if not request.user.is_authenticated:
        return JsonResponse(
            {"error": "Please log in first."},
            status=401,
        )

    user_id = str(request.user.pk)

    event_ids = db["attendees"].distinct(
        "eventId",
        {"attendeeId": user_id},
    )

    saved_events = list(
        db["events"].find(
            # Events you organize are listed under "Organizing", not here.
            {
                "eventId": {"$in": event_ids},
                "organizerId": {"$ne": user_id},
            },
            {"_id": 0, "organizerId": 0, "chatMessages": 0, "organizerRsvp": 0},
        )
    )

    return JsonResponse(saved_events, safe=False)


@never_cache
@require_http_methods(["GET", "DELETE"])
def event_membership(request, token):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Please log in first."}, status=401)

    event = db["events"].find_one(
        {"inviteToken": token},
        {"eventId": 1, "organizerId": 1},
    )
    if event is None:
        return JsonResponse({"error": "Invite not found."}, status=404)

    user_id = str(request.user.pk)
    is_organizer = event.get("organizerId") == user_id
    membership = {"eventId": event["eventId"], "attendeeId": user_id}
    attendees = db["attendees"]

    if request.method == "GET":
        return JsonResponse({
            "canLeave": not is_organizer and attendees.find_one(membership, {"_id": 1}) is not None,
        })

    if is_organizer:
        return JsonResponse({"error": "Organizers cannot leave their own event."}, status=403)

    # This removes both the membership and any manual or synced availability.
    attendees.delete_many(membership)
    return JsonResponse({"left": True})
