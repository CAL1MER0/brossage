# Brossage — requirements, version 2

Status: agreed · 21 December 2026. Version 0.2 is built, tested (section 11) and live since 21 December 2026, replacing version 1 (the prototype). The calendar and the name from version 1 are kept. Version 0.3 (section 13) went live on 21 December 2026, and version 0.4 (section 14) replaced it the same day. Version 0.5 (section 15, new voices) went live on 26 December 2026.

## 0. What changes from version 1

Feedback from the first test with her: it works well. Five things to improve:

| # | Feedback | What version 2 does | Section |
|---|---|---|---|
| 1 | The voice sounds robotic. | Replace the iPhone's built-in voice with a natural synthetic voice, possibly a cartoon character, chosen from samples. | 5 |
| 2 | Too many silences: instructions should come back gently, with encouragement, for a continuous flow. | Every zone gets a planned timeline of reminders and encouragement, each with several wordings. | 6 |
| 3 | It could be more fun and vary a little. | Greetings and endings that change with the day of the week, morning or evening, and special days. | 7 |
| 4 | The colour should fill in progressively as she brushes. | Little germs on the surfaces being brushed, which disappear as she brushes, from back to front; clean teeth turn light blue and stay that way. | 4 |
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

**Fixed, with no controls:** always exactly 3 minutes; no speeding up, no skipping, no jumping ahead. The voice and the "ting" are always on; there is no switch to turn them off. The only sound control is the phone's own volume. (The timeline, speed and sound switch in the mock-up exist only to try the mock-up.)

### 4.1 Progressive colour (changed)

Decided: **little germs** that she brushes away, and a solid **clean colour** that stays. Mock-up to try: [brushing screen mock-up](https://claude.ai/artifact/CHQk5AruU7rJLt8tf6csRv) (play, timeline, speed, dirt style, sounds).

| State | Look |
|---|---|
| Not brushed yet | white tooth with **little green germs** with faces, **only on the surfaces of the current phase**. They vary: one big germ, two small ones, a big and a small one, or three tiny ones; anywhere on the tooth, some over its edge, a few teeth without any; different shapes, shades, eyes, smiles and tilts (chewing surfaces in phase 1, outer sides in phase 2, inner sides in phase 3) |
| Current zone | **orange outline, blinking gently** (about once a second; not a hard flash), the same orange as the current phase icon, so it doesn't look like the blue of clean teeth |
| Being brushed now | the dirt under and around the brush fades away (germs shrink and look surprised) |
| Brushed | **light blue, solid** (the blue of version 1), with a sparkle as it turns clean; stays blue to the end |

The zone being brushed gets clean **step by step, from the back to the front, in time with the brush**:

How each zone is cut into steps:

| Zones | View | Steps, back to front | Time per step |
|---|---|---|---|
| Chewing (1–4) | open mouth | the 3 back teeth (molars) | 5 s |
| Outer (5–6) | teeth together, from the front | the 6 teeth of that side, top and bottom together | 5 s |
| Inner (7–10) | open mouth | the inner edge, growing from the back tooth to the middle | continuous over 15 s |

Over the 3 minutes she sees the whole mouth get clean:

- Phase 1 (open-mouth view): germs only on the chewing surfaces of the 12 back teeth; each tooth turns light blue as it is done.
- Phase 2 (front view): germs appear on the outer sides (top and bottom); each pair of teeth turns light blue as the brush passes.
- Phase 3 (open-mouth view): the back teeth are still blue and the outer edges show as a blue line (done in phase 2). Germs appear only on the inner edges; the edge turns blue as the brush sweeps it, and the front teeth turn blue when their inner side is done.
- At the end, every tooth is light blue, with sparkles. From version 0.3: shiny white instead (section 13).

### 4.2 Toothbrush: direction and size (changed)

- **Held like a real brush:** the handle always points towards the front of the mouth (where the brush comes out between the lips). The head is on the tooth being brushed and moves from the back to the front, with the handle in front of it.
  - Open-mouth view: the handle points from the head towards the front middle of that jaw (the lips).
  - Front view (teeth together): the head is on the back teeth and the handle points towards the middle and out of the mouth, slightly angled so it doesn't hide the teeth still to brush. From version 0.3 the brush stays horizontal up to the front teeth (section 13).
  - Inner surfaces of the front teeth: the brush turns upright, as the voice says.
  - Inner surfaces of the back teeth: from version 0.4 the head is seen from the side, bristles towards the teeth (section 14).
- **Bigger:** about twice the current size. The head covers about one big molar, the handle is thicker, and a white outline makes it stand out on the pink and red.
- The movement animation stays: back and forth (chewing), small circles (outer), sweeping from gum to tooth (inner). From version 0.4 the circles reach the gums (section 14).
- I'll send you screenshots of every zone before uploading.
- Shown in the mock-up (link in 4.1): head about 54 × 27 (was 42 × 20), handle about 168 × 15 (was 110 × 11), white outline and a soft shadow, not see-through.

### 4.3 Sounds while brushing (new)

Decided: only a soft **"ting"** with the sparkle when a tooth turns clean (about every 5 seconds), and a short fanfare at the end. Made in the app itself (no sound file), kept soft so the voice stays clear.

Background music and a brushing noise were tried in the mock-up and are **left out** of this version (not built at all). Music may come back later as an option.

## 5. Voice (changed)

### 5.1 How the voice is made

- **Sound files instead of the iPhone's built-in voice.** Every sentence is generated in advance with a natural synthetic voice (Google's Chirp 3 HD voices from version 0.5, section 15; the free Kokoro engine before) and included in the app as a small audio file. It works offline, and sounds the same on every phone.
- A **character effect** (higher, lower, robot…) can be applied to the voice. Samples to listen to: [voice samples page](https://claude.ai/artifact/EUauJXrTCEft1tVsiA6Bhm).
- Because the timing of every file is known in advance, the talking can be planned so that nothing overlaps and there are no long silences (section 6).
- Size: 180 short files per voice, about 2.8 MB per voice. The chosen voice is kept on the phone for offline use.
- Changing a sentence means generating its file again. I do that, then upload a new version; it can't be done from the phone.
- If a file can't be played, that sentence is left out; the picture still shows where to brush. The iPhone's built-in voice is never used (it once started talking over the chosen voice, 21 December).
- Settings: the voice picker becomes a choice among the three voices. No volume setting (the phone's volume buttons do that) and no speed setting: speed is decided when the files are generated.

### 5.2 Decisions needed

- **Decided: three voices to choose from**, each child picking one in the settings. About 15 MB in total. Up to version 0.4, all three start from the Kokoro engine (model files v1.0), French voice `ff_siwis`, speed 0.95, loudness normalised to −16 LUFS (from version 0.5: Google voices, section 15):

  | Voice | Status | Recipe |
  |---|---|---|
  | **Naturelle** | chosen (round 1) | no effect |
  | **Souris** | chosen (round 1) | pitch and voice size raised 8 semitones, tempo ×1.08 |
  | **Robot** | chosen (round 4, option 1) | male voice: `ff_siwis` made male with Praat "Change gender" (resonances ×0.84). Then: melody flattened to one note at 150 Hz (Praat); half dry, half ring-modulated at 30 Hz; 6 ms echo; treble +4 dB; square-wave beeps (880 → 660 Hz, 660 → 990 Hz) before the introduction and after the goodbye, not on every line |
- The natural voice's intonation is limited by the free engine. Voices with native French (or Swiss French) intonation would need an online service such as Google or Microsoft (account and key); the mouse and robot effects work on any voice.
- **Decided: her first name is shown on screen only, not spoken** (for example « Bravo, [prénom] ! » on screen). With sound files, the name would have to be generated as a file and would sit, as audio, on a public website. The name stays only on the phone.

## 6. Script: a continuous, gentle flow (changed)

- **Talking roughly every 3–5 seconds**, never more than about 5 seconds of silence. Short sentences with small pauses, not non-stop chatter.
- Each zone follows a **timeline**: where and how at the start, then gentle reminders that say the same thing in other words, then encouragement or progress.
- Every line has **3–4 different wordings**, picked at random without repeating in the same session, so it never sounds the same twice in a row.
- **Progress lines:** "une minute de faite", "plus qu'une minute", "encore dix secondes", "dernière dent !" and similar.
- **Advice (new):** about four short tips per session, in place of an encouragement or germ line: « N'appuie pas trop fort », « Ne mâchouille pas ta brosse », « Respire tranquillement par le nez »… (8 tips in the script).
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

The full script (all zones, all wordings) is written: [script du brossage](https://claude.ai/artifact/8hBSMTg6XMASVkyCW6xE8Q). You and the dentist review it before the sound files are made.

## 7. Daily variety (new)

Elements that change with the day; the rest stays the same each time, so the routine stays familiar.

| Element | Varies by | Examples |
|---|---|---|
| Greeting | day of the week, morning or evening | « Joyeux lundi ! », « Vendredi, bientôt le week-end ! »; morning: « Bien dormi ? On réveille les dents ! »; evening: « On fait les dents toutes propres pour la nuit. » |
| Special days | date | New Year (31 December, 1 January); her birthday **only if a date was entered** in the settings (optional, kept on the phone). Nothing religious: no Christmas. |
| Ending | random, from about 10 | « Tes dents brillent comme des étoiles ! », « Bravo, mission accomplie ! » |
| Encouragement | random, see section 6 | |

Same greeting all day; the others change each time.

**Decided extras:**
- **A nod to the log:** in the evening, « Tu t'es aussi brossé les dents ce matin, bravo ! » if the morning session was completed.
- **Birthday greeting**, only when a birthday has been entered (the field is optional).
- Not in this version: the "Le savais-tu ?" fun fact.

## 8. Log, settings, platform: unchanged

- Log: entry per session (id, child, start and end, morning before 15:00 or evening, seconds brushed, finished or interrupted); calendar with sun and moon marks; CSV export; JSON backup and restore.
- Settings: child's first name (shown on screen), voice (section 5), export and import. **New:** optional birthday (day and month).
- Platform: web app on the iPhone home screen, offline, data only on the phone, hosted on GitHub Pages.

## 9. Prepared for later changes

| Likely change | How it's prepared |
|---|---|
| Log shared between both parents' phones | Entries have unique ids and timestamps; storage sits behind one interface. |
| Several children | Every entry records which child it belongs to. **Decided: one child in this version;** siblings later (one calendar each, a child picker on the start screen). |
| Gamification (streaks, rewards) | The log already holds the data needed. |
| Script changes | The script is a data file; changed lines need their sound files made again. |

## 10. Not in version 2

Parent step, skipping, reminders and notifications, gamification (beyond the light touches in section 7), syncing, native app, changing the voice's text from the phone, background music, brushing noise.

## 11. How we proceed

1. You agree this spec and answer the decisions below.
2. ~~You pick the voice~~: done (three voices).
3. ~~You try the visual mock-up and choose~~: germs and "ting" chosen (section 4.1, 4.3).
4. ~~I write the full script with all its wordings~~ ([script du brossage](https://claude.ai/artifact/8hBSMTg6XMASVkyCW6xE8Q)); ~~you review it~~ (the dentist still to come).
5. ~~I build the visual changes and send screenshots of every zone.~~
6. ~~I make the sound files, build everything and test it; upload version 0.2 once you say so~~: live on 21 December.

## 12. Decisions needed

Decided:

- Voice: Naturelle, Souris, male Robot (section 5.2). Natural voice: free engine for now; an online service stays an option.
- First name: on screen only, not in the voice (section 5.2).
- Visuals: little germs, only on the surfaces of the current phase; light blue that stays once clean; orange blinking outline for the current zone (section 4.1).
- Sounds: the "ting" only; no music, no brushing noise (section 4.3).
- Brush: as in the mock-up.
- No speed-up, no skipping, no on/off switch for the voice or the "ting" (section 4).
- Extras: evening nod to the morning session; birthday greeting only if a birthday was entered (optional). No fun fact (section 7).
- Talking: a short line every 3–5 seconds, to try (section 6).
- One child in this version (section 9).
- Script: reviewed; Christmas left out (nothing religious); a few tips added as fillers (section 6). The other questions at the end of the script kept their suggested answers: countdown and goodbye lines kept, « microbes ».

- Version 0.2 put live on 21 December.

Still open:

1. **Dentist review** of the sequence and the full script, still open from version 1. The script has a section of questions in French to show the dentist. One more question to add: should she brush the 6-year molars in a special way while they are coming in (they sit lower than the other teeth)?
2. **Voice fix on a real iPhone:** to confirm that the first start talks properly (section 13).

## 13. Version 0.3 (agreed and live 21 December, after your first tests of 0.2)

Mock-up: [proposals for version 0.3](https://claude.ai/artifact/7xTsBv4ifm3y16FBBvdYhZ).

- **Voice fix.** On the first start the sound sometimes stayed silent, and after stopping and starting again the iPhone's own voice spoke over the mouse voice. After the Start tap the iPhone can take a moment to switch its sound on; in that moment the app handed the sentence to the iPhone's built-in voice, which then spoke later. Now a sentence waits up to 3 seconds for the sound, and the built-in voice is never used: only the chosen voice is heard, one sentence at a time. Not yet confirmed on a real iPhone.
- **End picture:** after the 3 minutes the teeth turn shiny white, in a wave from the middle outwards; the light blue stays as a shade at the sides and as the outline (so they can't look like the white "not brushed yet" teeth), a little gloss on each tooth, a gleam of light gliding across now and then, light-blue twinkling stars.
- **Brush on the outer sides:** the handle is unchanged (towards the middle and out of the mouth), but the brush no longer turns upright on the front teeth: it gets slightly flatter towards the front (about 35° at the back teeth, 20° at the front teeth). In reality it stays horizontal on the outer side of the front teeth; upright is only for their inner side.
- **Restart:** a small « ↺ Recommencer » button on the pause screen, next to « Arrêter », **only during the introduction and the first 30 seconds of brushing**. A tap goes straight back to 3:00 and zone 1, with a start line (« Trois minutes de brossage. On y va ! ») and no day greeting again. The calendar keeps one session: the restarted one replaces the first try.
- **Birthday:** impossible dates (31 April, 30 February) can't be chosen; born on 29 February, she is celebrated on the 28th in other years.
- No birth year: not needed (the greeting only uses day and month), so it isn't asked.
- The picture's 24 teeth fit from about 6 to about 12 (the 12-year molars then make 28); the brushing zones stay the same.

## 14. Version 0.4 (agreed and live 21 December)

Mock-up: [proposals for version 0.4](https://claude.ai/artifact/4uYmEAJ7C5qyzkDhX2aSSW).

- **Updates by themselves** (first built as 0.3.1): a new version downloads in the background when the app is opened or comes back to the front, and the app switches to it as soon as she is on the start screen, never while brushing. 0.4 itself still needs the old "open, wait, close, open again" once; after that, no more.
- **Inner side of the back teeth:** the brush head is seen from the side, lying along the teeth with the handle towards the front: a narrow head with long bristles (about twice as long as the head is thick, drawn as fine strands). Two strokes a second: the tips start on the gum, stroke up to the side of the teeth, rest there a moment and go back. They touch the side of the teeth and never cover them. From the canine to the middle, the brush is shown as before (upright, seen from the bristles). The chewing surfaces are unchanged.
- **Outer sides, circles from gum to gum:** at the top and the bottom of each circle the bristles reach the same small way (5 points of the picture) onto the gum above and below, at every tooth. The front teeth are drawn bigger, so the circles grow towards the front (about 16 points tall at the back teeth, 39 at the front teeth; 12 everywhere in 0.3). Two circles a second (0.3: 1.6).

## 15. Version 0.5: new voices (chosen, tried in the test copy and live 26 December)

Samples: [Google's French voices](https://claude.ai/artifact/P9bdAsDDUoqjw2mXfSbp4c), [mouse and robot from them](https://claude.ai/artifact/3Uauee8HJHLZ1fhpr7BY8Z), [droid robots, round 5](https://claude.ai/artifact/3Csuu2t3MZggXTDfH19e8w).

- **Engine:** Google Cloud Text-to-Speech, "Chirp 3 HD" voices (French from France; there are no Swiss voices), speed 0.9. The files are made once, in advance: the app never talks to Google and still works offline. The whole script is about 7,000 characters per Google voice, about 14,000 in all (Google: free up to 1 million a month). The API key is restricted to Text-to-Speech and kept in the cloud environment's settings, never in the app or its code.
- **Naturelle:** the voice Leda, no effect.
- **Souris:** Leda, pitch and voice size raised 6 semitones (today's mouse: 8), tempo ×1.08 (round 6, option B).
- **Robot:** the man's voice Rasalgethi with the classic recipe (round 6, option C1): melody flattened to one note at 130 Hz; half dry, half ring-modulated at 30 Hz; 6 ms echo; treble +4 dB. Droid chirps (made in the tool, not copied from any film), a little quieter than the voice (−21 LUFS): a hello before the introduction (not after a restart), « bip-bip » at the start of each corner of the mouth, a happy trill before praise, a little fanfare before the bravo. Today's two beeps at the start and the end are gone.
- Checked with a speech recogniser, line by line: for about 30 lines it understood worse than the old voice, two more takes were asked from Google and the clearest kept. In the end it misheard fewer words than with the old voices (Naturelle 16.6 % instead of 19.4 %, Robot 18.4 % instead of 21.7 %; it struggles with very short lines, so only the comparison counts). Pauses inside a line are at most 0.45 s; the voices still speak a little more slowly than before (about 108 s of talking in the 3 minutes instead of 90), with the same number of lines and never more than 4 s of silence.
- All three at the same loudness (−16 LUFS). The loudest peaks are now brought down smoothly by the limiter instead of being cut off (they were cut off before, mostly in the robot voice).
