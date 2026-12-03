# Rep Log

A workout tracker for Android: save routines, run them with suggested weights and reps, see your history, and get told what to train next.

## Features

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

## Development

```bash
npm install
npm test           # routine parsing, matching, progression, recovery, calories
npm run typecheck
```

- `src/exercises.ts`: library, name matching and aliases
- `src/routineText.ts`: plain-text plan parser
- `src/training.ts`: goals, progression, recovery, recommendation, calories, PRs
- `src/session.ts`: starting a workout with targets
- `src/wger.ts`: online lookup
- `App.tsx`, `src/screens/`, `src/components/`: the UI
