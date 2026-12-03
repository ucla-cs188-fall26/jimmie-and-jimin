# Gather

Gather helps a group of friends find a time to meet. Sign in with Google, create an event, share the invite link, and Gather suggests the best times.

### 1. Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Create `backend/.env` and fill it in using `backend/.env.example` as a guide. Then:

```bash
python manage.py migrate
python manage.py runserver
```

### 2. Frontend (in a second terminal)

```bash
cd scheduling-frontend
npm install
npm run dev
```

### Event group chat

Open an event and select **Open chat**. Organizers can chat immediately.
Attendees can chat after joining through the manual availability or Google
Calendar flow. The chat checks for new messages every four seconds while open.
Gather keeps the most recent 100 messages for each event in the existing event
document. Deleting the event removes its chat.

### Leaving an event

From an event you joined, select **Leave event** and confirm. This removes the
event from your Joined list, withdraws any availability shared for that event,
and ends your access to its chat and group calendar. Messages you already sent
stay in the conversation. You can use the invite link to join again.

### Event RSVPs

Organizers and joined attendees can mark themselves **Interested**, **Going**,
or **Not going** in **Who's coming?**. The attendee list shows each response
with a colored dot. Choosing **Not going** keeps you in the event. Choosing
**Leave event** removes you and your RSVP from the list. Rejoining starts with
no response.

### Private event messages

In **Group chat**, pick a person from the conversation list or click their
name on a group message. Only the two people in a private thread can read or post
there, and both must be current members of the event. Group and private
messages show the author's current RSVP next to their name.
