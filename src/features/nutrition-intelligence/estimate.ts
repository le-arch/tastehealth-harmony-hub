import foods from './foods.json';

export { foods };
export interface IngredientPortion { foodId: string; grams: number }
export interface MealEstimate { calories: number; protein: number; carbs: number; fats: number; fiber: number }
export interface RecipeEstimate { ingredients: IngredientPortion[]; servings: number }

export function estimateRecipe(recipe: RecipeEstimate): MealEstimate | null {
  if (!Number.isFinite(recipe.servings) || recipe.servings <= 0 || !recipe.ingredients.length) return null;
  const total: MealEstimate = { calories: 0, protein: 0, carbs: 0, fats: 0, fiber: 0 };
  for (const portion of recipe.ingredients) {
    const food = foods.find(item => item.id === portion.foodId);
    if (!food || !Number.isFinite(portion.grams) || portion.grams <= 0) return null;
    const scale = portion.grams / 100 / recipe.servings;
    for (const key of Object.keys(total) as (keyof MealEstimate)[]) total[key] += food[key] * scale;
  }
  for (const key of Object.keys(total) as (keyof MealEstimate)[]) total[key] = Math.round(total[key] * 10) / 10;
  return total;
}
