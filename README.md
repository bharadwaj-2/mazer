# Clinic queue · Appointment registration and notification

A two-screen appointment desk for a clinic in Raichur, Karnataka. A doctor registers patients and calls a numbered appointment. Waiting-room screens immediately show the called number, patient name and status. All examples and screenshots use fictional patients.

## Run locally

Install Node.js 22.12 or newer, npm and Git. Run these commands in a terminal.

```sh
git clone --single-branch --branch clinic-appointments https://github.com/bharadwaj-2/mazer.git clinic-appointments
cd clinic-appointments
npm ci
npm start
```

Open the [doctor desk](http://127.0.0.1:3000/) and the [waiting-room display](http://127.0.0.1:3000/display) in separate tabs or browser windows. The doctor's **Open waiting-room display** link also opens the second screen. The first run creates an empty queue automatically. Press Ctrl+C in the terminal to stop the server.

## Walk through an appointment

1. On the doctor desk, enter **Mira Rao** and **0000000000**. Choose **Register appointment**. On an empty queue, the first row shows **A-001** and **Waiting**.
2. Register a second fictional patient. While a patient is waiting, use the row actions to edit a typo or remove a registration. Deleting a row leaves its number retired.
3. On the waiting-room display, choose **Enable chime** if you want an audible notification. Open a second display to demonstrate the same call arriving in both windows.
4. Back at the desk, choose **Call** on Mira’s row. The doctor sees her in consultation. The display shows **Now calling**, **A-001** and **Mira Rao**. Upcoming patients appear by number.
5. Refresh the display while Mira is called. It restores the current appointment without replaying the chime. Choose **Mark completed** at the desk. The board shows the completed appointment until the next call, and the doctor can call the next waiting patient.

## Screenshots

The screenshots capture the same queue at the same moment. Dev Kumar has been called and two appointments are waiting.

### Doctor desk

![Doctor desk showing the registration form, Dev Kumar in consultation and the appointment list](screenshots/doctor.jpg)

### Waiting-room display

![Waiting room calling Dev Kumar, appointment A-002, with A-003 and A-004 up next](screenshots/display.jpg)

## Architecture and library choices

| Part | Responsibility |
| --- | --- |
| `server.js` | Serves the two HTML pages, handles HTTP requests and pushes a fresh display snapshot after a successful mutation. Uses Node's built-in HTTP server. |
| `queue.js` | Validates registration data, assigns numbers, enforces status transitions and calls KeshavSoft's table API. Produces a display snapshot that excludes mobile numbers. |
| `schemas/appointments.json` | Defines the fields used by the KeshavSoft appointments table. |
| `public/` | HTML, CSS and browser JavaScript for the doctor desk and waiting room. The desk uses Fetch for mutations. Displays subscribe with EventSource. Web Audio generates the optional chime. |
| `data/` | Local runtime storage. `appointments.json` holds patient records and `sequence.json` remembers the last reserved number. Runtime data is excluded from Git. |

**KeshavSoft integration.** The only application dependency is `@keshavsoft/kschema@1.18.1`. Its schema-aware JSON table API handles all four CRUD operations. The app calls `kschema.loadConfig({ DataPath, SchemaPath })`, selects `kschema.table("appointments")`, reads with `query.findAll()` and writes with `mutate.insertWithChecks()`, `mutate.updateWithChecks()` and `mutate.deleteWithChecks()`. See the [KeshavSoft repository](https://github.com/keshavsoft/kschema), the [implementation inspected](https://github.com/keshavsoft/kschema/tree/434a19cd2dd0831b1021b514a6b9c53757433b45/src/v18) and the [published npm package](https://www.npmjs.com/package/@keshavsoft/kschema).

**Calling rules.** A new appointment starts in **Waiting**. Only one appointment may be **Called** at a time, and only that appointment may become **Completed**. The server checks those rules on every request, including requests from multiple doctor tabs. Each write runs synchronously in one Node process. The library mutates a staged JSON copy and the app renames it into place only after success. Number reservation happens first, so an interrupted registration can leave a gap.

**Display updates.** Calling is an ordinary HTTP request from the doctor. Notifications flow from the server to the displays, so Server-Sent Events fit the one-way update without an extra dependency. Each new or reconnected display receives a snapshot from disk. Subsequent live calls can trigger the chime. Each window controls its own audio.

## Verify and debug

Run `npm test`. The integration test starts a real HTTP server with temporary JSON storage. It exercises invalid input, concurrent registrations, edit and delete, number reuse prevention, status conflicts, a live event without mobile numbers, and recovery after restarting the server.

| Symptom | Where to look |
| --- | --- |
| Calling returns HTTP 409 | Check the active consultation. Complete it before calling another waiting patient. |
| The board appears stale | Inspect `GET /api/display` for the latest snapshot. In the browser Network tab, `/api/events` should remain open to receive updates. |
| A call is visible but silent | Choose **Enable chime** on that specific display, then call a new appointment. Reloading a display restores the queue silently. |

The server listens on the local computer and has no staff authentication. Use fictional records for the assessment. Run one server process per data directory. Optional environment variables are `PORT` (default `3000`) and `DATA_DIR` (default `./data` beside the server).
