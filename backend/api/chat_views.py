from datetime import datetime, timezone
from uuid import uuid4

from django.http import JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_http_methods

from .db import db
from .joining import read_body


CHAT_HISTORY_LIMIT = 100
MESSAGE_LENGTH_LIMIT = 1000


def chat_entry(request, membership):
    message = (read_body(request) or {}).get("text")
    if not isinstance(message, str):
        return None
    message = message.strip()
    if not 1 <= len(message) <= MESSAGE_LENGTH_LIMIT:
        return None
    try:
        message.encode("utf-8")
    except UnicodeEncodeError:
        return None

    return {
        "id": uuid4().hex,
        "authorId": str(request.user.pk),
        "authorName": (membership or {}).get("name") or request.user.first_name or request.user.username,
        "text": message,
        "sentAt": datetime.now(timezone.utc).isoformat(),
    }


def direct_peers(event_id, user_id):
    threads = db["directChats"].find(
        {"eventId": event_id, "participants": user_id},
        {"_id": 0, "participants": 1},
    )
    return [
        peer for thread in threads for peer in thread["participants"] if peer != user_id
    ]


@never_cache
@require_http_methods(["GET", "POST"])
def event_chat(request, token, recipient_id=None):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Sign in to use the group chat."}, status=401)

    events = db["events"]
    event = events.find_one(
        {"inviteToken": token},
        {"eventId": 1, "organizerId": 1},
    )
    if event is None:
        return JsonResponse({"error": "Invite not found."}, status=404)

    event_id = event["eventId"]
    user_id = str(request.user.pk)
    organizer_id = event.get("organizerId")
    attendees = db["attendees"]
    membership = attendees.find_one(
        {"eventId": event_id, "attendeeId": user_id},
        {"name": 1},
    )
    if organizer_id != user_id and membership is None:
        return JsonResponse({"error": "Join this event to use the group chat."}, status=403)

    if recipient_id is not None:
        if recipient_id == user_id:
            return JsonResponse({"error": "Choose another event member."}, status=400)
        if recipient_id != organizer_id and attendees.find_one(
            {"eventId": event_id, "attendeeId": recipient_id}, {"_id": 1},
        ) is None:
            return JsonResponse(
                {"error": "Private chat is available while both people are in the event."},
                status=403,
            )
        return direct_chat(request, event, user_id, recipient_id, membership)

    event_filter = {"_id": event["_id"]}
    if request.method == "GET":
        chat = events.find_one(event_filter, {"chatMessages": 1})
        if chat is None:
            return JsonResponse({"error": "Invite not found."}, status=404)
        return JsonResponse({
            "messages": chat.get("chatMessages", []),
            "directPeers": direct_peers(event_id, user_id),
        })

    entry = chat_entry(request, membership)
    if entry is None:
        return JsonResponse({"error": "Enter a message of 1–1000 characters."}, status=400)

    result = events.update_one(
        event_filter,
        {"$push": {"chatMessages": {"$each": [entry], "$slice": -CHAT_HISTORY_LIMIT}}},
    )
    if not result.matched_count:
        return JsonResponse({"error": "Invite not found."}, status=404)

    return JsonResponse(entry, status=201)


def direct_chat(request, event, user_id, recipient_id, membership):
    event_id = event["eventId"]
    participants = sorted([user_id, recipient_id])
    thread_filter = {"_id": ":".join([event_id, *participants])}
    threads = db["directChats"]

    if request.method == "GET":
        thread = threads.find_one(thread_filter, {"messages": 1})
        return JsonResponse({
            "messages": (thread or {}).get("messages", []),
            "directPeers": direct_peers(event_id, user_id),
        })

    entry = chat_entry(request, membership)
    if entry is None:
        return JsonResponse({"error": "Enter a message of 1–1000 characters."}, status=400)

    threads.update_one(
        thread_filter,
        {
            "$setOnInsert": {"eventId": event_id, "participants": participants},
            "$push": {"messages": {"$each": [entry], "$slice": -CHAT_HISTORY_LIMIT}},
        },
        upsert=True,
    )
    # A thread created while event deletion was running must not survive it.
    if db["events"].find_one({"_id": event["_id"]}, {"_id": 1}) is None:
        threads.delete_one(thread_filter)
        return JsonResponse({"error": "Invite not found."}, status=404)

    return JsonResponse(entry, status=201)
