"""Joining happens together with sharing: someone is only added to an event
once their calendar sync or typed-in times are saved. That way nobody is
ever "joined but hasn't shared"."""
import json

from django.http import JsonResponse


def read_body(request):
    """The request's JSON object, or {} if there is none."""
    if not request.body:
        return {}

    try:
        data = json.loads(request.body)
    except (ValueError, UnicodeDecodeError):
        return None

    return data if isinstance(data, dict) else None


def clean_name(value):
    """A display name, or None if missing or invalid."""
    if not isinstance(value, str):
        return None

    name = value.strip()

    return name if 1 <= len(name) <= 60 else None


def name_required():
    return JsonResponse(
        {"error": "Add your name to join this event.", "needsName": True},
        status=400,
    )


def join_fields(name):
    """Fields to $set on save: the name, when one was sent."""
    return {"name": name} if name else {}
