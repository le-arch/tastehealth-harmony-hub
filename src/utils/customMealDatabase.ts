import { MEAL_DATABASE, MealDBItem, MealCategory } from '@/data/mealDatabase';
import { getLS, setLS } from '@/utils/localStorage';
import { estimateRecipe, foods, type RecipeEstimate } from '@/features/nutrition-intelligence/estimate';

export const CUSTOM_MEALS_KEY = 'th_custom_meal_database';

export interface SavedRecipeInput {
  id: string;
  name: string;
  ingredients: string;
  method: string;
  category: string;
  imageUrl?: string;
  recipeEstimate?: RecipeEstimate;
}

const lines = (text: string) => text.split('\n').map(line => line.trim().replace(/^(?:[-*•]\s+|\d+[.)]\s+)/, '')).filter(Boolean);

export function recipeToMeal(recipe: SavedRecipeInput): MealDBItem {
  const category = (['breakfast', 'lunch', 'dinner', 'snacks', 'drinks', 'fruits'].includes(recipe.category)
    ? recipe.category : 'lunch') as MealCategory;
  const estimate = recipe.recipeEstimate ? estimateRecipe(recipe.recipeEstimate) : null;
  const calories = estimate?.calories || 0;
  const ingredientReferences = (recipe.recipeEstimate?.ingredients || []).map(p =>
    `${p.grams} g ${foods.find(food => food.id === p.foodId)?.name || p.foodId}`);
  return {
    id: recipe.id,
    name: recipe.name.trim(),
    description: 'Personal recipe',
    image: recipe.imageUrl || '/placeholder.svg',
    category,
    recipe: {
      ingredients: lines(recipe.ingredients).length ? lines(recipe.ingredients) : ingredientReferences,
      method: lines(recipe.method),
    },
    nutrition: { calories, protein: estimate?.protein || 0, carbs: estimate?.carbs || 0, fats: estimate?.fats || 0, fiber: estimate?.fiber || 0, sugar: 0, sodium: 0 },
    nutritionEstimated: true,
    ingredientReferences,
    macrosUnknown: !estimate,
    nutrientsIncomplete: true,
  };
}

export function getMealDatabase(): MealDBItem[] {
  const custom = getLS<MealDBItem[]>(CUSTOM_MEALS_KEY, []);
  const combined: MealDBItem[] = MEAL_DATABASE.map(meal => ({ ...meal, nutritionEstimated: true }));
  custom.forEach(saved => {
    // Older personal recipes used category defaults without a measured recipe.
    const meal = saved.description === 'Personal recipe' && saved.macrosUnknown === undefined
      ? { ...saved, nutrition: { calories: 0, protein: 0, carbs: 0, fats: 0, fiber: 0, sugar: 0, sodium: 0 }, macrosUnknown: true, nutrientsIncomplete: true }
      : saved;
    const index = combined.findIndex(item => item.id === meal.id);
    if (index < 0) combined.push(meal);
    else combined[index] = meal;
  });
  return combined;
}

export function addSavedRecipeToMealDatabase(recipe: SavedRecipeInput): void {
  const item = recipeToMeal(recipe);
  const custom = getLS<MealDBItem[]>(CUSTOM_MEALS_KEY, []);
  setLS(CUSTOM_MEALS_KEY, [...custom.filter(meal => meal.id !== item.id), item]);
  window.dispatchEvent(new Event('tastehealth-meals-updated'));
}

export function isRecipeInCustomMealDatabase(id: string): boolean {
  return getLS<MealDBItem[]>(CUSTOM_MEALS_KEY, []).some(meal => meal.id === id);
}

export function removeSavedRecipeFromMealDatabase(id: string): void {
  setLS(CUSTOM_MEALS_KEY, getLS<MealDBItem[]>(CUSTOM_MEALS_KEY, []).filter(meal => meal.id !== id));
  window.dispatchEvent(new Event('tastehealth-meals-updated'));
}
