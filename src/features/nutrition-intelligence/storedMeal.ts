import type { MealCategory, MealDBItem } from '@/data/mealDatabase';
import type { MealEstimate, RecipeEstimate } from './estimate';
import { foods } from './estimate';

export interface StoredMeal {
  mealId?: string; mealName?: string; name?: string; category?: string; calories?: number;
  protein?: number; carbs?: number; fats?: number; nutrition?: Partial<MealEstimate>;
  recipeEstimate?: RecipeEstimate; imageUrl?: string; macrosUnknown?: boolean; nutritionEstimated?: boolean; customMeal?: boolean;
  recipe?: MealDBItem['recipe'];
}

const categories: MealCategory[] = ['breakfast', 'lunch', 'dinner', 'snacks', 'drinks', 'fruits'];

export function resolveStoredMeal(item: StoredMeal, database: MealDBItem[]): MealDBItem | null {
  const name = item.mealName || item.name;
  const found = database.find(meal => meal.id === item.mealId || meal.name.toLowerCase() === name?.toLowerCase());
  if (found && !item.customMeal) return found;
  if (!name || !Number.isFinite(item.calories) || item.calories! < 0) return null;
  const n = item.nutrition;
  const category = categories.includes(item.category as MealCategory) ? item.category as MealCategory : 'lunch';
  return {
    id: item.mealId || name, name, category, description: 'Personal meal',
    image: item.imageUrl || '/placeholder.svg',
    nutrition: {
      calories: item.calories!, protein: n?.protein ?? item.protein ?? 0,
      carbs: n?.carbs ?? item.carbs ?? 0, fats: n?.fats ?? item.fats ?? 0,
      fiber: n?.fiber ?? 0, sugar: 0, sodium: 0,
    },
    recipe: item.recipe || { ingredients: item.recipeEstimate?.ingredients.map(p =>
      `${p.grams} g ${foods.find(f => f.id === p.foodId)?.name || p.foodId}`) || [], method: [] },
    nutritionEstimated: true,
    macrosUnknown: item.macrosUnknown ?? (!n && item.protein === undefined),
  };
}
