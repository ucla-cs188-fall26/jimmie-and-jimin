"""Telling people with the same name apart.

If two people in an event share a name, each is shown as "Name (email)".
Everyone else keeps just their name, so emails are only shown when needed.
"""
from collections import Counter


def _key(person):
    return (person.get("name") or "").strip().lower()


def label_duplicates(attendees):
    """Return copies of the attendees, adding the email to repeated names."""
    people = [dict(person) for person in attendees]
    counts = Counter(_key(person) for person in people)
    repeated = [person for person in people if counts[_key(person)] > 1]

    if not repeated:
        return people

    from django.contrib.auth import get_user_model  # needs Django set up

    ids = [
        int(person["attendeeId"])
        for person in repeated
        if str(person.get("attendeeId", "")).isdigit()
    ]
    emails = dict(
        get_user_model().objects.filter(pk__in=ids).values_list("pk", "email")
    )

    for person in repeated:
        attendee_id = str(person.get("attendeeId", ""))
        email = emails.get(int(attendee_id)) if attendee_id.isdigit() else None

        if email:
            person["name"] = f"{(person.get('name') or 'Someone').strip()} ({email})"

    return people
