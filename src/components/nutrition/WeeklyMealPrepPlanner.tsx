import React, { useEffect, useMemo, useState } from 'react';
import { startOfWeek, format } from 'date-fns';
import { buildShoppingList, shoppingLabel } from '@/features/nutrition-intelligence/shopping';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ChefHat, RefreshCw, ShoppingCart, Calendar, Check } from 'lucide-react';
import { getLS, LS_KEYS, ProfileData } from '@/utils/localStorage';
import { MealDBItem } from '@/data/mealDatabase';
import { getMealDatabase } from '@/utils/customMealDatabase';
import { getMealRules, matchesMealRules, preferenceScore } from '@/features/nutrition-intelligence/suitability';
import T from '@/components/T';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SLOTS = ['breakfast', 'lunch', 'dinner', 'snacks', 'fruits'] as const;

const WeeklyMealPrepPlanner: React.FC = () => {
  const storageKey = 'th_prep_checklist_' + format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd');
  const [saved] = useState(() => getLS<{ seed?: number; meals?: string[]; ingredients?: string[] }>(storageKey, {}));
  const [seed, setSeed] = useState(saved.seed || 0);
  const [checkedMeals, setCheckedMeals] = useState<Set<string>>(new Set(saved.meals || []));
  const [checkedIngredients, setCheckedIngredients] = useState<Set<string>>(new Set(saved.ingredients || []));
  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify({ seed, meals: [...checkedMeals], ingredients: [...checkedIngredients] }));
  }, [storageKey, seed, checkedMeals, checkedIngredients]);

  const profile = getLS<ProfileData | null>(LS_KEYS.PROFILE, null);
  const prefs = getLS<{ calorieGoal?: string }>('th_nutrition_prefs', {});
  const dailyCalorieGoal = Number(profile?.calorieGoal || prefs.calorieGoal) || 2000;

  const rulesKey = JSON.stringify(getMealRules());
  const rules = useMemo(() => JSON.parse(rulesKey) as ReturnType<typeof getMealRules>, [rulesKey]);
  const dietaryRestrictions = rules.restrictions;
  const filteredMeals = useMemo(() => getMealDatabase().filter(meal => meal.nutrition.calories > 0 && matchesMealRules(meal, rules)), [rules]);

  const weekPlan = useMemo(() => {
    const plan: Record<string, Record<string, MealDBItem>> = {};
    const used = new Set<string>();

    const targetShare: Record<string, number> = { breakfast: 0.25, lunch: 0.3, dinner: 0.3, snacks: 0.1, fruits: 0.05 };
    const pickMeal = (cat: string) => {
      const pool = filteredMeals.filter(m => m.category === cat && !used.has(m.id));
      const available = pool.length ? pool : filteredMeals.filter(m => m.category === cat);
      if (available.length === 0) return undefined;
      const target = dailyCalorieGoal * (targetShare[cat] || 0.1);
      const ranked = [...available].sort((a, b) => preferenceScore(b, rules) - preferenceScore(a, rules)
        || Math.abs(a.nutrition.calories - target) - Math.abs(b.nutrition.calories - target));
      const meal = ranked[seed % Math.min(ranked.length, 3)];
      used.add(meal.id);
      return meal;
    };

    for (const day of DAYS) {
      plan[day] = {};
      for (const slot of SLOTS) {
        const cat = slot === 'snacks' ? 'snacks' : slot;
        const picked = pickMeal(cat);
        if (picked) plan[day][slot] = picked;
      }
    }
    return plan;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredMeals, seed, dailyCalorieGoal]);

  const shoppingList = useMemo(() => buildShoppingList(DAYS.flatMap(day =>
    SLOTS.flatMap(slot => weekPlan[day]?.[slot]?.recipe.ingredients || [])
  )), [weekPlan]);

  const prepMeals = useMemo(() => {
    const unique = new Map<string, { meal: MealDBItem; days: string[] }>();
    for (const day of DAYS) for (const slot of SLOTS) {
      const meal = weekPlan[day]?.[slot];
      if (!meal) continue;
      const existing = unique.get(meal.id);
      if (existing) existing.days.push(day);
      else unique.set(meal.id, { meal, days: [day] });
    }
    return [...unique.values()];
  }, [weekPlan]);

  const toggleCheck = (key: string) => {
    setCheckedMeals(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  const totalCalories = useMemo(() => {
    let total = 0;
    for (const day of DAYS) {
      for (const slot of SLOTS) {
        total += weekPlan[day]?.[slot]?.nutrition.calories || 0;
      }
    }
    return Math.round(total / 7);
  }, [weekPlan]);

  const [showShopping, setShowShopping] = useState(false);
  const t = { title: 'Weekly Meal Prep Plan', avg: 'kcal/day average', target: 'Daily target', shopping: 'Shopping List', regenerate: 'Generate another plan', day: 'Day', items: 'items', batch: 'Batch prep ingredients used across multiple recipes', used: 'uses' };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h3 className="text-lg font-semibold flex items-center gap-2">
            <ChefHat className="h-5 w-5 text-orange-500" />
            {t.title}
          </h3>
          <p className="text-xs text-muted-foreground">
            ~{totalCalories} {t.avg} · {t.target}: {dailyCalorieGoal} kcal
            {dietaryRestrictions.length > 0 && ` • ${dietaryRestrictions.join(', ')}`}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setShowShopping(!showShopping)}>
            <ShoppingCart className="h-4 w-4 mr-1" />
            {t.shopping}
          </Button>
          <Button variant="outline" size="sm" onClick={() => { setSeed(s => s + 1); setCheckedMeals(new Set()); setCheckedIngredients(new Set()); }}>
            <RefreshCw className="h-4 w-4 mr-1" />
            {t.regenerate}
          </Button>
        </div>
      </div>

      {showShopping && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">{t.shopping} ({shoppingList.length} {t.items})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1 max-h-60 overflow-y-auto">
              {shoppingList.map(item => (
                <label key={shoppingLabel(item)} className="flex items-center gap-2 text-xs p-1 cursor-pointer hover:bg-muted/50 rounded">
                  <input type="checkbox" className="rounded" checked={checkedIngredients.has(shoppingLabel(item))} onChange={() => setCheckedIngredients(prev => {
                    const next = new Set(prev);
                    next.has(shoppingLabel(item)) ? next.delete(shoppingLabel(item)) : next.add(shoppingLabel(item));
                    return next;
                  })} />
                  <span><T>{shoppingLabel(item)}</T>{item.recipes > 1 ? ' · ' + item.recipes + ' ' + t.used : ''}</span>
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground mt-3">{t.batch}</p>
          </CardContent>
        </Card>
      )}

      <p className="text-xs text-muted-foreground">Check ingredients and cross-contact before preparing meals. Quantities combine matching units where available.</p>
      <Card>
        <CardHeader><CardTitle className="text-base">Preparation guide</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {prepMeals.length === 0 && <p className="text-sm text-muted-foreground">No recipes match the current preferences.</p>}
          {prepMeals.map(({ meal, days }) => <details key={meal.id} className="rounded-md border p-2">
            <summary className="cursor-pointer text-sm font-medium"><T>{meal.name}</T> · {days.map(day => day.slice(0, 3)).join(', ')}</summary>
            <ol className="mt-2 list-decimal space-y-1 ps-5 text-sm text-muted-foreground">
              {meal.recipe.method.map((step, index) => <li key={index}><T>{step}</T></li>)}
            </ol>
          </details>)}
        </CardContent>
      </Card>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full border-collapse min-w-[700px]">
          <thead>
            <tr>
              <th className="p-2 text-left text-xs font-semibold bg-muted/50 border-b border-r w-20">
                <Calendar className="h-3 w-3 inline mr-1" />{t.day}
              </th>
              {SLOTS.map(s => (
                <th key={s} className="p-2 text-left text-xs font-semibold bg-muted/50 border-b border-r capitalize">{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DAYS.map(day => (
              <tr key={day} className="hover:bg-muted/20">
                <td className="p-2 text-xs font-medium border-b border-r">{day.slice(0, 3)}</td>
                {SLOTS.map(slot => {
                  const meal = weekPlan[day]?.[slot];
                  const key = `${day}-${slot}`;
                  const checked = checkedMeals.has(key);
                  return (
                    <td key={slot} className="p-1.5 border-b border-r align-top">
                      {meal && (
                        <button
                          onClick={() => toggleCheck(key)}
                          className={`w-full text-left p-1.5 rounded-md transition-all text-xs ${
                            checked ? 'bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800' : 'hover:bg-muted/50'
                          }`}
                        >
                          <div className="flex items-start gap-1">
                            {checked && <Check className="h-3 w-3 text-green-500 shrink-0 mt-0.5" />}
                            <div>
                              <p className={`font-medium leading-tight ${checked ? 'line-through text-muted-foreground' : ''}`}>
                                <T>{meal.name}</T>
                              </p>
                              <span className="text-muted-foreground">{meal.nutrition.calories} kcal</span>
                            </div>
                          </div>
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default WeeklyMealPrepPlanner;
