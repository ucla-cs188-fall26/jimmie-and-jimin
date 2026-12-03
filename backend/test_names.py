"""Same-name people get their email added. Run: python -m unittest test_names"""
import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from django.conf import settings

if not settings.configured:
    settings.configure(DEFAULT_CHARSET="utf-8")

from api.names import label_duplicates  # noqa: E402


def users(emails):
    model = MagicMock()
    model.objects.filter.return_value.values_list.return_value = emails.items()
    return patch("django.contrib.auth.get_user_model", return_value=model)


class LabelTests(unittest.TestCase):
    def test_unique_names_skip_the_lookup(self):
        people = [{"attendeeId": "1", "name": "Jimin"}, {"attendeeId": "2", "name": "Sam"}]
        with patch("django.contrib.auth.get_user_model") as lookup:
            result = label_duplicates(people)
            lookup.assert_not_called()
        self.assertEqual([p["name"] for p in result], ["Jimin", "Sam"])

    def test_repeated_names_get_emails(self):
        people = [
            {"attendeeId": "1", "name": "Jimin"},
            {"attendeeId": "2", "name": "jimin "},  # same name, different case
            {"attendeeId": "3", "name": "Sam"},
        ]
        with users({1: "a@ucla.edu", 2: "b@gmail.com"}):
            result = label_duplicates(people)
        self.assertEqual([p["name"] for p in result],
                         ["Jimin (a@ucla.edu)", "jimin (b@gmail.com)", "Sam"])
        self.assertEqual(people[0]["name"], "Jimin")  # input not changed


if __name__ == "__main__":
    unittest.main()
