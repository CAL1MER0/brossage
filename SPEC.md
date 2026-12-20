# Brossage — requirements, version 1

Status: draft for review · 20 December 2026

## 1. Purpose

A web app on an iPhone propped up at the bathroom sink. It guides a 7-year-old who can't read yet through 3 minutes of brushing with a manual toothbrush. It talks her through each step, shows which part of the mouth to brush, and logs every session.

App language: French. Spoken instructions are the main channel; pictures support them; the child never needs to read text.

## 2. Users

| User | What they do |
|---|---|
| Child (7, can't read yet) | Taps Start, and Pause/Resume if needed. Everything else is spoken or shown as pictures. |
| Parent | Looks at the calendar, changes settings, can stop a session. |

## 3. Brushing sequence (KAI method)

Three phases of 1 minute each, 10 zones, **180 seconds in total (fixed)**. The order is always the same. Zones can't be skipped.

| # | Phase | Zone | Time | Movement |
|---|---|---|---|---|
| 1 | Chewing surfaces | top right | 15 s | back and forth |
| 2 | Chewing surfaces | top left | 15 s | back and forth |
| 3 | Chewing surfaces | bottom left | 15 s | back and forth |
| 4 | Chewing surfaces | bottom right | 15 s | back and forth |
| 5 | Outer surfaces, teeth together | right side, from the back to the middle of the front teeth | 30 s | small circles, top and bottom at once |
| 6 | Outer surfaces, teeth together | left side, from the back to the middle of the front teeth | 30 s | small circles, top and bottom at once |
| 7 | Inner surfaces | top right | 15 s | sweep from gum to tooth; brush upright for the front teeth |
| 8 | Inner surfaces | top left | 15 s | same |
| 9 | Inner surfaces | bottom left | 15 s | same |
| 10 | Inner surfaces | bottom right | 15 s | same |

- "Left" and "right" always mean **the child's** left and right.
- The sequence and every spoken line are stored as **data, not code**, so they can change after the dentist's review without reprogramming.

## 4. Brushing screen

- **Start screen:** one big Start button, recognisable without reading (picture of a toothbrush). On iPhone, this tap is also what allows the app to play sound.
- A short spoken intro, not counted in the 3 minutes, then the timer starts.
- **Mouth picture:** 2D drawing of the upper and lower teeth, **mirrored** so her right side is on the right of the screen, like a mirror. The current zone and surface (top, outside or inside of the teeth) are highlighted. A small animated toothbrush shows the movement. To be checked with her on the first prototype.
- **Progress for a non-reader:** a ring that fills up over the 3 minutes, plus 3 icons for the 3 phases.
- A short sound at each change of zone.
- The **screen stays on** for the whole session.
- **Pause:** big button. It stops the timer and the voice. On resume, the app gives a short reminder of where she is (e.g. « Le dessus des dents du fond, en haut à droite ») and continues with the time left in that zone.
- The pause screen also has a **Stop** button for the parent. Stopping ends the session and logs it as interrupted.
- No skip button.

## 5. Voice

- Uses the **iPhone's built-in speech** (text-to-speech) in French. In the settings, the parent picks the voice and speed from the French voices installed on the phone.
- Short sentences, addressing her as "tu", friendly tone.
- Each zone gets one instruction at its start. The two 30-second zones also get a cue halfway through.
- **Encouragement** at each phase change, plus an occasional extra line picked at random so it doesn't sound the same every time.
- Optional: her first name, entered in the settings and used in the greeting and the congratulations. It is stored only on the phone, never in the code.

### Draft script (for the dentist to check)

| When | Spoken text |
|---|---|
| Intro (before the timer) | « Coucou {prénom} ! On se brosse les dents pendant trois minutes. Prête ? C'est parti ! » |
| Zone 1 | « D'abord, le dessus des dents du fond. En haut, à droite. Fais des allers-retours. » |
| Zone 2 | « En haut, à gauche. » |
| Zone 3 | « En bas, à gauche. » |
| Zone 4 | « En bas, à droite. » |
| Zone 5 | « Bravo, une minute de faite ! Maintenant, serre les dents et fais des petits ronds sur l'extérieur. Côté droit, en commençant par le fond. » |
| Zone 5, at 15 s | « Avance doucement vers les dents de devant. » |
| Zone 6 | « Côté gauche maintenant, depuis le fond. Toujours des petits ronds. » |
| Zone 6, at 15 s | « Continue jusqu'aux dents de devant. » |
| Zone 7 | « Plus qu'une minute ! Ouvre grand la bouche. On brosse l'intérieur : balaie du rouge vers le blanc, de la gencive vers la dent. En haut, à droite. » |
| Zone 7, halfway | « Pour les dents de devant, mets ta brosse debout. » |
| Zone 8 | « En haut, à gauche. » |
| Zone 9 | « En bas, à gauche. Pour les dents de devant, brosse debout. » |
| Zone 10 | « Et pour finir, en bas, à droite. » |
| End | « Bravo {prénom}, c'est fini ! Tes dents sont toutes propres. Tu peux cracher le dentifrice. » |
| Resume after pause | « On continue ! » + a short reminder of the current zone (one per zone, see data/sequence.json) |
| Random encouragement (at most once per phase, when nothing else is being said) | « Super ! » · « Continue comme ça ! » · « Tu brosses très bien ! » · « Bien joué ! » |

Questions for the dentist: is the sequence right, are the movements right for a 7-year-old, and should she rinse after brushing or only spit? Toothpaste amount is a possible extra line for the intro.

## 6. Log

An entry is created when a session starts and updated when it ends, so a session cut short (app closed, phone locked) is still recorded.

| Field | Content |
|---|---|
| id | unique identifier |
| child | the child's profile (only one, created automatically) |
| started / ended | date and time |
| slot | morning (before 15:00) or evening (from 15:00) |
| time brushed | seconds actually brushed, pauses excluded |
| status | finished, or interrupted (Stop button, or the app was left mid-session) |

- **Calendar** (parent): month view. Each day shows a morning marker and an evening marker: green = finished, orange = interrupted, empty = nothing. Tap a day to see its entries. Arrows move between months.
- **Backup:** export the log to a file (CSV to read, JSON to re-import), and import from a JSON file, for example on a new phone.

## 7. Settings (parent)

- Voice and speed, with a "test the voice" button
- Child's first name (optional)
- Export and import the log

## 8. Platform

- Web app for iPhone (Safari), **added to the home screen**. Works offline after the first load.
- No server and no account: all data stays on the phone.
- Hosted as static files over HTTPS. Proposed: GitHub Pages. The code contains no personal data.

## 9. Prepared for later changes (not built in version 1)

| Likely change | How version 1 prepares for it |
|---|---|
| Log shared between both parents' phones | Each entry has a unique id and timestamps, so phones can merge logs later. Storage sits behind one interface, so a sync server can be added without changing the screens. |
| Several children | Every entry already records which child it belongs to. |
| Recorded voice | Each spoken line has an id, and the voice is behind one interface, so recordings can replace the built-in speech line by line. |
| Gamification (streaks, rewards) | The log already holds the data needed. |
| Script changes after the dentist's review | The sequence and script are a data file. |

## 10. Not in version 1

Parent step, skipping, reminders and notifications, gamification, several children, syncing, recorded voice, native app.

## 11. To test early on her iPhone (prototype first)

1. The voice speaks on time, in the home-screen app as well as in Safari.
2. Whether the iPhone's silent switch mutes the voice.
3. How good the French voices sound, and whether better voices downloaded in the iPhone settings (Accessibility › Spoken Content › Voices) are available to the app.
4. The screen stays on for the full 3 minutes.
5. The log survives closing the app and restarting the phone.
6. She understands the mouth picture: the mirror view, and which surface to brush.

## 12. Still open

- Dentist review of the sequence and script.
- Hosting: GitHub Pages under the parent's GitHub account, or something else.
