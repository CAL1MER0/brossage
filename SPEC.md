# Brossage — requirements, version 2

Status: draft for review · 21 December 2026. Version 1 (the prototype tested on 21 December) is live; nothing in the app changes until this version is agreed.

## 0. What changes from version 1

Feedback from the first test with her: it works well. Five things to improve:

| # | Feedback | What version 2 does | Section |
|---|---|---|---|
| 1 | The voice sounds robotic. | Replace the iPhone's built-in voice with a natural synthetic voice, possibly a cartoon character, chosen from samples. | 5 |
| 2 | Too many silences: instructions should come back gently, with encouragement, for a continuous flow. | Every zone gets a planned timeline of reminders and encouragement, each with several wordings. | 6 |
| 3 | It could be more fun and vary a little. | Greetings and endings that change with the day of the week, morning or evening, and special days. | 7 |
| 4 | The colour should fill in progressively as she brushes. | Tooth-by-tooth fill from back to front: brushed parts solid, parts still to brush pulsing. | 4 |
| 5 | The toothbrush is held the wrong way in places, and it is too small. | The handle always points to the front of the mouth, and the brush is about twice as big. | 4 |

## 1. Purpose

A web app on an iPhone propped up at the bathroom sink. It guides a 7-year-old who can't read yet through 3 minutes of brushing with a manual toothbrush. It talks her through each step, shows which part of the mouth to brush, and logs every session.

App language: French. Spoken instructions are the main channel; pictures support them; the child never needs to read text.

## 2. Users

| User | What they do |
|---|---|
| Child (7, can't read yet) | Taps Start, and Pause/Resume if needed. Everything else is spoken or shown as pictures. |
| Parent | Looks at the calendar, changes settings, can stop a session. |

## 3. Brushing sequence (KAI method), unchanged

Three phases of 1 minute each, 10 zones, **180 seconds in total (fixed)**. The order is always the same. Zones can't be skipped. Within every zone the brush goes **from the back to the front**.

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
- The sequence and every spoken line are stored as **data, not code**.

## 4. Brushing screen

Unchanged from version 1: big Start button; short spoken intro not counted in the 3 minutes; mirrored 2D mouth (her right on the right of the screen); progress ring and 3 phase icons; a short sound at each change of zone; screen stays on; Pause with a short reminder on resume; Stop for the parent on the pause screen; no skip.

### 4.1 Progressive colour (changed)

The zone being brushed fills in **step by step, from the back to the front, in time with the brush**:

| State | Look |
|---|---|
| Still to brush, in the current zone | light colour, **pulsing gently** (about once a second; not a hard flash) |
| Being brushed now | bright, under the brush head |
| Brushed | **solid** colour, no pulsing |

How each zone is cut into steps:

| Zones | View | Steps, back to front | Time per step |
|---|---|---|---|
| Chewing (1–4) | open mouth | the 3 back teeth (molars) | 5 s |
| Outer (5–6) | teeth together, from the front | the 6 teeth of that side, top and bottom together | 5 s |
| Inner (7–10) | open mouth | the inner edge, growing from the back tooth to the middle | continuous over 15 s |

**Proposed addition:** zones already done keep a soft "clean" colour (for example light mint with a small sparkle), so she sees the whole mouth getting clean over the 3 minutes. On the front view (outer surfaces), the chewing zones aren't visible, so only the outer sides are marked there.

### 4.2 Toothbrush: direction and size (changed)

- **Held like a real brush:** the handle always points towards the front of the mouth (where the brush comes out between the lips). The head is on the tooth being brushed and moves from the back to the front, with the handle in front of it.
  - Open-mouth view: the handle points from the head towards the front middle of that jaw (the lips).
  - Front view (teeth together): the head is on the back teeth and the handle points towards the middle and out of the mouth, slightly angled so it doesn't hide the teeth still to brush.
  - Inner surfaces of the front teeth: the brush turns upright, as the voice says.
- **Bigger:** about twice the current size. The head covers about one big molar, the handle is thicker, and a white outline makes it stand out on the pink and red.
- The movement animation stays: back and forth (chewing), small circles (outer), sweeping from gum to tooth (inner).
- I'll send you screenshots of every zone before uploading.

## 5. Voice (changed)

### 5.1 How the voice is made

- **Sound files instead of the iPhone's built-in voice.** Every sentence is generated in advance with a natural synthetic voice (the Kokoro engine) and included in the app as a small audio file. It works offline, and sounds the same on every phone.
- A **character effect** (higher, lower, robot…) can be applied to the voice. Samples to listen to: [voice samples page](https://claude.ai/artifact/EUauJXrTCEft1tVsiA6Bhm) (naturelle, lutin, souris, nounours, robot).
- Because the timing of every file is known in advance, the talking can be planned so that nothing overlaps and there are no long silences (section 6).
- Estimated size: about 200 short files, around 5 MB, stored on the phone with the app.
- Changing a sentence means generating its file again. I do that, then upload a new version; it can't be done from the phone.
- If a file fails to play, the app falls back to the iPhone's built-in voice for that sentence.
- Settings: the voice picker becomes a choice among the voice(s) in the app, plus volume. Speed is decided when the files are generated.

### 5.2 Decisions needed

- **Decided: three voices to choose from**, each child picking one in the settings. About 15 MB in total. All three start from the Kokoro engine (model files v1.0), French voice `ff_siwis`, speed 0.95, loudness normalised to −16 LUFS:

  | Voice | Status | Recipe |
  |---|---|---|
  | **Naturelle** | chosen (round 1) | no effect |
  | **Souris** | chosen (round 1) | pitch and voice size raised 8 semitones, tempo ×1.08 |
  | **Robot** | round 4: male voice, base still to pick | male base, one of: (1) `ff_siwis` made male with Praat "Change gender" (resonances ×0.84); (2) blend 40% `ff_siwis` + 60% `im_nicola`; (3) blend 40% `ff_siwis` + 60% `am_michael`. Then: melody flattened to one note at 150 Hz (Praat); half dry, half ring-modulated at 30 Hz; 6 ms echo; treble +4 dB; square-wave beeps at the start (880 → 660 Hz) and end (660 → 990 Hz) |
- The natural voice's intonation is limited by the free engine. Voices with native French (or Swiss French) intonation would need an online service such as Google or Microsoft (account and key); the mouse and robot effects work on any voice.
- **Her first name in the voice?** With sound files, the name would have to be generated as a file too. I recommend leaving the name out of the voice and keeping it on screen ("Bravo Léa !"). Putting it in the app would put her name, as audio, on a public website.

## 6. Script: a continuous, gentle flow (changed)

- **Talking roughly every 3–5 seconds**, never more than about 5 seconds of silence. Short sentences with small pauses, not non-stop chatter.
- Each zone follows a **timeline**: where and how at the start, then gentle reminders that say the same thing in other words, then encouragement or progress.
- Every line has **3–4 different wordings**, picked at random without repeating in the same session, so it never sounds the same twice in a row.
- **Progress lines:** "une minute de faite", "plus qu'une minute", "encore dix secondes", "dernière dent !" and similar.
- Content stays within what the dentist validates: location, movement, encouragement. No new instructions.

**Example timeline: zone 1 (chewing surfaces, top right, 15 s)**

| Second | Type | Example (one of several wordings) |
|---|---|---|
| 0 | Where and how | « On commence en haut, à droite, sur le dessus des dents du fond. Fais des petits allers-retours. » |
| 6 | Gentle reminder | « Frotte bien le dessus, comme pour effacer. » |
| 10 | Encouragement | « Super, c'est tout propre ! » |
| 13 | Progress | « Encore un petit peu… » |

**Example timeline: zone 5 (outer surfaces, right side, 30 s)**

| Second | Type | Example |
|---|---|---|
| 0 | Where and how | « Une minute de faite ! Maintenant, serre les dents et fais des petits ronds sur l'extérieur, côté droit, au fond. » |
| 8 | Reminder | « Des petits ronds, tout doucement. » |
| 14 | Move forward | « Avance un peu vers l'avant. » |
| 19 | Encouragement | « Tu fais ça très bien ! » |
| 23 | Move forward | « Encore vers l'avant, jusqu'aux dents de devant. » |
| 27 | Progress | « Et… on change de côté ! » |

The full script (all zones, all wordings) is written once this spec is agreed, then reviewed by you and the dentist before the sound files are made.

## 7. Daily variety (new)

Elements that change with the day; the rest stays the same each time, so the routine stays familiar.

| Element | Varies by | Examples |
|---|---|---|
| Greeting | day of the week, morning or evening | « Joyeux lundi ! », « Vendredi, bientôt le week-end ! »; morning: « Bien dormi ? On réveille les dents ! »; evening: « On fait les dents toutes propres pour la nuit. » |
| Special days | date | Christmas, New Year; optional: her birthday (date entered in the settings, kept on the phone) |
| Ending | random, from about 10 | « Tes dents brillent comme des étoiles ! », « Bravo, mission accomplie ! » |
| Encouragement | random, see section 6 | |

Same greeting all day; the others change each time.

**Optional ideas (say which you want):**
- **"Le savais-tu ?"** a short fun fact about teeth at the end, a different one each day, from a list the dentist checks.
- **A nod to the log:** in the evening, « Tu t'es aussi brossé les dents ce matin, bravo ! » if the morning session was completed.

## 8. Log, settings, platform: unchanged

- Log: entry per session (id, child, start and end, morning before 15:00 or evening, seconds brushed, finished or interrupted); calendar with sun and moon marks; CSV export; JSON backup and restore.
- Settings: child's first name (shown on screen), voice (section 5), export and import.
- Platform: web app on the iPhone home screen, offline, data only on the phone, hosted on GitHub Pages.

## 9. Prepared for later changes

| Likely change | How it's prepared |
|---|---|
| Log shared between both parents' phones | Entries have unique ids and timestamps; storage sits behind one interface. |
| Several children | Every entry records which child it belongs to. **You mentioned testing with your kids:** if siblings will use it too, profiles could move into this version (one calendar each, a child picker on the start screen). |
| Gamification (streaks, rewards) | The log already holds the data needed. |
| Script changes | The script is a data file; changed lines need their sound files made again. |

## 10. Not in version 2

Parent step, skipping, reminders and notifications, gamification (beyond the light touches in section 7), syncing, native app, changing the voice's text from the phone.

## 11. How we proceed

1. You agree this spec and answer the decisions below.
2. You pick the voice with the kids.
3. I write the full script with all its wordings; you (and the dentist) review it.
4. I build the visual changes and send screenshots of every zone.
5. I make the sound files, build everything, test it, and upload version 0.2.

## 12. Decisions needed

1. **Voice:** which male base for the robot, 1, 2 or 3 (section 5.2). Natural voice: free engine for now; an online service stays an option.
2. **First name in the voice:** leave it out (recommended)? (section 5.2)
3. **Done zones keep a "clean" colour** across the mouth? (section 4.1)
4. **Optional extras:** fun fact at the end, nod to the morning session, birthday greeting? (section 7)
5. **How much talking:** is "every 3–5 seconds" right, or should it be calmer? (section 6)
6. **Several children in this version?** (section 9)
7. **Dentist review** of the sequence and the full script, still open from version 1.
