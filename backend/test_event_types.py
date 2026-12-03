"""Event types, the AI fallback, and the schedule-aware suggester.

Run: python -m unittest test_event_types -v  (no database, no real AI calls)
"""
import importlib
import json
import sys
import unittest
from datetime import datetime, timezone
from types import ModuleType, SimpleNamespace
from unittest.mock import MagicMock, patch

from django.conf import settings
from django.test import RequestFactory

if not settings.configured:
    settings.configure(DEFAULT_CHARSET="utf-8")

fake_db_module = ModuleType("api.db")
fake_db_module.db = MagicMock()
with patch.dict(sys.modules, {"api.db": fake_db_module}):
    views = importlib.import_module("api.event_type_views")

from api import event_type_ai  # noqa: E402
from api.event_types import clean_schedule, keyword_type, schedule_for  # noqa: E402
from api.suggestions import recommend_times  # noqa: E402

NOW = datetime(2026, 12, 1, tzinfo=timezone.utc)


def event(schedule=None):
    e = {"month": "2026-12", "timeZone": "America/Los_Angeles"}
    if schedule:
        e["schedule"] = schedule
    return e


def synced(name, busy=()):
    return {"name": name, "busySyncedAt": "2026-12-01T00:00:00Z",
            "busy": [{"start": a, "end": b} for a, b in busy]}


class KeywordTests(unittest.TestCase):
    def test_common_names(self):
        cases = {
            "Team lunch": "lunch", "Sunday brunch!": "brunch",
            "dinner party": "dinner", "boba run": "coffee",
            "Game night": "evening", "night out downtown": "night_out",
            "CS188 study session": "study", "Hike at Griffith": "activity",
        }
        for name, expected in cases.items():
            self.assertEqual(keyword_type(name), expected, name)

    def test_whole_words_only(self):
        self.assertIsNone(keyword_type("Steam deck meetup"))  # not "tea"
        self.assertIsNone(keyword_type("Kevin's farewell"))


class CleanScheduleTests(unittest.TestCase):
    def test_presets_are_valid(self):
        for t in ("lunch", "night_out", "brunch", "hangout"):
            self.assertEqual(clean_schedule(schedule_for(t)), schedule_for(t))

    def test_rejects_bad_settings(self):
        good = schedule_for("lunch")
        for change in (
            {"type": "nap"}, {"windowStart": "9:00"}, {"windowEnd": "25:00"},
            {"windowStart": "24:00"}, {"durationMinutes": 20},
            {"durationMinutes": 70}, {"durationMinutes": True},
            {"durationMinutes": 180}, {"days": "mondays"},
        ):
            with self.assertRaises(ValueError, msg=change):
                clean_schedule({**good, **change})


class SuggesterTests(unittest.TestCase):
    def test_lunch_stays_at_lunchtime(self):
        r = recommend_times(event(schedule_for("lunch")), [synced("A")], NOW)
        for slot in r["slots"]:
            local = datetime.fromisoformat(slot["start"]).astimezone(
                __import__("zoneinfo").ZoneInfo("America/Los_Angeles"))
            self.assertTrue((11, 30) <= (local.hour, local.minute) <= (12, 30))
        self.assertEqual(r["durationMinutes"], 60)

    def test_weekends_only(self):
        r = recommend_times(event(schedule_for("brunch")), [synced("A")], NOW)
        self.assertTrue(r["slots"])
        for slot in r["slots"]:
            self.assertGreaterEqual(datetime.fromisoformat(slot["start"]).weekday(), 5)

    def test_night_out_can_run_to_midnight(self):
        r = recommend_times(event(schedule_for("night_out")), [synced("A")], NOW)
        # 8–11 PM PST on Dec 1 is 04:00–07:00 UTC Dec 2.
        self.assertEqual(r["slots"][0]["start"], "2026-12-02T04:00:00+00:00")
        self.assertEqual(r["slots"][0]["end"], "2026-12-02T07:00:00+00:00")

    def test_calendar_only_people_and_busy(self):
        # B is busy over Dec 1 lunch, so the first option everyone can make
        # moves to Dec 2.
        busy = [("2026-12-01T19:00:00+00:00", "2026-12-01T22:00:00+00:00")]
        r = recommend_times(event(schedule_for("lunch")),
                            [synced("A"), synced("B", busy)], NOW)
        self.assertEqual(r["slots"][0]["availableCount"], 2)
        self.assertTrue(r["slots"][0]["start"].startswith("2026-12-02"))

    def test_prefers_breathing_room(self):
        # A has a plan ending 11:30 AM PST on Dec 1, so 11:30 is "tight";
        # 12:00 has a 30-minute gap and wins.
        busy = [("2026-12-01T18:00:00+00:00", "2026-12-01T19:30:00+00:00")]
        r = recommend_times(event(schedule_for("lunch")), [synced("A", busy)], NOW)
        self.assertEqual(r["slots"][0]["start"], "2026-12-01T20:00:00+00:00")
        self.assertEqual(r["slots"][0]["tightCount"], 0)

    def test_options_do_not_overlap(self):
        r = recommend_times(event(schedule_for("dinner")), [synced("A")], NOW)
        spans = [(s["start"], s["end"]) for s in r["slots"]]
        for i, (a1, b1) in enumerate(spans):
            for a2, b2 in spans[i + 1:]:
                self.assertFalse(a1 < b2 and a2 < b1)

    def test_old_events_keep_noon_to_eight(self):
        r = recommend_times(event(), [synced("A")], NOW)
        self.assertEqual((r["searchStart"], r["searchEnd"]), ("12:00", "20:00"))


def fake_response(payload, stop="end_turn"):
    return SimpleNamespace(stop_reason=stop, content=[
        SimpleNamespace(type="text", text=json.dumps(payload))])


class AITests(unittest.TestCase):
    def setUp(self):
        event_type_ai.ai_schedule.cache_clear()
        self.addCleanup(event_type_ai.ai_schedule.cache_clear)

    def test_off_without_key(self):
        with patch.dict("os.environ", {}, clear=True), \
                patch.object(event_type_ai.anthropic, "Anthropic") as client:
            self.assertIsNone(event_type_ai.ai_schedule("Kevin's farewell", ""))
            client.assert_not_called()

    def test_uses_valid_answer(self):
        answer = {**schedule_for("dinner"), "type": "custom"}
        with patch.dict("os.environ", {"ANTHROPIC_API_KEY": "test"}), \
                patch.object(event_type_ai.anthropic, "Anthropic") as client:
            client.return_value.messages.create.return_value = fake_response(answer)
            self.assertEqual(event_type_ai.ai_schedule("Kevin's farewell", ""), answer)
            kwargs = client.return_value.messages.create.call_args.kwargs
            self.assertEqual(kwargs["model"], "claude-haiku-5-5")
            self.assertIn("Kevin's farewell", kwargs["messages"][0]["content"])

    def test_bad_answers_are_ignored(self):
        cases = [
            fake_response({**schedule_for("lunch"), "durationMinutes": 999}),
            fake_response(schedule_for("lunch"), stop="refusal"),
        ]
        for response in cases:
            event_type_ai.ai_schedule.cache_clear()
            with patch.dict("os.environ", {"ANTHROPIC_API_KEY": "test"}), \
                    patch.object(event_type_ai.anthropic, "Anthropic") as client:
                client.return_value.messages.create.return_value = response
                self.assertIsNone(event_type_ai.ai_schedule("x y z", ""))

    def test_api_errors_are_ignored(self):
        with patch.dict("os.environ", {"ANTHROPIC_API_KEY": "test"}), \
                patch.object(event_type_ai.anthropic, "Anthropic") as client:
            client.return_value.messages.create.side_effect = \
                event_type_ai.anthropic.APIConnectionError(request=MagicMock())
            self.assertIsNone(event_type_ai.ai_schedule("x y z", ""))


class EndpointTests(unittest.TestCase):
    def request(self, method, body, pk=1, authenticated=True):
        r = getattr(RequestFactory(), method)(
            "/x", data=json.dumps(body), content_type="application/json")
        r.user = SimpleNamespace(is_authenticated=authenticated, pk=pk)
        return r

    def test_guess_prefers_ai(self):
        early = {**schedule_for("activity"), "type": "custom",
                 "windowStart": "05:30", "windowEnd": "09:00"}
        with patch.object(views.event_type_ai, "ai_schedule", return_value=early):
            body = json.loads(views.guess(self.request("post", {"name": "sunrise hike"})).content)
        self.assertEqual((body["source"], body["schedule"]), ("ai", early))

    def test_guess_falls_back_to_keywords_then_default(self):
        with patch.object(views.event_type_ai, "ai_schedule", return_value=None):
            body = json.loads(views.guess(self.request("post", {"name": "Team lunch"})).content)
            self.assertEqual((body["source"], body["schedule"]["type"]), ("keywords", "lunch"))
            body = json.loads(views.guess(self.request("post", {"name": "Kevin's farewell"})).content)
            self.assertEqual((body["source"], body["schedule"]["type"]), ("default", "hangout"))

    def test_short_names_skip_ai(self):
        with patch.object(views.event_type_ai, "ai_schedule") as ai:
            views.guess(self.request("post", {"name": "ab"}))
            ai.assert_not_called()

    def test_guess_needs_login(self):
        res = views.guess(self.request("post", {"name": "x"}, authenticated=False))
        self.assertEqual(res.status_code, 401)

    def test_update_schedule(self):
        events = MagicMock()
        events.find_one.return_value = {"eventId": "e1", "organizerId": "1"}
        with patch.object(views, "db", {"events": events}):
            ok = views.update_schedule(self.request("put", {"schedule": schedule_for("dinner")}), "t")
            self.assertEqual(ok.status_code, 200)
            events.update_one.assert_called_once()
            self.assertEqual(views.update_schedule(
                self.request("put", {"schedule": schedule_for("dinner")}, pk=2), "t").status_code, 403)
            self.assertEqual(views.update_schedule(
                self.request("put", {"schedule": {"type": "nap"}}), "t").status_code, 400)


if __name__ == "__main__":
    unittest.main()
