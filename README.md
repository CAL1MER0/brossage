# Brossage

A web app for iPhone that guides a child through 3 minutes of tooth brushing, in French. A voice explains each step, a picture of the mouth shows where to brush, and every session is logged in a calendar.

See [SPEC.md](SPEC.md) for the requirements.

## Install on the iPhone

1. Open the app's address in **Safari**.
2. Tap **Share**, then **Add to Home Screen**.
3. Open it from the home screen from then on. It works offline, and the log is kept on the phone.

## Changing what the voice says

All spoken text and the timing of each zone are in [`data/sequence.json`](data/sequence.json):

- `say`: said when a zone starts;
- `short`: reminder said after a pause;
- `cues`: hints said `at` a number of seconds into the zone;
- `encourageAt`: when an encouragement may be said (one per phase, picked at random);
- `{name}`: replaced by the child's first name (or removed if there is none).

After a change, increase the version in `js/version.js`, `sw.js` and `package.json` so phones fetch the new files.

## Structure

| Path | Role |
|---|---|
| `index.html`, `css/app.css` | Screens and styles |
| `js/main.js` | Start-up and the brushing session (timer, voice, log) |
| `js/session.js` | Timing engine (no screen or sound: unit-tested) |
| `js/mouth.js` | Mouth picture, mirrored (her right is on the right of the screen) |
| `js/speech.js` | Built-in voice; lines have ids so recordings can replace it later |
| `js/store.js`, `js/backup.js` | Log, child profile and settings on the phone; export and import |
| `js/journal.js`, `js/settings.js` | Calendar and settings screens |
| `sw.js` | Offline cache |

## Development

No build step: the files are served as they are.

```sh
npm run serve        # http://localhost:8080
npm test             # unit tests (Node 20+)
npm run e2e          # full run in Chromium emulating an iPhone (needs Playwright)
npm run icons        # re-render the PNG icons from icons/icon.svg (needs Playwright)
```
