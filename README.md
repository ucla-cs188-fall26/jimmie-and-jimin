# Gather

## Setup

### Requirements

- Python 3.12 or newer, with `venv` and `pip`
- Node.js 22.12 or newer and npm
- Two Google accounts in separate browser profiles to test both roles

### 1. Get the code and configure the backend

- Branch: `main`
- Commit SHA: `8711e38b1be43baa8496e5b122a3199ca91dd422`

```bash
git clone --branch main https://github.com/ucla-cs188-fall26/jimmie-and-jimin.git
cd jimmie-and-jimin
git checkout --detach 4540cdbe5dff482b3201c61d5ebf75ba9babe9e9
```

Save the `.env` included with the submission as **`backend/.env`**.

### 2. Start Django

From the repository root, run these commands in Terminal 1:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python manage.py migrate
python manage.py runserver 127.0.0.1:8000
```

On Windows PowerShell, activate the environment with `.\.venv\Scripts\Activate.ps1` and use `py -3 -m venv .venv` to create it.

### 3. Start Vite

Open Terminal 2 at the repository root:

```bash
cd scheduling-frontend
npm ci
npm run dev -- --port 5173 --strictPort
```

Keep both terminals running. Open [http://localhost:5173](http://localhost:5173) and sign in with Google.

**Google Calendar sync is the preferred way to try Gather.** For the best demo experience, add a few timed events to your Google Calendar on the dates you’re considering, then sync your calendar in Gather. You can also select **Share availability → Add the times you’re free by hand** to try scheduling with manual availability.

## Where to find features

| Feature | Where |
| --- | --- |
| Create or open an event you organize | **My events → Create event** or **Organized events** |
| Invite friends | **Organizer dashboard → Event details & invite → Copy link** |
| Join and share availability | Open the invite → **Share availability → Add the times you’re free by hand** |
| Review suggestions and confirm a time | **Organizer dashboard → Schedule event** |
| See the confirmed time or leave | **Invite page → Final time** or **Event details → Leave event** |
| RSVP, group chat, and direct messages | **Event page → RSVPs & chat** |
| See group availability or manage your calendar | **Event page → Group calendar**, or **My events → My calendar** for your Google Calendar |