from django.contrib import admin
from django.urls import path

from api import auth_views, calendar_views, google_auth_views
from api.availability_views import availability
from api.chat_views import event_chat
from api.event_delete_views import delete_event
from api.event_type_views import event_types, guess, update_schedule
from api.final_time_views import final_time
from api.group_calendar_views import group_calendar, sync_busy
from api.suggestion_views import suggestions
from api.membership_views import event_membership, joined_events
from api.rsvp_views import event_rsvps
from api.views import (
    health,
    csrf,
    events,
    invite_details,
    event_dashboard,
    event_slots,
    join_event,
)

urlpatterns = [
    path("admin/", admin.site.urls),

    path("api/health", health),
    path("api/csrf", csrf),

    path("api/invites/<str:token>/suggestions", suggestions),

    path("api/event-types", event_types),
    path("api/event-types/guess", guess),
    path("api/events", events),
    path("api/events/joined", joined_events),
    path("api/events/<str:event_id>", delete_event),

    path(
        "api/invites/<str:token>",
        invite_details,
    ),
    path(
        "api/invites/<str:token>/dashboard",
        event_dashboard,
    ),
    path(
        "api/invites/<str:token>/slots",
        event_slots,
    ),
    path(
        "api/invites/<str:token>/join",
        join_event,
    ),
    path(
        "api/invites/<str:token>/availability",
        availability,
    ),

    path("api/invites/<str:token>/membership", event_membership),
    path("api/invites/<str:token>/rsvps", event_rsvps),
    path("api/invites/<str:token>/chat", event_chat),
    path("api/invites/<str:token>/chat/direct/<str:recipient_id>", event_chat),
    path("api/invites/<str:token>/final", final_time),
    path("api/invites/<str:token>/schedule", update_schedule),
    path("api/invites/<str:token>/busy", sync_busy),
    path("api/invites/<str:token>/group-calendar", group_calendar),

    path("api/calendar/status", calendar_views.status),
    path("api/calendar/start", calendar_views.start),
    path("api/calendar/callback", calendar_views.callback),
    path("api/calendar/disconnect", calendar_views.disconnect),
    path("api/calendar/events", calendar_views.calendar_events),

    path("api/auth/config", google_auth_views.auth_config),
    path("api/auth/google", google_auth_views.google_login),
    path("api/auth/signup", auth_views.signup),
    path("api/auth/login", auth_views.signin),
    path("api/auth/logout", auth_views.signout),
    path("api/auth/me", auth_views.me),
]