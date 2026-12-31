import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MealDBItem } from '@/data/mealDatabase';
import { getMealDatabase } from '@/utils/customMealDatabase';
import { resolveStoredMeal } from '@/features/nutrition-intelligence/storedMeal';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useNotifications } from '@/contexts/NotificationContext';
import { getLS, setLS, LS_KEYS, CalorieEntry, MealPlanItem } from '@/utils/localStorage';
import { Trash2, Activity, Clock, CheckCircle2, Calendar as CalendarIcon } from 'lucide-react';
import { Calendar as CalendarComponent } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { format, isToday, startOfWeek } from 'date-fns';
import { toast } from 'sonner';

interface DailyMealEntry {
  id: string;
  meal: MealDBItem;
  timestamp: Date;
  scheduledTime?: string;
  logged: boolean;
  mealPlanId?: string;
}

interface DailyMealSelectorProps {
  mealPlanMeals?: MealPlanItem[];
  selectedDate?: Date;
}

const DailyMealSelector: React.FC<DailyMealSelectorProps> = ({
  mealPlanMeals = [],
  selectedDate = new Date()
}) => {
  const mealDatabase = getMealDatabase();
  const [selectedMeals, setSelectedMeals] = useState<DailyMealEntry[]>([]);
  const [loadedDate, setLoadedDate] = useState('');
  const [loggingMeal, setLoggingMeal] = useState<DailyMealEntry | null>(null);
  const [servings, setServings] = useState('1');
  const [viewDate, setViewDate] = useState<Date>(selectedDate);
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const { addNotification } = useNotifications();

  const t = {
        title: 'Today\'s Meals',
        totalCalories: 'Total Calories',
        breakfast: 'Breakfast',
        lunch: 'Lunch',
        dinner: 'Dinner',
        snacks: 'Snacks',
        drinks: 'Drinks',
        fruits: 'Fruits',
        removeAll: 'Clear All',
        empty: 'No meals selected yet',
        fromMealPlan: 'From Meal Plan',
        logMeal: 'Log',
        logged: 'Logged',
        scheduled: 'Scheduled',
        selectDate: 'Select Date'
      };

  const categories = ['breakfast', 'lunch', 'dinner', 'snacks', 'drinks', 'fruits'] as const;

  // Load meals from localStorage on mount and when date changes
  useEffect(() => {
    loadMealsForDate(viewDate);
    autoSyncMealPlan(viewDate);
  }, [viewDate]);

  const loadMealsForDate = (date: Date) => {
    const dateKey = format(date, 'yyyy-MM-dd');
    setLoadedDate(dateKey);
    const stored = localStorage.getItem(`th_daily_meals_${dateKey}`);

    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        const meals = parsed
          .map((item: any) => {
            const meal = resolveStoredMeal(item, mealDatabase);
            return meal ? {
              id: item.id,
              meal,
              timestamp: new Date(item.timestamp),
              scheduledTime: item.scheduledTime,
              logged: item.logged || false,
              mealPlanId: item.mealPlanId
            } : null;
          })
          .filter((item: any) => item !== null);
        setSelectedMeals(meals);
      } catch (error) {
        console.error('Error loading meals:', error);
        setSelectedMeals([]);
      }
    } else {
      setSelectedMeals([]);
    }
  };

  // Auto-sync meals from active meal plan timetable for the given date
  const autoSyncMealPlan = (date: Date) => {
    try {
      const plans = getLS<any[]>(LS_KEYS.MEAL_PLANS, []);
      if (plans.length === 0) return;

      const dayOfWeek = date.getDay();
      const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const dayName = dayNames[dayOfWeek];
      const dateKey = format(date, 'yyyy-MM-dd');
      const weekKey = format(startOfWeek(date, { weekStartsOn: 1 }), 'yyyy-MM-dd');
      const syncKey = `th_meal_plan_synced_${dateKey}`;

      // Skip if already synced for this date
      if (localStorage.getItem(syncKey)) return;

      const existingStored = localStorage.getItem(`th_daily_meals_${dateKey}`);
      const existingMeals = existingStored ? JSON.parse(existingStored) : [];
      const existingNames = new Set(existingMeals.map((m: any) => m.mealName));

      let newMeals: any[] = [];
      const categories = ['breakfast', 'lunch', 'dinner', 'snacks', 'drinks', 'fruits'];
      const defaultTimes: Record<string, string> = { breakfast: '08:00', lunch: '12:30', dinner: '19:00', snacks: '15:30', drinks: '10:00', fruits: '10:30' };

      plans.forEach(plan => {
        const legacyWeek = plan.weekStart || format(startOfWeek(new Date(plan.created_at), { weekStartsOn: 1 }), 'yyyy-MM-dd');
        const activeDays = plan.weeks?.[weekKey] || (legacyWeek === weekKey ? plan.days : undefined);
        const dayData = activeDays?.[dayName];
        if (!dayData) return;

        categories.forEach(cat => {
          const catMeals = dayData[cat] || [];
          catMeals.forEach((planMeal: any) => {
            if (existingNames.has(planMeal.name)) return;
            existingNames.add(planMeal.name);

            const dbMeal = mealDatabase.find(m => m.name === planMeal.name);
            newMeals.push({
              id: crypto.randomUUID(),
              mealId: planMeal.customMeal ? planMeal.id : dbMeal?.id || planMeal.name,
              mealName: planMeal.name,
              calories: planMeal.customMeal ? planMeal.calories ?? 0 : dbMeal?.nutrition.calories ?? planMeal.calories ?? 0,
              nutrition: planMeal.nutrition,
              recipeEstimate: planMeal.recipeEstimate,
              imageUrl: planMeal.imageUrl,
              customMeal: Boolean(planMeal.customMeal || !dbMeal),
              macrosUnknown: Boolean(planMeal.customMeal || !dbMeal) && !planMeal.nutrition,
              protein: planMeal.customMeal ? planMeal.nutrition?.protein || 0 : dbMeal?.nutrition.protein || 0,
              carbs: planMeal.customMeal ? planMeal.nutrition?.carbs || 0 : dbMeal?.nutrition.carbs || 0,
              fats: planMeal.customMeal ? planMeal.nutrition?.fats || 0 : dbMeal?.nutrition.fats || 0,
              category: cat,
              timestamp: date.toISOString(),
              scheduledTime: planMeal.time || defaultTimes[cat],
              logged: false,
              mealPlanId: plan.id,
            });
          });
        });
      });

      if (newMeals.length > 0) {
        const combined = [...existingMeals, ...newMeals];
        localStorage.setItem(`th_daily_meals_${dateKey}`, JSON.stringify(combined));
        localStorage.setItem(syncKey, 'true');
        // Reload meals
        loadMealsForDate(date);
      } else {
        localStorage.setItem(syncKey, 'true');
      }
    } catch (err) {
      console.error('Auto-sync error:', err);
    }
  };

  // Auto-load meal plan meals for the selected date
  useEffect(() => {
    if (mealPlanMeals.length > 0) {
      const mealPlanEntries = mealPlanMeals
        .map(mealPlanItem => {
          const meal = mealPlanItem.customMeal
            ? resolveStoredMeal({ ...mealPlanItem, mealName: mealPlanItem.name }, mealDatabase)
            : mealDatabase.find(m => m.name === mealPlanItem.name);
          if (!meal) return null;

          return {
            id: `plan-${mealPlanItem.id}`,
            meal,
            timestamp: viewDate,
            scheduledTime: mealPlanItem.time,
            logged: false,
            mealPlanId: mealPlanItem.id
          } as DailyMealEntry;
        })
        .filter((entry): entry is DailyMealEntry => entry !== null);

      // Merge with existing meals, avoiding duplicates
      setSelectedMeals(prev => {
        const existingIds = new Set(prev.map(m => m.id));
        const newEntries = mealPlanEntries.filter(e => !existingIds.has(e.id));
        return [...prev, ...newEntries];
      });
    }
  }, [mealPlanMeals, viewDate]);

  // Save to localStorage whenever selectedMeals changes
  useEffect(() => {
    const dateKey = format(viewDate, 'yyyy-MM-dd');
    if (loadedDate !== dateKey) return;
    const mealsToSave = selectedMeals.map(entry => ({
      id: entry.id,
      mealId: entry.meal.id,
      mealName: entry.meal.name,
      calories: entry.meal.nutrition.calories,
      protein: entry.meal.nutrition.protein,
      carbs: entry.meal.nutrition.carbs,
      fats: entry.meal.nutrition.fats,
      nutrition: entry.meal.nutrition,
      recipe: entry.meal.recipe,
      nutritionEstimated: entry.meal.nutritionEstimated,
      macrosUnknown: entry.meal.macrosUnknown,
      customMeal: entry.meal.description === 'Personal meal',
      imageUrl: entry.meal.image.startsWith('data:') ? entry.meal.image : undefined,
      category: entry.meal.category,
      timestamp: entry.timestamp.toISOString(),
      scheduledTime: entry.scheduledTime,
      logged: entry.logged,
      mealPlanId: entry.mealPlanId
    }));
    localStorage.setItem(`th_daily_meals_${dateKey}`, JSON.stringify(mealsToSave));
  }, [selectedMeals, viewDate, loadedDate]);

  const totalNutrition = selectedMeals.reduce((acc, entry) => ({
    calories: acc.calories + entry.meal.nutrition.calories,
    protein: acc.protein + entry.meal.nutrition.protein,
    carbs: acc.carbs + entry.meal.nutrition.carbs,
    fats: acc.fats + entry.meal.nutrition.fats,
  }), { calories: 0, protein: 0, carbs: 0, fats: 0 });

  const logMeal = (entry: DailyMealEntry) => {
    if (!(entry.meal.nutrition.calories > 0)) {
      toast.error('Add a calorie estimate to this recipe before logging it.');
      return;
    }
    setServings('1');
    setLoggingMeal(entry);
  };

  const confirmLogMeal = () => {
    const entry = loggingMeal;
    const quantity = Number(servings);
    if (!entry || !Number.isFinite(quantity) || quantity <= 0 || quantity > 100) return;
    setLoggingMeal(null);
    const loggedCalories = Math.round(entry.meal.nutrition.calories * quantity);
    // Mark as logged in the daily meals
    const updated = selectedMeals.map(e =>
      e.id === entry.id ? { ...e, logged: true } : e
    );
    setSelectedMeals(updated);

    // Add to calorie tracker
    const calorieEntry: CalorieEntry = {
      id: crypto.randomUUID(),
      date: viewDate.toISOString(),
      calories: loggedCalories,
      meal: entry.meal.category,
      notes: entry.meal.name + (quantity !== 1 ? ` × ${quantity} servings` : ''),
      estimated: true,
      nutrients: entry.meal.macrosUnknown ? undefined : {
        protein: Math.round(entry.meal.nutrition.protein * quantity * 10) / 10,
        carbs: Math.round(entry.meal.nutrition.carbs * quantity * 10) / 10,
        fats: Math.round(entry.meal.nutrition.fats * quantity * 10) / 10,
      },
    };

    const existing = getLS<CalorieEntry[]>(LS_KEYS.CALORIE_LOG, []);
    setLS(LS_KEYS.CALORIE_LOG, [calorieEntry, ...existing]);

    addNotification({
      title: 'Meal Logged',
      message: `${entry.meal.name} (${loggedCalories} kcal) logged to calorie tracker`,
      type: 'success'
    });
  };

  const removeMeal = (id: string) => {
    setSelectedMeals(selectedMeals.filter(entry => entry.id !== id));
  };

  const clearAll = () => {
    setSelectedMeals([]);
  };

  const groupedByCategory = categories.reduce((acc, category) => {
    acc[category] = selectedMeals.filter(entry => entry.meal.category === category);
    return acc;
  }, {} as Record<string, DailyMealEntry[]>);

  const loggedMeals = selectedMeals.filter(m => m.logged);
  const pendingMeals = selectedMeals.filter(m => !m.logged);

  return (
    <div className="space-y-4">
      <Dialog open={!!loggingMeal} onOpenChange={open => !open && setLoggingMeal(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Confirm meal portion</DialogTitle>
            <DialogDescription>{loggingMeal?.meal.name}</DialogDescription></DialogHeader>
          <div><Label htmlFor="log-servings">Servings eaten</Label>
            <Input id="log-servings" type="number" min="0.1" max="100" step="any" value={servings} onChange={e => setServings(e.target.value)} /></div>
          <p className="text-sm">Estimated calories · {Math.round((loggingMeal?.meal.nutrition.calories || 0) * (Number(servings) || 0))} kcal</p>
          <Button disabled={!(Number(servings) > 0 && Number(servings) <= 100)} onClick={confirmLogMeal}>Log meal</Button>
        </DialogContent>
      </Dialog>
      {/* Date Selector */}
      <div className="flex items-center justify-between mb-2">
        <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
          <PopoverTrigger asChild>
            <button className="flex items-center gap-2 text-sm bg-transparent border rounded px-2 py-1 hover:bg-muted/80 transition-colors">
              <CalendarIcon className="h-4 w-4 text-muted-foreground text-green-500 fill-green-700" />
              <span>{format(viewDate, 'PPP')}</span>
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-2 border border-border bg-popover shadow-lg">
            <CalendarComponent
              mode="single"
              selected={viewDate}
              onSelect={(date) => {
                if (date) {
                  setViewDate(date);
                  setIsDatePickerOpen(false);
                }
              }}
              month={viewDate}
              onMonthChange={(month) => setViewDate(month)}
              className="rounded-md border-0"
            />
            <div className="mt-4 flex justify-between gap-4">
              <button
                className="text-xs text-primary hover:text-primary/80"
                onClick={() => {
                  const today = new Date();
                  setViewDate(today);
                  setIsDatePickerOpen(false);
                }}
              >
                Today
              </button>
              <button
                className="text-xs text-muted-foreground hover:text-foreground"
                onClick={() => setIsDatePickerOpen(false)}
              >
                Close
              </button>
            </div>
          </PopoverContent>
        </Popover>
        {isToday(viewDate) && (
          <Badge variant="outline" className="text-xs">Today</Badge>
        )}
      </div>

      {/* Today's Meals Card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center justify-between">
            <span>{t.title} - {format(viewDate, 'MMM d, yyyy')}</span>
            <div className="flex items-center gap-2">
              {selectedMeals.length > 0 && (
                <Badge variant="secondary">{selectedMeals.length} meals</Badge>
              )}
              {pendingMeals.length > 0 && (
                <Badge variant="outline" className="bg-yellow-500/10">
                  {pendingMeals.length} pending
                </Badge>
              )}
            </div>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {selectedMeals.length === 0 ? (
            <div className="text-center py-6">
              <Activity className="h-12 w-12 text-muted-foreground mx-auto mb-2 opacity-50" />
              <p className="text-muted-foreground">{t.empty}</p>
              {mealPlanMeals.length > 0 && (
                <p className="text-xs text-muted-foreground mt-2">
                  {t.fromMealPlan} meals will appear here
                </p>
              )}
            </div>
          ) : (
            <>
              {/* Nutrition Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-gradient-to-br from-red-50 to-red-100 dark:from-red-900/20 dark:to-red-900/30 p-3 rounded-lg">
                  <p className="text-xs text-muted-foreground font-medium">{t.totalCalories}</p>
                  <p className="text-2xl font-bold text-red-600 dark:text-red-400">{Math.round(totalNutrition.calories)}</p>
                  <p className="text-xs text-muted-foreground">kcal</p>
                </div>
                <div className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-900/20 dark:to-green-900/30 p-3 rounded-lg">
                  <p className="text-xs text-muted-foreground font-medium">Protein</p>
                  <p className="text-2xl font-bold text-green-600 dark:text-green-400">{Math.round(totalNutrition.protein)}</p>
                  <p className="text-xs text-muted-foreground">g</p>
                </div>
                <div className="bg-gradient-to-br from-orange-50 to-orange-100 dark:from-orange-900/20 dark:to-orange-900/30 p-3 rounded-lg">
                  <p className="text-xs text-muted-foreground font-medium">Carbs</p>
                  <p className="text-2xl font-bold text-orange-600 dark:text-orange-400">{Math.round(totalNutrition.carbs)}</p>
                  <p className="text-xs text-muted-foreground">g</p>
                </div>
                <div className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-900/20 dark:to-blue-900/30 p-3 rounded-lg">
                  <p className="text-xs text-muted-foreground font-medium">Fat</p>
                  <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">{Math.round(totalNutrition.fats)}</p>
                  <p className="text-xs text-muted-foreground">g</p>
                </div>
              </div>

              {/* Meals by Category */}
              <div className="space-y-3">
                {categories.map((category) => {
                  const meals = groupedByCategory[category];
                  if (meals.length === 0) return null;

                  return (
                    <div key={category} className="space-y-2">
                      <h4 className="font-medium text-sm capitalize flex items-center gap-2">
                        <span>{t[category as keyof typeof t] || category}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {meals.length} meals
                        </Badge>
                      </h4>
                      <AnimatePresence>
                        {meals.map((entry) => (
                          <motion.div
                            key={entry.id}
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -20 }}
                            className={`flex items-center justify-between p-3 rounded-lg ${
                              entry.logged
                                ? 'bg-green-500/10 border border-green-500/20'
                                : 'bg-muted'
                            }`}
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                {entry.scheduledTime && (
                                  <div className="flex items-center gap-1 text-xs text-muted-foreground">
                                    <Clock className="h-3 w-3" />
                                    {entry.scheduledTime}
                                  </div>
                                )}
                                {entry.mealPlanId && (
                                  <Badge variant="outline" className="text-[8px]">
                                    {t.fromMealPlan}
                                  </Badge>
                                )}
                                {entry.logged && (
                                  <Badge variant="default" className="text-[8px] bg-green-600">
                                    <CheckCircle2 className="h-3 w-3 mr-1" />
                                    {t.logged}
                                  </Badge>
                                )}
                              </div>
                              <p className="font-medium text-sm truncate mt-1">{entry.meal.name}</p>
                              <p className="text-xs text-muted-foreground">
                                ~{entry.meal.nutrition.calories} kcal { !entry.meal.macrosUnknown && <>• P: {entry.meal.nutrition.protein}g • C: {entry.meal.nutrition.carbs}g • F: {entry.meal.nutrition.fats}g</> }
                              </p>
                            </div>
                            <div className="flex items-center gap-1">
                              {!entry.logged && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => logMeal(entry)}
                                  className="text-green-600 hover:text-green-700 hover:bg-green-100 dark:hover:bg-green-900/20"
                                >
                                  <CheckCircle2 className="h-4 w-4 mr-1" />
                                  {t.logMeal}
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => removeMeal(entry.id)}
                                className="text-red-600 hover:text-red-700"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>

              {/* Summary Stats */}
              <div className="pt-2 border-t">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Logged: {loggedMeals.length} meals</span>
                  <span className="text-muted-foreground">Pending: {pendingMeals.length} meals</span>
                </div>
              </div>

              {/* Clear All Button */}
              {selectedMeals.length > 0 && (
                <Button
                  variant="outline"
                  className="w-full text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-900/20"
                  onClick={clearAll}
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  {t.removeAll}
                </Button>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default DailyMealSelector;
