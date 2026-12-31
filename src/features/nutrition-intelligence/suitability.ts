import type { MealDBItem } from '@/data/mealDatabase';
import { getLS, LS_KEYS, type ProfileData } from '@/utils/localStorage';
import { matchesAllergen } from '@/utils/mealFilters';

interface Preferences { dietType?: string; allergies?: string; preferredFoods?: string; excludedFoods?: string }
export interface MealRules { allergies: string[]; restrictions: string[]; preferred: string[]; excluded: string[] }
const split = (value?: string) => (value || '').toLowerCase().split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);

export function getMealRules(): MealRules {
  const profile = getLS<ProfileData | null>(LS_KEYS.PROFILE, null);
  const prefs = getLS<Preferences>('th_nutrition_prefs', {});
  return {
    allergies: [...new Set([...split(profile?.allergies), ...split(prefs.allergies)])],
    restrictions: [...new Set([...split(profile?.dietaryRestrictions), ...split(prefs.dietType)])]
      .map(s => s.replace(/[ _]+/g, '-')).filter(s => !['balanced', 'none', 'mediterranean'].includes(s)),
    preferred: split(prefs.preferredFoods),
    excluded: split(prefs.excludedFoods),
  };
}

const meat = ['beef', 'chicken', 'pork', 'lamb', 'turkey', 'bacon', 'goat', 'venison', 'ham', 'sausage', 'meat', 'gelatin', 'lard', 'bouillon', 'stock', 'broth'];
const seafood = ['fish', 'salmon', 'tuna', 'tilapia', 'sardine', 'mackerel', 'shrimp', 'prawn', 'crayfish', 'crab', 'lobster', 'seafood', 'oyster', 'anchov'];
const dairy = ['milk', 'cheese', 'butter', 'cream', 'yogurt', 'yoghurt', 'whey', 'casein', 'ghee'];
const eggs = ['egg', 'mayonnaise', 'mayo'];
const gluten = ['wheat', 'barley', 'rye', 'flour', 'bread', 'pasta', 'semolina', 'couscous', 'malt', 'soy sauce'];
const nuts = ['peanut', 'groundnut', 'almond', 'walnut', 'cashew', 'pecan', 'hazelnut', 'pistachio', 'macadamia', 'nut'];
const grainsLegumes = [...gluten, 'rice', 'corn', 'maize', 'millet', 'oat', 'bean', 'lentil', 'chickpea', 'soy', 'pea'];

function mealText(meal: MealDBItem) {
  return [meal.name, ...meal.recipe.ingredients, ...(meal.ingredientReferences || [])].join(' ').toLowerCase().replace(/<[^>]*>/g, ' ');
}

/** Filters known ingredient conflicts. Ingredient lists and cross-contact still need user review. */
export function matchesMealRules(meal: MealDBItem, rules: MealRules): boolean {
  if (!meal.recipe.ingredients.length && (rules.allergies.length || rules.restrictions.length || rules.excluded.length)) return false;
  const text = mealText(meal);
  const has = (words: string[]) => words.some(word => text.includes(word));
  if (rules.allergies.some(allergy => matchesAllergen(text, allergy))) return false;
  if (rules.excluded.some(food => text.includes(food))) return false;
  for (const restriction of rules.restrictions) {
    if (restriction === 'vegan' && has([...meat, ...seafood, ...dairy, ...eggs, 'honey'])) return false;
    if (restriction === 'vegetarian' && has([...meat, ...seafood])) return false;
    if (restriction === 'pescatarian' && has(meat)) return false;
    if (restriction === 'gluten-free' && has(gluten)) return false;
    if (restriction === 'dairy-free' && has(dairy)) return false;
    if (restriction === 'nut-free' && has(nuts)) return false;
    if (restriction === 'paleo' && has([...grainsLegumes, ...dairy])) return false;
    if (restriction === 'keto' && (meal.macrosUnknown || meal.nutrition.carbs > 10)) return false;
    if (!['vegan', 'vegetarian', 'pescatarian', 'gluten-free', 'dairy-free', 'nut-free', 'paleo', 'keto'].includes(restriction)) return false;
  }
  return true;
}

export function preferenceScore(meal: MealDBItem, rules: MealRules): number {
  const text = mealText(meal);
  return rules.preferred.filter(food => text.includes(food)).length;
}
