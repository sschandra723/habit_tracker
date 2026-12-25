# 🌌 HabitTracker

Pick a habit and a constellation. Each day you keep the habit, one of its real stars lights up, until the whole figure is yours.

**[Open the app](https://habit-tracker-constellation.vercel.app)** or **[look around the demo](https://habit-tracker-constellation.vercel.app/demo)**, which needs no account.

![Today's habits beside the night sky, with Perseus partly lit](docs/today.webp)

## What it does

- **One star a day.** Eleven real constellations, from Crux (5 days) to Ophiuchus (150 days). Missing a day ends the streak, but nothing you've lit goes out.
- **One sky behind everything.** It's drawn live from 5,000 real stars, follows the clock from dusk to dawn, and turns as you move through the app. You can drag it, zoom it and look up any star.
- **Only the days you choose.** A Monday, Wednesday and Friday habit isn't broken by a Tuesday.
- **Time off.** Pause one habit or all of them for exams, a trip or a cold, and every streak waits.
- **Counting.** Eight glasses of water, or 50 push-ups ten at a time: the ring closes a little with each press, and the star lights when it's full.
- **Reminders.** A notification at the time you pick, even when the app is closed, with a button that marks the day right there. Or put it in your own calendar.
- **Forgiving.** Forgot to mark it? Fill in the day. Pressed the wrong one? Take it back. Forgot your password? Get a link by email.
- **Never loses a day.** The app opens and marks days without a connection, or while the server is asleep, and saves them as soon as it can.
- **Insights.** A whole year at a glance, your hardest weekday, and how each habit is holding up.
- **Yours to keep.** Save a finished constellation as a picture, and download everything as a spreadsheet.
- **For everyone.** Night and day themes, everything reachable from the keyboard, labels for screen readers, and it calms down if your device asks for less motion.

| The whole sky, at dusk | A year of habits |
| --- | --- |
| ![A map of the sky with five constellations lit in gold](docs/sky.webp) | ![A year of dots, a chart of weekdays and a table of habits](docs/insights.webp) |

![The app on three phones: today, a habit's calendar, and a constellation that has just been finished](docs/phone.webp)

The day theme is the same sky in daylight. Ordinary stars fade to a glint, the ones you've lit keep shining, and the light moves from sunrise to evening with your clock.

![A habit's page in the day theme](docs/habit-day.webp)

## How it's built

| | |
| --- | --- |
| Frontend | React 19, React Router and Vite. The sky is plain Canvas 2D, and there are no UI or animation libraries. Hosted on Vercel. |
| Backend | Java 21, Spring Boot, Spring Security with JWT, and Spring Data JPA. Hosted on Render. |
| Database | PostgreSQL on Supabase |

A few decisions worth knowing about:

- **The browser decides what day it is.** Dates travel as plain `YYYY-MM-DD` in local time. A server in another time zone would put a tick made at half past midnight in India on the day before.
- **Marks go through an outbox** (`src/lib/outbox.js`). They show at once, are kept on the device, and are retried until the server has them.
- **Streak rules are written once and tested twice.** Java and JavaScript both have to pass the cases in [`streak-cases.json`](habit_tracker/src/test/resources/streak-cases.json).
- **Every habit is looked up together with its owner** (`HabitRepository.requireOwned`), so someone else's habit looks the same as one that doesn't exist.
- **Notifications without a service in between.** The server encrypts and signs each one itself (`util/WebPush.java`, following RFC 8291 and RFC 8292), so only the browser it's for can read it.
- **The tables are shut to everyone else.** Supabase puts a web API in front of a database. This app doesn't use it, so row level security is on without any rules that let someone in (`service/TableGuard.java`).

## Run it yourself

You need [Docker](https://docs.docker.com/get-started/get-docker/) and [Node](https://nodejs.org) 22 or newer.

```bash
docker compose up          # the database, and the server on localhost:8080
```

Then, in another terminal:

```bash
cd habit_frontend
npm install
npm start                  # the app on localhost:3000
```

To run the server without Docker, use Java 21, set the variables below and run `./mvnw spring-boot:run` in `habit_tracker`.

### Settings

| For | Variable | |
| --- | --- | --- |
| Backend | `DB_URL` | For example `jdbc:postgresql://localhost:5432/postgres` |
| Backend | `DB_USERNAME`, `DB_PASSWORD` | |
| Backend | `DB_SSLMODE` | `require` unless you set it. Use `disable` for a local database. |
| Backend | `JWT_SECRET` | At least 32 characters, and kept secret |
| Backend | `CORS_ORIGINS` | Other addresses the frontend is served from, separated by commas. The live one is always allowed. |
| Backend | `PORT` | `8080` unless you set it |
| Backend | `APP_URL` | Where the app is, for links in emails. The live one unless you set it. |
| Backend | `MAIL_URL`, `MAIL_KEY` | See [Sending email](#sending-email). Without them there's no "Forgot your password?". |
| Frontend | `REACT_APP_API_URL` | Where the backend is. `http://localhost:8080` unless you set it. |

### Sending email

"Forgot your password?" sends a link, and free Render servers can't send email themselves. A small script in a Google account can, up to 100 a day. The emails come from that account's address, so you may want to make one just for this.

1. Open [script.google.com](https://script.google.com), start a new project, and replace what's there with [`docs/mail-script.js`](docs/mail-script.js).
2. Under **Project Settings**, add a script property called `KEY`. Its value is a long password that you make up.
3. Press **Deploy**, then **New deployment**, and choose **Web app**. Set **Execute as** to *Me* and **Who has access** to *Anyone*. Google asks you to allow it to send email as you, and warns that it hasn't checked the script, because you've only just made it.
4. Give the server two settings: `MAIL_URL` is the address of the web app, and `MAIL_KEY` is the password from step 2.

"Forgot your password?" shows up on the sign-in page once the server has restarted.

### Living on free hosting

Everything here runs on free plans, which switch things off when they're not used:

- **Render** puts the server to sleep after 15 minutes. The app opens without it, says that it's waking up, and holds on to whatever you do until it's ready. For reminders, the server asks the database to wake it a few minutes ahead (`service/AlarmClock.java`), which works on Supabase because it comes with `pg_cron` and `pg_net`.
- **Supabase** pauses the database after about a week, and the server can't start without it. Vercel calls [`keep-awake.js`](habit_frontend/api/keep-awake.js) once a day so that it's never unused for that long. If it does get paused, resume it from the Supabase dashboard.

### Tests

```bash
cd habit_frontend && npm run lint && npm test     # the frontend by itself
cd habit_tracker && ./mvnw verify                 # the backend by itself
cd habit_frontend && npm run build && npm run test:browser   # both, in real browsers, with docker compose up
```

GitHub runs all three on every push. It also starts the new version on a database made by the first one, because that's what happens when it goes live, and has Supabase's own database wake the server for a reminder.

## API

Send the access token as `Authorization: Bearer …`. It lasts 15 minutes; the refresh token lasts a week and is replaced each time it's used. Errors look like `{ "message": "…", "status": 400 }`.

| | |
| --- | --- |
| `POST /api/auth/signup` | Create an account and get tokens |
| `POST /api/auth/login` | Get tokens |
| `POST /api/auth/refresh` | Swap a refresh token for a new pair |
| `GET /api/auth/options` | Whether this server can send a link to someone who forgot their password |
| `POST /api/auth/forgot`, `/reset` | Send that link, and choose a new password with it |
| `GET /api/users/me` | Who's signed in |
| `PATCH /api/users/me` | Change your name |
| `POST /api/users/me/password` | Change your password, and sign out everywhere else |
| `GET /api/habits` | Every habit, with its days, pauses and constellations |
| `POST /api/habits` | Create a habit |
| `PUT /api/habits/{id}` | Change its name, note, weekdays or what it counts |
| `POST /api/habits/pause`, `/start-again` | Pause some habits or all of them, and end the pause |
| `PUT /api/habits/{id}/reminder` | Be reminded at a time of day. `DELETE` turns it off |
| `PATCH /api/habits/{id}/constellation` | Work towards another constellation |
| `DELETE /api/habits/{id}` | Delete it, and its days |
| `PUT /api/logs/{id}/days/{date}` | Keep a day. With `?amount=3`, say how much was done |
| `DELETE /api/logs/{id}/days/{date}` | Take a day back |
| `POST /api/reminders/devices`, `/devices/forget`, `/test` | Show reminders on this device, stop, or send one now |
| `POST /api/reminders/keep` | The button on a reminder, with the token that came with it |

## Where the stars come from

Positions, brightness and colours are from the Hipparcos catalogue, and the figures and star names from [d3-celestial](https://github.com/ofrohn/d3-celestial) by Olaf Frohn, used under its [BSD 3-Clause licence](habit_frontend/public/star-data-licence.txt). [`build-sky-data.py`](habit_frontend/scripts/build-sky-data.py) turns them into the two small files the app loads.
