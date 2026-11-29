# Recipe Book

A phone app for keeping your recipes, tracking when you last made them and planning what to make next.

- **Structured recipes**: name, description, “makes / for” note, number of servings, ingredients, instructions and additional notes. Every ingredient and every step is its own item, not one block of text.
- **Two ways to add ingredients**: one at a time (amount, unit, ingredient, note, optional), or paste a list and each line becomes an ingredient. Steps work the same way.
- **Paste a whole recipe**: the name, description, yield, ingredients, instructions and notes are split out for you (see the example below).
- **Calories and macros**: each ingredient gets calories, protein, carbs and fat from a built-in table of ~150 common foods. The recipe shows a per-serving or whole-recipe breakdown (grams and share of calories, with a split bar) and an optional per-ingredient table. Optional ingredients are shown separately, and anything it doesn't recognise is listed as “not counted”.
- **Categories**: tag a recipe with one or more categories and filter the list by them. Starts with Breakfast, Lunch, Dinner, Soup, Salad, Marinade, Sauce, Side, Snack, Dessert, Baking and Drink; add your own (in the editor or via **Edit** on the filter row) and delete any. Pasting a recipe pre-selects categories its name suggests (“…Marinade” → Marinade, “Pancakes” → Breakfast).
- **Your own nutrition values**: on any ingredient, switch on “Enter my own values” and type kcal, protein, carbs and/or fat for that amount (e.g. from a package label). Filled-in values replace the automatic estimate; empty ones stay automatic, and empty calories are worked out from your macros. This also lets you count ingredients the built-in table doesn't know. Your values are marked ✎.
- **Servings scaler**: change the servings on a recipe to scale every amount.
- **Made it**: tap “I made this today” (or log another day) to track the last time and how often you've made it.
- **Calendar**: a month view with a dot for every day you made something and every day you've planned. Plan a recipe for any future day, and see what's coming up.
- **While cooking**: tick off ingredients and steps as you go.

Everything is stored on the phone. There's no account and no server.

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
- `src/recipes.ts`: made-it log, planning, sorting
- `App.tsx`, `src/screens/`, `src/components/`: the UI
