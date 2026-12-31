# Nutrition intelligence

Custom recipes can estimate calories and macronutrients from ingredient weights and the number of servings. Values use a bundled selection from the USDA SR Legacy dataset, available from [FoodData Central](https://fdc.nal.usda.gov/download-datasets/). Food preparation and ingredient variations affect actual values. Enter a calorie value manually when an ingredient is unavailable.

The barcode lookup queries [Open Food Facts](https://world.openfoodfacts.org/) only when requested. It requires an internet connection and returns an estimated calorie amount for the entered portion. Check the package label and serving size. Image scanning depends on browser support for BarcodeDetector. Meal photos can be uploaded for reference and are not analyzed automatically.

Recommendations filter known ingredient conflicts and rank matching preferences. Ingredient text can be incomplete and cannot establish cross-contact safety. Users with allergies should verify every ingredient and product label. Existing built-in recipes and nutrition values have not all been independently verified.

The weekly prep planner includes a shopping list and a preparation checklist. Dashboard insights summarize recorded days and available nutrient data.

Run `npm run test:nutrition` for the nutrition tests, `npx tsc --noEmit -p tsconfig.app.json` for type checking, and `npm run android:sync` to build and sync web assets into the Android project.
