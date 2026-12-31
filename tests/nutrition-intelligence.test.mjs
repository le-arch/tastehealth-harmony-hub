import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    contents: `
      export * from './src/features/nutrition-intelligence/estimate';
      export * from './src/features/nutrition-intelligence/shopping';
      export * from './src/features/nutrition-intelligence/suitability';
      export * from './src/features/nutrition-intelligence/storedMeal';
    `,
    resolveDir: process.cwd(), loader: 'ts',
  },
  bundle: true, platform: 'node', format: 'esm', write: false,
  alias: { '@': process.cwd() + '/src' },
});
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

test('calculates per-serving nutrients from reference grams', () => {
  const result = api.estimateRecipe({ ingredients: [{ foodId: '20045', grams: 200 }], servings: 2 });
  assert.equal(result.calories, 130);
  assert.equal(result.protein, 2.7);
  assert.equal(api.estimateRecipe({ ingredients: [{ foodId: 'missing', grams: 100 }], servings: 1 }), null);
  assert.equal(api.estimateRecipe({ ingredients: [{ foodId: '20045', grams: 100 }], servings: 0 }), null);
});

test('combines matching shopping units and preserves unmeasured ingredients', () => {
  const items = api.buildShoppingList(['1 cup rice', '2 cups rice', 'salt to taste', '2 tbsp oil']);
  assert.equal(items.find(item => item.name === 'rice').amount, 3);
  assert.equal(items.find(item => item.name === 'salt to taste').amount, null);
});

test('excludes allergen conflicts and matches preferences', () => {
  const meal = { name: 'Groundnut rice', recipe: { ingredients: ['rice', 'groundnuts'] }, nutrition: { carbs: 30 } };
  const rules = { allergies: ['peanuts'], restrictions: [], preferred: ['rice'], excluded: [] };
  assert.equal(api.matchesMealRules(meal, rules), false);
  assert.equal(api.preferenceScore(meal, rules), 1);
  assert.equal(api.matchesMealRules(meal, { ...rules, allergies: [], restrictions: ['vegan'] }), true);
  assert.equal(api.matchesMealRules({ ...meal, recipe: { ingredients: ['chicken'] } }, { ...rules, allergies: [], restrictions: ['vegan'] }), false);
});

test('restores custom meals with their recorded calories', () => {
  const meal = api.resolveStoredMeal({ mealName: 'My soup', calories: 350, category: 'dinner', customMeal: true, macrosUnknown: true }, []);
  assert.equal(meal.nutrition.calories, 350);
  assert.equal(meal.macrosUnknown, true);
});
