# 🌌 HabitTracker

Pick a habit and a constellation. Each day you keep the habit, one of its real stars lights up, until the whole figure is yours.

**[Open the app](https://habit-tracker-constellation.vercel.app)** or **[look around the demo](https://habit-tracker-constellation.vercel.app/demo)**, which needs no account.

![Today's habits beside the night sky, with Perseus partly lit](docs/today.webp)

## What it does

- **One star a day.** Eleven real constellations, from Crux (5 days) to Ophiuchus (150 days). Missing a day ends the streak, but nothing you've lit goes out.
- **One sky behind everything.** It's drawn live from 5,000 real stars, follows the clock from dusk to dawn, and turns as you move through the app. You can drag it, zoom it and look up any star.
- **Only the days you choose.** A Monday, Wednesday and Friday habit isn't broken by a Tuesday.
- **Forgiving.** Forgot to mark it? Fill in the day. Pressed the wrong one? Take it back.
- **Never loses a day.** The app opens and marks days without a connection, or while the server is asleep, and saves them as soon as it can.
- **Insights.** A whole year at a glance, your hardest weekday, and how each habit is holding up.
- **Yours to keep.** Save a finished constellation as a picture, add reminders to your own calendar, and download everything as a spreadsheet.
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
| Frontend | `REACT_APP_API_URL` | Where the backend is. `http://localhost:8080` unless you set it. |

### Living on free hosting

Everything here runs on free plans, which switch things off when they're not used:

- **Render** puts the server to sleep after 15 minutes. The app opens without it, says that it's waking up, and holds on to whatever you do until it's ready.
- **Supabase** pauses the database after about a week, and the server can't start without it. Vercel calls [`keep-awake.js`](habit_frontend/api/keep-awake.js) once a day so that it's never unused for that long. If it does get paused, resume it from the Supabase dashboard.

### Tests

```bash
cd habit_frontend && npm run lint && npm test     # the frontend by itself
cd habit_tracker && ./mvnw verify                 # the backend by itself
cd habit_frontend && npm run build && npm run test:browser   # both, in real browsers, with docker compose up
```

GitHub runs all three on every push. It also starts the new version on a database made by the first one, because that's what happens when it goes live.

## API

Send the access token as `Authorization: Bearer …`. It lasts 15 minutes; the refresh token lasts a week and is replaced each time it's used. Errors look like `{ "message": "…", "status": 400 }`.

| | |
| --- | --- |
| `POST /api/auth/signup` | Create an account and get tokens |
| `POST /api/auth/login` | Get tokens |
| `POST /api/auth/refresh` | Swap a refresh token for a new pair |
| `GET /api/users/me` | Who's signed in |
| `PATCH /api/users/me` | Change your name |
| `GET /api/habits` | Every habit, with its days and constellations |
| `POST /api/habits` | Create a habit |
| `PUT /api/habits/{id}` | Change its name, note or weekdays |
| `PATCH /api/habits/{id}/constellation` | Work towards another constellation |
| `DELETE /api/habits/{id}` | Delete it, and its days |
| `PUT /api/logs/{id}/days/{date}` | Keep a day |
| `DELETE /api/logs/{id}/days/{date}` | Take a day back |

## Where the stars come from

Positions, brightness and colours are from the Hipparcos catalogue, and the figures and star names from [d3-celestial](https://github.com/ofrohn/d3-celestial) by Olaf Frohn, used under its [BSD 3-Clause licence](habit_frontend/public/star-data-licence.txt). [`build-sky-data.py`](habit_frontend/scripts/build-sky-data.py) turns them into the two small files the app loads.
