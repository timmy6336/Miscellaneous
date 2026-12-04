# Rep Log

A workout tracker for Android: save routines, run them with suggested weights and reps, see your history, and get told what to train next.

## Features

### Hikes, runs, rides and more

Log any activity (hike, walk, run, ride, swim, row, climb, ski, sport, HIIT, yoga) by hand or from a **GPX file** (AllTrails website → your activity → Export; Strava, Garmin… too). With Health Connect on, activities other apps save there (**AllTrails**: Profile → Settings → Health Connect; Strava, Garmin, Samsung Health…) sync in automatically. Each one adds muscle fatigue from its distance, climbing, time and effort (a big hike counts about like a solid leg day), so recovery, routine suggestions and built workouts take it into account. They show on Home, in History and in the week's calories. They don't count towards your weekly workout plan or streak; those are for workouts.

### Body scans

Profile → Body scans: add the report from a smart scale or body scan (Fit Profile, InBody…). **Read a report** takes the PDF or a screenshot and reads it on the phone (pages rendered to images, Google ML Kit text recognition; nothing is uploaded), then shows the numbers to check before saving; or type them in. Scales that save body fat to Health Connect are picked up automatically. Each scan updates weight, body fat and your measured BMR (used for calorie estimates instead of a formula), and the screen shows change since the last and first scan (muscle, fat, body fat %), trends, and left/right muscle balance with advice when one side is 5%+ behind.

### Learning the moves

Every exercise and stretch has **Form tips** (what to focus on, what to avoid, how to breathe), hand-written for the main lifts and stretches and general for the rest. Tips and cautions buried in the database's steps are pulled out into callouts. **Watch a demo** opens a YouTube search in the app; **Pin a video** saves one you like so it plays right on that exercise (and from the stretch player).

### Built to make the habit easy

All of this is the **habit coach**, on by default for beginners. Turn it off in Profile → Plan & reminders for a plain routine tracker: routines as written, logging, progression and "what to train today" recommendations, without time-boxed sessions, streaks, feel buttons or nudges.

- **Train now**: one tap on the home screen gives today's whole session (warm-up, workout, cool-down) sized to the minutes you have: 10, 20, 30, 45, 60 or a routine's full length. Routines are cut down to fit (big lifts kept first); with no routine, one is built from what's rested.
- **First run in about a minute**: goal, where you train, which days and how long, reminders, then straight into a first workout. Beginners can take the **4-week starter plan** (2 × 20 min building to 3 × 30 min).
- **Weekly plan that forgives**: miss a planned day and the owed session moves to a free day ("make-up session") instead of the week being failed.
- **Reminders** (local, no account): on training days, a gentle "never miss twice" nudge the day after a miss, and an optional daily 2-minute stretch that starts when you tap it.
- **Consistency first**: days you showed up, week streaks and milestones. A stretch-only day counts as showing up.
- **Too easy / just right / too hard** after each exercise shapes next time's weight and reps, and every exercise has **easier and harder versions** (wall/incline push-up ← push-up → decline push-up).
- **Home-screen widget**: today's session, the week and your streak, with Train and Stretch buttons.
- **Health Connect** (optional): weight and resting heart rate come in from your scale and watch, watch heart rate during a workout improves the calorie estimate, and finished workouts are saved there.
- **Recipe Book link**: send a workout's calories to the Recipe Book food app, and pull your height, weight and age from it, each in one tap.
- **Share** a workout or a milestone.

- **Routines from plain text.** Paste a plan with a heading per day and one exercise per line, and each day becomes a routine. Every exercise is matched to a database of ~870 exercises, so it comes with instructions, main and helper muscles, equipment, level and photos. The sample 4-day upper/lower dumbbell plan is one tap away.
  - Notes after a dash are kept (“– hamstrings + glutes”).
  - “or …” and “/” give **alternatives** you can swap to mid-workout.
  - “A + B” makes a **superset** (rest comes after the pair).
  - `3x10`, `4 sets of 8-12`, `8-12 reps`, `2 min rest` set the volume.
  - Gym shorthand is understood: DB, RDL, OHP, BSS, single-leg, pull-ups…
- **Build or edit routines by hand:** add, replace, reorder, superset, alternatives, sets/reps/rest per exercise (or let your goal decide).
- **Start a workout from a routine.** Every set is pre-filled with today's target. Tick off sets, adjust weight/reps, add sets or exercises, swap to an alternative, and a **rest timer** starts automatically (vibrates when done). The screen stays on. A workout in progress survives closing the app.
- **Suggested weights and reps (double progression).**
  - Each exercise remembers last time.
  - Hit the top of your rep range on every set and the weight goes up by the smallest real jump (5 lb dumbbells, 2 kg / 2.5 kg).
  - Otherwise it asks you to beat last time by a rep per set.
  - Missing the bottom of the range twice in a row drops the weight ~10%, as does a 2+ week break.
  - Bodyweight moves progress by reps.
  - First time: guidance on picking a starting weight.
- **Goal-based training:** Build muscle, Get stronger, Lose fat, Maintain, Endurance. Each sets rep ranges (separately for compound and isolation moves), number of sets and rest time.
- **What should I do today?**
  - Tracks how fatigued each muscle is from the sets you've done (main muscles count fully, helpers 40%), recovering over ~2–3 days.
  - Recommends the routine whose muscles are most recovered, nudged toward the next one in your rotation and ones you haven't done in a while.
  - Suggests a rest day after too many days in a row or when everything is still recovering.
  - Shows a muscle-by-muscle recovery map.
- **Where you train + equipment.** Set up places (Home: dumbbells up to 50 lb and a bench; Gym: everything; add your own) by ticking off what's there: dumbbells, bench, barbell, rack, EZ bar, kettlebells, bands, pull-up bar, dip bars, cable, machines, Smith machine, balls, box, plus your heaviest dumbbell/kettlebell. Pick where you are from the home screen.
  - Each exercise's needs are worked out from the database (equipment, plus “sit on a bench” etc. in the instructions; goblet squats, RDLs and hip thrusts count as doable with a dumbbell).
  - Routines show which exercises need gear you don't have there, and the workout offers swaps for the same muscles.
  - The picker can show only what you can do there.
  - Weight suggestions stop at your heaviest dumbbell; after that it tells you to progress with more reps, slower lowering, pauses or one-arm/one-leg versions.
- **Build me a workout.** Choose a focus (whatever's rested, full body, upper, lower, push, pull, arms, core) and how many exercises; it builds a session from what you can do where you are:
  - skips muscles that are still recovering (and says so);
  - prioritises muscles you're behind on this week (sets vs a weekly target for your goal);
  - big compound lifts first, then isolation;
  - balances pushing and pulling;
  - avoids repeating the same movement;
  - prefers common, well-known exercises and ones you already do.
  Shuffle for another version, swap or remove single exercises, add your own, then start it or save it as a routine. Shows an estimated duration.
- **Stretching.**
  - **Warm-ups (before):** a minute of easy cardio, then moving stretches (arm circles, leg swings, open books, World's Greatest Stretch…).
  - **Cool-downs (after):** held stretches for the muscles you just worked.
  - **Mobility sessions:** longer sessions for rest days, aimed at what you've trained most this week.
  - **Built to fit:** sessions are built for the muscles of the routine you're about to do or the workout you just did, to the length you pick (5–20 min). They use what you have where you are, with no partner stretches or foam rollers, and avoid repeating the same stretch three ways.
  - **During workouts:** the Build screen can start with a warm-up made for exactly the exercises it picked (it updates as you shuffle or swap). Any workout in progress shows a one-tap warm-up for its exercises, and finishing offers a cool-down for the sets you actually did (5–10 min depending on how much you trained). Home suggests a cool-down if you trained today without one.
  - **Relevance:** cool-downs stick to the half of the body you trained (no hamstring stretches after arms day); warm-ups lean toward the day's muscles but still loosen you up generally.
  - **Guided player:** a countdown for each move, “switch sides” prompts for one-sided stretches, photos and how-to, vibration between moves, and the screen stays on.
  - **Saving and linking:** save sessions as stretch routines (Routines → Stretching), edit them, and link a saved warm-up/cool-down to any workout routine (or let it suggest one, or turn it off). Stretch sessions show on the History calendar.
- **History:** a calendar with a coloured dot per routine on each training day, monthly totals, and every past workout with sets, volume, calories, effort and personal records. Repeat any past workout.
- **Exercise pages:** photos that flip between start and end position, muscles, equipment, step-by-step form instructions, your best set, an estimated 1-rep-max chart and recent sessions.
- **Not in the database?** Search **wger.de** (a free open exercise API) from the picker, or create your own exercise and say which muscles it works.
- **Profile:** sex, age, height, weight, body fat %, resting heart rate, experience, workouts per week, health notes, lb/kg.
- **Calories burned per workout:**
  - **With an average heart rate:** if you enter one from a watch, the Keytel (2005) equation is used.
  - **Otherwise:** MET values for resistance training (Compendium of Physical Activities), picked by how dense the session was and scaled by your own resting metabolism (Mifflin-St Jeor, or Katch-McArdle with body fat).
- **Personal records** celebrated when you finish; weekly workouts / volume / calories on the home screen.
- Light, dark or system theme; backup export and restore.

Everything is stored on the phone; no account. Exercise photos and wger lookups need internet; everything else works offline.

## Install on Android

Every push that touches `workout-tracker/` runs the **Rep Log APK** GitHub Action and publishes a release named “Rep Log (build N)” with `workout-tracker.apk`. Download it on your phone and install it (allow installing from your browser/files app).

## Data sources

- [Free Exercise DB](https://github.com/yuhonas/free-exercise-db) by yuhonas: public domain (Unlicense). Bundled in `src/data/exercises.json` (rebuild with `node scripts/build-exercises.mjs`); photos load from its GitHub repo.
- [wger](https://wger.de): CC-BY-SA exercise data, looked up online on request.
- [everkinetic data](https://github.com/everkinetic/data) by Greg Priday: CC BY-SA 4.0. 51 exercises not in the Free Exercise DB, with illustrations (loaded from its GitHub repo). Bundled in `src/data/extra.json`; the derived data is shared under the same licence.
- [yoga-api](https://github.com/alexcumplido/yoga-api) by Alexandre Cumplido Bou: MIT. 43 yoga poses with descriptions, benefits and illustrations; the muscles each pose targets were tagged for this app. 25 are used as stretches.
- 12 warm-up and stretch moves written for this app (`src/data/appStretches.ts`).

Rebuild the extra data with `npx tsx scripts/build-extra.ts <everkinetic exercises.json> <yoga poses JSON>` (see the script header). Exercises already in the main database are skipped.

## Development

```bash
npm install
npm test           # routine parsing, matching, progression, recovery, calories
npm run typecheck
```

- `src/exercises.ts`: library, name matching and aliases
- `src/routineText.ts`: plain-text plan parser
- `src/training.ts`: goals, progression, recovery, recommendation, calories, PRs
- `src/session.ts`: starting a workout with targets (capped at your heaviest dumbbell)
- `src/equipment.ts`: equipment per place, what each exercise needs, substitutes
- `src/generator.ts`: the workout builder
- `src/wger.ts`: online lookup
- `src/stretching.ts`: warm-up / cool-down / mobility builder
- `App.tsx`, `src/screens/`, `src/components/`: the UI
