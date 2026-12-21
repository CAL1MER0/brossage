# Brossage

A web app for iPhone that guides a child through 3 minutes of tooth brushing, in French. A voice explains each step, a picture of the mouth shows where to brush (little germs disappear and the teeth turn light blue), and every session is logged in a calendar.

See [SPEC.md](SPEC.md) for the requirements.

## Install on the iPhone

1. Open the app's address in **Safari**.
2. Tap **Share**, then **Add to Home Screen**.
3. Open it from the home screen from then on. It works offline (the chosen voice is kept on the phone), and the log is kept on the phone.

## Changing what the voice says

Every spoken line, and when it is said, is in [`data/script.json`](data/script.json):

- `lines`: every sentence, by id;
- `pools`: lists of wordings of the same kind (encouragement, germs, advice, movement reminders, endings…); the app picks one at random and doesn't repeat it in the same session;
- `phases` → `zones` → `timeline`: for each zone, at which second (`at`) a line is said, either one of the wordings in `say` or one from a `pool`. `keep` marks lines that are never dropped (where to brush, the countdown); `fill` marks slots that may become a piece of advice;
- `intro`: greetings of the day (by weekday, `0` = Sunday), special days (`MM-DD`) and the birthday.

The voice is made of recordings, so a changed line needs its sound files made again:

```sh
pip install -r tools/voices/requirements.txt   # and ffmpeg
python tools/voices/make_voices.py --models DIR  # DIR: Kokoro model files v1.0
```

This writes `audio/<voice>/<id>.mp3` for the three voices and `audio/voices.json` (length and fingerprint of each file). Then increase the version in `js/version.js`, `sw.js` and `package.json` so phones fetch the new files.

## Structure

| Path | Role |
|---|---|
| `index.html`, `css/app.css` | Screens and styles |
| `js/main.js` | Start-up and the brushing session (timer, voice, sounds, log) |
| `js/session.js` | Timing engine (no screen or sound: unit-tested) |
| `js/talk.js` | What the voice says and when: picks wordings, places lines without overlap (unit-tested) |
| `js/voice.js` | Plays the recordings; keeps the chosen voice on the phone for offline use |
| `js/speech.js` | The phone's built-in voice, only if a recording can't be played |
| `js/sound.js` | The "ting" and the end fanfare (made in the app, no files) |
| `js/mouth.js` | Mouth picture, mirrored (her right is on the right of the screen) |
| `js/store.js`, `js/backup.js` | Log, child profile and settings on the phone; export and import |
| `js/journal.js`, `js/settings.js` | Calendar and settings screens |
| `tools/voices/` | Makes the recordings |
| `sw.js` | Offline cache |

## Development

No build step: the files are served as they are.

```sh
npm run serve        # http://localhost:8080
npm test             # unit tests (Node 20+)
npm run e2e          # full run in Chromium emulating an iPhone (needs Playwright)
npm run icons        # re-render the PNG icons from icons/icon.svg (needs Playwright)
```

### Trying a version before it goes live

A copy of the app placed in a `preview/` folder (served at `…/brossage/preview/`) keeps its own
calendar, settings and offline files (`brossage-test.*` instead of `brossage.*`, see `js/env.js`
and `sw.js`) and shows "copie de test" next to the version number in Settings. To let someone try a
new version on their phone: copy the app files into `preview/` on `main`, rename the copy in its
`index.html` and `manifest.webmanifest` (e.g. "Brossage test"), and delete the folder once the
version is live.

