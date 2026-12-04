# Recipe Book

> **Find recipes** (🌐 on the recipe list): search by the ingredients you want to use ("chicken, soy sauce" lists meals with both first) or by name, from your own recipes and [TheMealDB](https://www.themealdb.com); or paste a link to almost any recipe page and it's imported (ingredients, steps, times, servings, photo) from the recipe data the page publishes for search engines.
>
> Optional: paste a free [Spoonacular](https://spoonacular.com/food-api) API key in Settings → Recipe search for many more recipes (about 30 searches a day on the free plan) and for reading pages that block apps. The key stays on the phone: it isn't in the code, the APK or backups.

> **Track what I eat** (Settings, and asked on first launch) switches the food log, goals, weight progress and the Today/Progress tabs on or off. Off, Recipe Book is just recipes, meal plan and shopping list.

A phone app for keeping your recipes, tracking when you last made them, planning what to make next, and keeping an eye on calories and macros.

**Five tabs:** Recipes · Today (food log) · Progress (weight and plan) · Plan (calendar) · Shopping. Settings are behind the ⚙ button.

### Recipes

- **Structured recipes**: name, description, “makes / for” note, number of servings, ingredients, instructions and additional notes. Every ingredient and every step is its own item, not one block of text.
- **Two ways to add ingredients**: one at a time (amount, unit, ingredient, note, optional), or paste a list and each line becomes an ingredient. Steps work the same way.
- **Paste a whole recipe**: the name, description, yield, ingredients, instructions and notes are split out for you (see the example below).
- **Calories and macros**: each ingredient gets calories, protein, carbs and fat from a built-in table of ~150 common foods. The recipe shows a per-serving or whole-recipe breakdown (grams and share of calories, with a split bar) and an optional per-ingredient table. Optional ingredients are shown separately, and anything it doesn't recognise is listed as “not counted”.
- **Categories**: tag a recipe with one or more categories and filter the list by them. Starts with Breakfast, Lunch, Dinner, Soup, Salad, Marinade, Sauce, Side, Snack, Dessert, Baking and Drink; add your own (in the editor or via **Edit** on the filter row) and delete any. Pasting a recipe pre-selects categories its name suggests (“…Marinade” → Marinade, “Pancakes” → Breakfast).
- **Your own nutrition values**: on any ingredient, switch on “Enter my own values” and type kcal, protein, carbs and/or fat for that amount (e.g. from a package label). Filled-in values replace the automatic estimate; empty ones stay automatic, and empty calories are worked out from your macros. This also lets you count ingredients the built-in table doesn't know. Your values are marked ✎.
- **Scan the products you use**: on any ingredient, scan the barcode of the brand you usually buy and its label is used for that ingredient instead of the typical-food table (📦). Amounts convert automatically: grams/ounces directly, cups and spoons by volume, “1 can/jar/package” by the package size, “1 scoop/serving” or a plain count by the label's serving size.
- **Batches**: when you actually cook it, tap **Log batch** (or finish cook mode) and scan exactly what you're using this time (or reuse last batch's products), and set how many servings it made. The batch gets its own nutrition, the recipe page shows *Batch* vs *Recipe estimate*, and logging a serving uses your latest batch for the next 10 days. Optionally make the scanned products the recipe's usual ones. Batches are listed in the recipe's history.
- **Servings scaler**: change the servings on a recipe to scale every amount.
- **Made it**: tap “I made this today” (or log another day) to track the last time and how often you've made it.
- **Calendar**: a month view with a dot for every day you made something and every day you've planned. Plan a recipe for any future day, and see what's coming up.
- **While cooking**: tick off ingredients and steps as you go.
- **Cook mode**: full-screen, one big step at a time, and the screen stays on. Times in a step (“simmer 20–25 minutes”, “rest 1 hour”) become one-tap timers that count down, vibrate and pop up when done; several can run at once. Tap ☰ for the ingredients. When you finish, it offers to log that you made it and what you ate.
- **Photos**: add a photo of the dish from the camera or gallery. Recipes without one get a coloured cover with an emoji for their category.
- **Favourites and ratings**: heart a recipe and give it 1–5 stars; filter by ♥ Favorites and sort by Top rated.
- **Prep and cook times**: typed in, or picked up from “Prep time: 10 minutes” lines when you paste a recipe.
- **US / metric**: show cups, ounces and pounds as ml and grams (or the other way round). Spoons, cloves and cans stay as written.
- **Share, duplicate**: share a recipe as text (it pastes straight back into the app on another phone), or duplicate it to make a variation.
- **What should I cook?**: the 🎲 button picks a recipe for you, favouring favourites, high ratings and things you haven't made in a while.

### Today: calorie and macro tracking
- Set daily goals for calories, protein, carbs and fat in Settings (or pick a split: balanced, high protein, lower carb).
- Log what you eat by meal (breakfast, lunch, dinner, snacks) three ways: **servings of one of your recipes** (nutrition comes from its ingredients), **a food line** like “1 banana” or “200g greek yogurt” (estimated from the built-in table), or **quick add** your own numbers.
- **Scan a barcode** on packaged food (or type the number) to get its calories and macros from [Open Food Facts](https://world.openfoodfacts.org), a free open database. Log it by servings or grams; scanned foods are remembered for one-tap re-logging. Needs internet; if a product isn't in the database you can type the label values in. The database is filled in by volunteers, so the app checks each product's numbers add up (protein, carbs and fat vs calories). If they don't (e.g. a protein shake listed with 99 g protein in 170 kcal), it warns you, offers a fix worked out from the calories, and lets you type the values from the label; your correction is remembered for that barcode.
- **Suggestions** through the day: how much protein you still need with easy ways to get it (including your own high-protein recipes), warnings when you're well over, or short of a bulk's surplus.
- A ring shows calories against your goal and bars show each macro. Recipes planned for today show up for one-tap logging.
- The last 7 days as a bar chart with your goal line, your average and your logging streak. Step back through previous days with the arrows.

### Progress: your profile, goal and weight
- **Profile**: sex, age, height, weight (lb/ft or kg/cm) and activity level.
- **Goal**: Lose weight, Cut (lose fat, keep muscle), Maintain, Body recomp, Lean bulk or Bulk. Each sets a calorie surplus or deficit and a protein level (e.g. ~2.2 g/kg for cutting and recomp, where muscle matters most). Optionally add a **goal weight and a date**: calories are set to get there on time, but never faster than ~1% of body weight a week (or 0.5% when gaining) or below 1200/1500 kcal; if your date is too aggressive it tells you when you'll realistically get there.
- **How it works**: maintenance starts from the Mifflin-St Jeor formula × activity. Your daily goals come from that plus your goal, with protein based on a healthy weight for your height, fat at 25–30% of calories and carbs the rest. Turn off “Use as my daily goals” to keep your own numbers.
- **Daily weigh-ins with variance handled**: scale weight jumps 1–2 kg day to day, so the app follows a smoothed **trend weight** (Holt's double exponential smoothing, which ignores daily noise but doesn't lag behind steady loss or gain). The chart shows scale readings as dots and the trend as a line.
- **Learns your real maintenance**: after ~2 weeks of weigh-ins and 10+ well-logged days, it compares what you ate with how your weight actually moved (a fitted line through your weigh-ins × 7700 kcal/kg) and shifts your targets toward that measured number.
- **Progress check**: rate per week vs plan (“on track”, “losing faster than planned”…), total change, distance to goal and projected date.

### Plan and Shopping
- **Plan**: the calendar from before, for planning and seeing what you've made.
- **Shopping list**: add a recipe's ingredients (scaled to the servings you're showing, optional ones left off) or all of this week's planned recipes at once. The same ingredient from different recipes is combined (“3 cloves garlic” + “4 garlic cloves” = 7 cloves) and everything is grouped by aisle. Tick items off, clear them, or share the list as text.

### Settings
- **Light, dark or follow the phone.**
- Daily goals, units, categories.
- **Backup**: export everything as text (send it to yourself) and paste it back to restore or merge on a new phone.

Everything is stored on the phone. There's no account and no server (barcode lookups are the only thing that goes online). The calorie and weight maths are estimates, not medical advice.

## Install on Android

Every push that touches `recipe-book/` runs the **Recipe Book APK** GitHub Action, which builds a standalone APK and publishes it as a GitHub Release. On your phone, open the repo's **Releases** page, download `recipe-book.apk` from the latest “Recipe Book” release, and allow installing from your browser/files app. Newer builds install over older ones and keep your recipes.

## Pasting a recipe

Put the name on the first line. Lines before the ingredients become the description; a line like “(For 2.5–3 lbs chicken)” or “Serves 4” becomes the yield/servings. Headings such as **Ingredients**, **Instructions** / **Directions** / **Method** and **Notes** split the rest. Without headings, lines that start with an amount are treated as ingredients and the rest as steps.

```
Gochujang (Korean Chili Paste) Marinade
This is a bold, savory-spicy marinade with sweet and umami notes.
(For 2.5–3 lbs / 1.1–1.4 kg chicken breasts or thighs)
Ingredients
3–4 Tbsp gochujang paste
4 garlic cloves, minced
1–2 Tbsp fresh ginger, grated (or 1–1½ tsp ground)
1 Tbsp olive oil or avocado oil (optional, helps with cooking)
Optional heat boost: ½–1 tsp gochugaru (Korean chili flakes) or a pinch of cayenne
Instructions
Whisk all ingredients together in a bowl until smooth.
Marinate in the fridge for at least 1 hour.
```

Ingredient lines understand ranges (`3–4`, `1–1½`), fractions (`½`, `1 1/2`), units (`Tbsp`, `T`, `tsp`, `t`, `cups`, `g`, `oz`, `lb`, `cloves`, `pinch`…), notes after a comma or in brackets, and “optional” wherever it appears.

## Development

```bash
npm install
npm test           # parser, calorie and recipe tests
npm run typecheck
npx expo run:android   # needs Android SDK; or build via the GitHub Action
```

- `src/parse.ts`: ingredient lines, lists, steps and whole recipes
- `src/units.ts`: units, amounts, fractions
- `src/nutrition.ts`: calorie table and estimates
- `src/recipes.ts`: made-it log, planning, sorting, sharing, random pick
- `src/log.ts`: food log, goals, weekly summary
- `src/shopping.ts`: shopping list merging and aisles
- `src/cooking.ts`: step timers, unit conversion
- `src/body.ts`: energy needs, goal plans, weight trend, measured maintenance
- `src/coach.ts`: daily and progress suggestions
- `src/foodfacts.ts`: barcode lookups
- `src/storage.ts`, `src/store.tsx`: saving on the phone, backup, app state
- `App.tsx`, `src/screens/`, `src/components/`: the UI
