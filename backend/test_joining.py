"""Typed-in availability: new people join only when their times save.

Run: python -m unittest test_joining -v  (no database needed)
"""
import importlib
import json
import sys
import unittest
from types import ModuleType, SimpleNamespace
from unittest.mock import MagicMock, patch

from django.conf import settings
from django.test import RequestFactory

if not settings.configured:
    settings.configure(DEFAULT_CHARSET="utf-8")

fake_db_module = ModuleType("api.db")
fake_db_module.db = MagicMock()
with patch.dict(sys.modules, {"api.db": fake_db_module}):
    views = importlib.import_module("api.availability_views")

EVENT = {"eventId": "e1", "month": "2026-12", "timeZone": "America/Los_Angeles"}
TIMES = [{"date": "2026-12-05", "start": "12:00", "end": "14:00"}]


class JoinOnSaveTests(unittest.TestCase):
    def setUp(self):
        self.events, self.attendees = MagicMock(), MagicMock()
        self.events.find_one.return_value = EVENT
        self.attendees.find_one.return_value = None  # not in the event yet
        patcher = patch.object(views, "db", {"events": self.events, "attendees": self.attendees})
        patcher.start()
        self.addCleanup(patcher.stop)

    def put(self, body):
        request = RequestFactory().put(
            "/x", data=json.dumps(body), content_type="application/json")
        request.user = SimpleNamespace(is_authenticated=True, pk=7)
        return views.availability(request, "t")

    def test_new_person_needs_a_name(self):
        response = self.put({"available": TIMES})
        self.assertEqual(response.status_code, 400)
        self.assertTrue(json.loads(response.content)["needsName"])
        self.attendees.update_one.assert_not_called()

    def test_bad_times_do_not_join(self):
        response = self.put({"name": "Sam", "available": [{"date": "2027-01-01", "start": "12:00", "end": "13:00"}]})
        self.assertEqual(response.status_code, 400)
        self.attendees.update_one.assert_not_called()

    def test_joins_and_saves_together(self):
        self.assertEqual(self.put({"name": " Sam ", "available": TIMES}).status_code, 200)
        query, update = self.attendees.update_one.call_args[0]
        self.assertEqual(query, {"eventId": "e1", "attendeeId": "7"})
        self.assertEqual(update["$set"]["name"], "Sam")
        self.assertEqual(update["$set"]["available"], TIMES)
        self.assertTrue(self.attendees.update_one.call_args.kwargs["upsert"])
        # Typed times replace a synced calendar.
        self.assertEqual(update["$set"]["busy"], [])
        self.assertIn("busySyncedAt", update["$unset"])

    def test_existing_member_can_save_without_name(self):
        self.attendees.find_one.return_value = {"_id": "membership", "name": "Sam"}
        self.attendees.update_one.return_value.matched_count = 1
        self.assertEqual(self.put({"available": TIMES}).status_code, 200)
        query, update = self.attendees.update_one.call_args.args
        self.assertEqual(query, {"_id": "membership"})
        self.assertNotIn("name", update["$set"])
        self.assertFalse(self.attendees.update_one.call_args.kwargs.get("upsert"))

    def test_save_does_not_restore_a_membership_removed_during_the_request(self):
        self.attendees.find_one.return_value = {"_id": "membership", "name": "Sam"}
        self.attendees.update_one.return_value.matched_count = 0
        self.assertEqual(self.put({"name": "Sam", "available": TIMES}).status_code, 409)
        self.assertFalse(self.attendees.update_one.call_args.kwargs.get("upsert"))


if __name__ == "__main__":
    unittest.main()
