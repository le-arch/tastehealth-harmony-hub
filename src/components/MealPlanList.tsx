import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLanguage } from '@/contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CalendarDays, Trash2, Plus, X, Search, Edit3, Utensils, Clock, Calendar } from 'lucide-react';
import { toast } from 'sonner';
import { getLS, setLS, LS_KEYS, MealPlan, MealPlanDay, MealPlanItem, DAYS_OF_WEEK } from '@/utils/localStorage';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getMealDatabase } from '@/utils/customMealDatabase';
import { MealCategory } from '@/data/mealDatabase';
import T from '@/components/T';
import { format, addDays, startOfWeek, isSameDay } from 'date-fns';
import { getDateLocale } from '@/i18n/dateLocale';
import { useMealSearch } from '@/i18n/useMealSearch';
import BarcodeLookup from '@/features/nutrition-intelligence/BarcodeLookup';
import MealPhotoInput from '@/features/nutrition-intelligence/MealPhotoInput';
import RecipeEstimateEditor, { EMPTY_RECIPE } from '@/features/nutrition-intelligence/RecipeEstimateEditor';
import { estimateRecipe, type RecipeEstimate } from '@/features/nutrition-intelligence/estimate';

const CATEGORIES: MealCategory[] = ['breakfast', 'lunch', 'dinner', 'snacks', 'drinks', 'fruits'];
const CATEGORY_COLORS: Record<string, string> = {
  breakfast: 'from-amber-500/10 to-orange-500/10 border-amber-200 dark:border-amber-800/30',
  lunch: 'from-green-500/10 to-emerald-500/10 border-green-200 dark:border-green-800/30',
  dinner: 'from-blue-500/10 to-indigo-500/10 border-blue-200 dark:border-blue-800/30',
  snacks: 'from-purple-500/10 to-pink-500/10 border-purple-200 dark:border-purple-800/30',
  drinks: 'from-cyan-500/10 to-sky-500/10 border-cyan-200 dark:border-cyan-800/30',
  fruits: 'from-rose-500/10 to-pink-500/10 border-rose-200 dark:border-rose-800/30',
};
const CATEGORY_ICONS: Record<string, string> = { 
  breakfast: '🌅', 
  lunch: '☀️', 
  dinner: '🌙', 
  snacks: '🍿',
  drinks: '🥤',
  fruits: '🍎'
};
const categoryLabel = (category: MealCategory, language: string) => category;
const DAY_COLORS = [
  'bg-red-500/10', 
  'bg-orange-500/10', 
  'bg-amber-500/10', 
  'bg-green-500/10', 
  'bg-teal-500/10', 
  'bg-blue-500/10', 
  'bg-purple-500/10'
];

// Default meal times for each category
const DEFAULT_MEAL_TIMES: Record<MealCategory, string> = {
  breakfast: '08:00',
  lunch: '12:30',
  dinner: '19:00',
  snacks: '15:30',
  drinks: '10:00',
  fruits: '10:30'
};

// Time suggestions for quick selection
const TIME_SUGGESTIONS = [
  '07:00', '07:30', '08:00', '08:30', '09:00', '12:00', '12:30', '13:00',
  '18:00', '18:30', '19:00', '19:30', '20:00', '15:00', '15:30', '16:00'
];

// Get week dates based on a reference date
const getWeekDates = (referenceDate: Date = new Date(), language = 'en') => {
  const weekStart = startOfWeek(referenceDate, { weekStartsOn: 1 }); // Start from Monday
  return DAYS_OF_WEEK.map((day, index) => ({
    dayName: day,
    date: addDays(weekStart, index),
    formattedDate: format(addDays(weekStart, index), 'PP', { locale: getDateLocale(language) }),
    shortDate: format(addDays(weekStart, index), 'MMM d', { locale: getDateLocale(language) }),
    dayOfMonth: format(addDays(weekStart, index), 'd'),
    isToday: isSameDay(addDays(weekStart, index), new Date())
  }));
};

export function MealPlanList({ searchFilter = '' }: { searchFilter?: string }) {
  const { language } = useLanguage();
  const [plans, setPlans] = useState<MealPlan[]>(getLS(LS_KEYS.MEAL_PLANS, []));
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editingMeal, setEditingMeal] = useState<{ day: string; category: MealCategory; meal: MealPlanItem } | null>(null);
  const [editMealName, setEditMealName] = useState('');
  const [editMealCalories, setEditMealCalories] = useState('');
  const [editMealTime, setEditMealTime] = useState('');
  const [addDay, setAddDay] = useState(DAYS_OF_WEEK[0]);
  const [addCategory, setAddCategory] = useState<MealCategory>('breakfast');
  const [addMealName, setAddMealName] = useState('');
  const [addMealCalories, setAddMealCalories] = useState('');
  const [mealPhoto, setMealPhoto] = useState('');
  const [recipeEstimate, setRecipeEstimate] = useState<RecipeEstimate>(EMPTY_RECIPE);
  const estimatedNutrition = estimateRecipe(recipeEstimate);
  const manualCalories = Number(addMealCalories);
  const customCalories = addMealCalories.trim()
    ? (Number.isFinite(manualCalories) && manualCalories > 0 ? manualCalories : undefined)
    : estimatedNutrition?.calories;
  const [addMealTime, setAddMealTime] = useState(DEFAULT_MEAL_TIMES.breakfast);
  const [addMealMode, setAddMealMode] = useState<'database' | 'custom'>('database');
  const [mealSearch, setMealSearch] = useState('');
  const matchesMeal = useMealSearch(Boolean(mealSearch.trim()));
  const [weekOffset, setWeekOffset] = useState(0); // 0 = current week, 1 = next week, -1 = previous week
  const [calendarDate, setCalendarDate] = useState(format(new Date(), 'yyyy-MM-dd'));

  // Calculate week dates based on offset
  const weekDates = useMemo(() => {
    const baseDate = new Date(`${calendarDate}T12:00:00`);
    baseDate.setDate(baseDate.getDate() + (weekOffset * 7));
    return getWeekDates(baseDate, language);
  }, [weekOffset, calendarDate, language]);

  const save = (updated: MealPlan[]) => { 
    setPlans(updated); 
    setLS(LS_KEYS.MEAL_PLANS, updated); 
  };

  const deletePlan = (id: string) => {
    save(plans.filter(p => p.id !== id));
    if (selectedPlan === id) setSelectedPlan(null);
    toast.success(t.planDeleted);
  };

  const plan = plans.find(p => p.id === selectedPlan);
  const weekKey = format(weekDates[0].date, 'yyyy-MM-dd');
  const planDays = useMemo<Record<string, MealPlanDay>>(() => {
    if (!plan) return {};
    if (plan.weeks?.[weekKey]) return plan.weeks[weekKey];
    const legacyWeek = plan.weekStart || format(startOfWeek(new Date(plan.created_at), { weekStartsOn: 1 }), 'yyyy-MM-dd');
    return legacyWeek === weekKey ? plan.days : {};
  }, [plan, weekKey]);

  const updateWeekDays = (planId: string, days: Record<string, MealPlanDay>) => {
    save(plans.map(p => p.id === planId
      ? { ...p, weeks: { ...(p.weeks || {}), [weekKey]: days } }
      : p));
  };

  const addMealToPlan = () => {
    if (!addMealName.trim() || !plan) return;
    if (typeof customCalories !== 'number' || customCalories <= 0) return;
    const calories = Math.round(customCalories);
    const nutrition = !addMealCalories.trim() && estimatedNutrition ? estimatedNutrition : undefined;
    const meal: MealPlanItem = { 
      id: crypto.randomUUID(), 
      name: addMealName, 
      calories,
      customMeal: true,
      nutrition,
      recipeEstimate: nutrition ? recipeEstimate : undefined,
      imageUrl: mealPhoto || undefined,
      time: addMealTime || DEFAULT_MEAL_TIMES[addCategory],
      date: weekDates.find(w => w.dayName === addDay)?.date.toISOString() || new Date().toISOString()
    };
    const days = { ...planDays };
    days[addDay] = { breakfast: [], lunch: [], dinner: [], snacks: [], drinks: [], fruits: [], ...days[addDay] };
    if (!days[addDay][addCategory]) days[addDay][addCategory] = [];
    days[addDay] = { ...days[addDay], [addCategory]: [...days[addDay][addCategory], meal] };
    updateWeekDays(plan.id, days);
    // Save to daily meals for nutrition tracking
    saveToDailyMeals(addMealName, calories, addCategory, addMealTime, weekDates.find(w => w.dayName === addDay)?.date, meal);
    toast.success(`${addMealName} added to ${addDay} ${addCategory} at ${addMealTime} • ~${calories} kcal estimated`);
    setAddMealName(''); 
    setAddMealCalories('');
    setRecipeEstimate(EMPTY_RECIPE);
    setMealPhoto('');
    setAddMealTime(DEFAULT_MEAL_TIMES[addCategory]); 
    setAddOpen(false); 
    setMealSearch('');
  };

  const addDatabaseMealToPlan = (dbMeal: any) => {
    if (!plan) return;
    const meal: MealPlanItem = { 
      id: crypto.randomUUID(), 
      name: dbMeal.name, 
      calories: dbMeal.nutrition.calories,
      time: addMealTime || DEFAULT_MEAL_TIMES[addCategory],
      date: weekDates.find(w => w.dayName === addDay)?.date.toISOString() || new Date().toISOString()
    };
    const days = { ...planDays };
    days[addDay] = { breakfast: [], lunch: [], dinner: [], snacks: [], drinks: [], fruits: [], ...days[addDay] };
    if (!days[addDay][addCategory]) days[addDay][addCategory] = [];
    days[addDay] = { ...days[addDay], [addCategory]: [...days[addDay][addCategory], meal] };
    updateWeekDays(plan.id, days);
    saveToDailyMeals(dbMeal.name, dbMeal.nutrition.calories, addCategory, addMealTime, weekDates.find(w => w.dayName === addDay)?.date);
    toast.success(`${dbMeal.name} added to ${addDay} ${addCategory} at ${addMealTime}`);
    setAddMealName(''); 
    setAddMealCalories(''); 
    setAddMealTime(DEFAULT_MEAL_TIMES[addCategory]); 
    setAddOpen(false); 
    setMealSearch('');
  };

  const saveToDailyMeals = (name: string, calories: number, category: string, time: string, mealDate?: Date, custom?: MealPlanItem) => {
    try {
      const dateKey = format(mealDate || new Date(), 'yyyy-MM-dd');
      const stored = JSON.parse(localStorage.getItem(`th_daily_meals_${dateKey}`) || '[]');
      const dbMeal = getMealDatabase().find(m => m.name === name);
      
      // Check for duplicate
      const exists = stored.some((item: any) => item.mealName === name && item.scheduledTime === time);
      if (exists) return;
      
      stored.push({
        id: crypto.randomUUID(),
        mealId: custom ? custom.id : dbMeal?.id || name,
        mealName: name,
        calories: custom ? calories : dbMeal?.nutrition.calories ?? calories,
        protein: custom?.nutrition?.protein ?? dbMeal?.nutrition.protein ?? 0,
        carbs: custom?.nutrition?.carbs ?? dbMeal?.nutrition.carbs ?? 0,
        fats: custom?.nutrition?.fats ?? dbMeal?.nutrition.fats ?? 0,
        nutrition: custom?.nutrition,
        recipeEstimate: custom?.recipeEstimate,
        imageUrl: custom?.imageUrl,
        customMeal: Boolean(custom),
        macrosUnknown: Boolean(custom && !custom.nutrition),
        nutritionEstimated: Boolean(custom),
        category,
        timestamp: (mealDate || new Date()).toISOString(),
        scheduledTime: time,
        logged: false,
        mealPlanId: 'timetable',
      });
      localStorage.setItem(`th_daily_meals_${dateKey}`, JSON.stringify(stored));
    } catch {}
  };

  const filteredMeals = getMealDatabase().filter(m =>
    matchesMeal(m, mealSearch) && m.category === addCategory
  );

  const removeMeal = (day: string, category: MealCategory, mealId: string) => {
    if (!plan) return;
    const days = { ...planDays };
    days[day] = { ...days[day], [category]: days[day][category].filter((m: MealPlanItem) => m.id !== mealId) };
    updateWeekDays(plan.id, days);
    toast.success(t.mealRemoved);
  };

  const startEditMeal = (day: string, category: MealCategory, meal: MealPlanItem) => {
    setEditingMeal({ day, category, meal });
    setEditMealName(meal.name);
    setEditMealCalories(String(meal.calories));
    setEditMealTime(meal.time || DEFAULT_MEAL_TIMES[category]);
    setEditOpen(true);
  };

  const saveEditMeal = () => {
    if (!editingMeal || !plan) return;
    const days = { ...planDays };
    days[editingMeal.day] = {
        ...days[editingMeal.day],
        [editingMeal.category]: days[editingMeal.day][editingMeal.category].map((m: MealPlanItem) =>
          m.id === editingMeal.meal.id ? { 
            ...m, 
            name: editMealName, 
            calories: parseInt(editMealCalories) || 0,
            time: editMealTime || DEFAULT_MEAL_TIMES[editingMeal.category]
          } : m
        ),
      };
    updateWeekDays(plan.id, days);
    setEditOpen(false); 
    setEditingMeal(null);
    toast.success(t.mealUpdated);
  };

  const navigateWeek = (direction: 'prev' | 'next') => {
    setWeekOffset(prev => direction === 'next' ? prev + 1 : prev - 1);
  };


  const t = {
        noPlan: "No plan selected", 
        noPlans: "No meal plans yet", 
        create: "Create a plan to get started", 
        selectPlan: "View", 
        delete: "Delete", 
        addMeal: "Add Meal", 
        day: "Day", 
        category: "Category", 
        name: "Meal Name", 
        calories: "Calories", 
        time: "Time", 
        add: "Add", 
        back: "Back to Plans",
        week: "Week",
        previousWeek: "Previous Week",
        nextWeek: "Next Week",
        today: "Today", todaySchedule: "Today's Meal Schedule", todayTag: "Today", database: "Meal Database", custom: "Custom Meal",
        search: "Search meals...", noMeals: "No meals found", mealName: "Meal Name",
        addButton: "Add", edit: "Edit Meal", saveChanges: "Save Changes",
        fromDatabase: "From Database", quickSelect: "Quick select", example: "e.g. Grilled Chicken Salad",
        nameLabel: "Name", planDeleted: "Plan deleted", mealRemoved: "Meal removed", mealUpdated: "Meal updated",
        noMatch: "No meal plans match \"{name}\"", created: "Created"
      };

  if (selectedPlan && plan) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <Button variant="outline" onClick={() => setSelectedPlan(null)} className="hover:bg-primary/10">
            {t.back}
          </Button>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Utensils className="h-5 w-5 text-primary" />
            <T>{plan.name}</T>
          </h2>
          
          {/* Week Navigation */}
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => navigateWeek('prev')}>
              ← {t.previousWeek}
            </Button>
            <Input aria-label={'Choose week date'} type="date" className="w-auto" value={calendarDate} onChange={e => { setCalendarDate(e.target.value); setWeekOffset(0); }} />
            <Badge variant="outline" className="px-3 py-1">
              <Calendar className="h-3 w-3 mr-1" />
              {weekDates[0].shortDate} - {weekDates[6].shortDate}
            </Badge>
            <Button variant="outline" size="sm" onClick={() => navigateWeek('next')}>
              {t.nextWeek} →
            </Button>
            {weekOffset !== 0 && (
              <Button variant="ghost" size="sm" onClick={() => setWeekOffset(0)}>
                {t.today}
              </Button>
            )}
          </div>

          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="bg-gradient-to-r from-primary to-primary/80">
                <Plus className="h-4 w-4 mr-1" />
                {t.addMeal}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                    <DialogTitle>{t.addMeal}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>{t.day}</Label>
                    <Select value={addDay} onValueChange={setAddDay}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {weekDates.map(({ dayName, formattedDate, isToday }) => (
                          <SelectItem key={dayName} value={dayName}>
                            <div className="flex items-center gap-2">
                              <span>{format(weekDates.find(w => w.dayName === dayName)!.date, 'EEEE', { locale: getDateLocale(language) })}</span>
                              <span className="text-xs text-muted-foreground">{formattedDate}</span>
                              {isToday && <Badge variant="secondary" className="text-[8px]">{t.todayTag}</Badge>}
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>{t.category}</Label>
                    <Select value={addCategory} onValueChange={(v) => { 
                      setAddCategory(v as MealCategory); 
                      setAddMealTime(DEFAULT_MEAL_TIMES[v as MealCategory]);
                      setMealSearch(''); 
                    }}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CATEGORIES.map(c => (
                          <SelectItem key={c} value={c} className="capitalize">
                            {categoryLabel(c, language)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Time Selection */}
                <div className="space-y-2">
                  <Label>{t.time}</Label>
                  <div className="flex gap-2">
                    <Input 
                      type="time" 
                      value={addMealTime} 
                      onChange={(e) => setAddMealTime(e.target.value)}
                      className="flex-1"
                    />
                    <Select value={addMealTime} onValueChange={setAddMealTime}>
                      <SelectTrigger className="w-[140px]">
                        <SelectValue placeholder={t.quickSelect} />
                      </SelectTrigger>
                      <SelectContent>
                        {TIME_SUGGESTIONS.map(time => (
                          <SelectItem key={time} value={time}>{time}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <Tabs value={addMealMode} onValueChange={(v) => { 
                  setAddMealMode(v as 'database' | 'custom'); 
                  setAddMealName(''); 
                  setAddMealCalories('');
                  setRecipeEstimate(EMPTY_RECIPE);
                  setMealPhoto('');
                }}>
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="database">{t.fromDatabase}</TabsTrigger>
                    <TabsTrigger value="custom">{t.custom}</TabsTrigger>
                  </TabsList>
                  <TabsContent value="database" className="space-y-3">
                    <div className="relative">
                      <Search className="absolute left-2 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input 
                        placeholder={t.search}
                        value={mealSearch} 
                        onChange={(e) => setMealSearch(e.target.value)} 
                        className="pl-8" 
                      />
                    </div>
                    <div className="max-h-96 overflow-y-auto space-y-2 border rounded-lg p-3 bg-muted/50">
                      {filteredMeals.length === 0 ? 
                        <p className="text-sm text-muted-foreground text-center py-4">{t.noMeals}</p> :
                        filteredMeals.map(meal => (
                          <motion.div 
                            key={meal.id} 
                            whileHover={{ scale: 1.01 }} 
                            className="flex items-center justify-between p-2 bg-background border rounded-lg hover:bg-muted transition-colors"
                          >
                            <div className="flex-1">
                              <p className="font-medium text-sm"><T>{meal.name}</T></p>
                              <p className="text-xs text-muted-foreground">
                                {meal.nutrition.calories} kcal • P: {meal.nutrition.protein}g • C: {meal.nutrition.carbs}g • F: {meal.nutrition.fats}g
                              </p>
                            </div>
                            <Button size="sm" onClick={() => addDatabaseMealToPlan(meal)}>{t.addButton}</Button>
                          </motion.div>
                        ))}
                    </div>
                  </TabsContent>
                  <TabsContent value="custom" className="space-y-3">
                    <div>
                      <Label>{t.mealName}</Label>
                      <Input 
                        value={addMealName} 
                        onChange={e => setAddMealName(e.target.value)} 
                        placeholder={t.example}
                      />
                    </div>
                    <div>
                      <Label>{t.calories}</Label>
                      <Input type="number" min="1" value={addMealCalories}
                        onChange={e => setAddMealCalories(e.target.value)}
                        placeholder="Optional if you add ingredients" />
                    </div>
                    <BarcodeLookup onUse={(name, calories) => { setAddMealName(name); setAddMealCalories(String(calories)); }} />
                    <MealPhotoInput value={mealPhoto} onChange={setMealPhoto} />
                    <RecipeEstimateEditor value={recipeEstimate} onChange={setRecipeEstimate} />
                    <Button onClick={addMealToPlan} disabled={!addMealName.trim() || !(Number(customCalories) > 0)} className="w-full">
                      {t.addButton}
                    </Button>
                  </TabsContent>
                </Tabs>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {/* Edit Meal Dialog */}
        <Dialog open={editOpen} onOpenChange={setEditOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t.edit}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>{t.nameLabel}</Label>
                <Input value={editMealName} onChange={e => setEditMealName(e.target.value)} />
              </div>
              <div>
                <Label>{t.calories}</Label>
                <Input type="number" value={editMealCalories} onChange={e => setEditMealCalories(e.target.value)} />
              </div>
              <div>
                <Label>{t.time}</Label>
                <div className="flex gap-2">
                  <Input 
                    type="time" 
                    value={editMealTime} 
                    onChange={(e) => setEditMealTime(e.target.value)}
                    className="flex-1"
                  />
                  <Select value={editMealTime} onValueChange={setEditMealTime}>
                    <SelectTrigger className="w-[140px]">
                    <SelectValue placeholder={t.quickSelect} />
                    </SelectTrigger>
                    <SelectContent>
                      {TIME_SUGGESTIONS.map(time => (
                        <SelectItem key={time} value={time}>{time}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Button onClick={saveEditMeal} className="w-full">{t.saveChanges}</Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Stylish Timetable with Accurate Dates */}
        <div className="overflow-x-auto rounded-xl border border-border shadow-sm">
          <table className="w-full border-collapse min-w-[1000px]">
            <thead>
              <tr>
                <th className="p-3 text-left font-semibold text-sm bg-gradient-to-r from-primary/5 to-primary/10 border-b border-r w-28">
                  <div className="flex items-center gap-1">
                    <Calendar className="h-4 w-4 text-blue-500" />
                    {t.day}
                  </div>
                </th>
                {CATEGORIES.map(c => (
                  <th key={c} className={`p-3 text-left font-semibold text-sm border-b border-r bg-gradient-to-r ${CATEGORY_COLORS[c]} capitalize`}>
                    <div className="flex items-center gap-2">
                      <span className="mr-1">{CATEGORY_ICONS[c]}</span>
                      <span>{categoryLabel(c, language)}</span>
                      <Badge variant="outline" className="ml-1 text-[10px]">
                        {DEFAULT_MEAL_TIMES[c]}
                      </Badge>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <AnimatePresence>
                {weekDates.map(({ dayName, formattedDate, shortDate, dayOfMonth, isToday }, dayIdx) => {
                  const dayData = { breakfast: [], lunch: [], dinner: [], snacks: [], drinks: [], fruits: [], ...planDays[dayName] };
                  return (
                    <motion.tr 
                      key={`${dayName}-${weekOffset}`} 
                      initial={{ opacity: 0, x: -20 }} 
                      animate={{ opacity: 1, x: 0 }} 
                      transition={{ delay: dayIdx * 0.05 }}
                      className={`hover:bg-muted/30 transition-colors ${isToday ? 'bg-primary/5' : ''}`}
                    >
                      <td className={`p-3 font-semibold text-sm border-b border-r ${DAY_COLORS[dayIdx]} rounded-l`}>
                        <div className="flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full ${isToday ? 'bg-primary' : 'bg-primary/40'}`} />
                          <div className="flex flex-col">
                            <div className="flex items-center gap-1">
                              <span>{format(weekDates.find(w => w.dayName === dayName)!.date, 'EEEE', { locale: getDateLocale(language) })}</span>
                              {isToday && (
                                <Badge variant="default" className="text-[8px] h-4 px-1">{t.todayTag}</Badge>
                              )}
                            </div>
                            <span className="text-[10px] text-muted-foreground">
                              {formattedDate}
                            </span>
                          </div>
                        </div>
                      </td>
                      {CATEGORIES.map(cat => (
                        <td key={cat} className="p-2 align-top min-w-[220px] border-b border-r">
                          <div className="space-y-1.5">
                            <AnimatePresence>
                              {dayData[cat].map((meal: MealPlanItem) => (
                                <motion.div 
                                  key={meal.id} 
                                  initial={{ opacity: 0, scale: 0.9 }} 
                                  animate={{ opacity: 1, scale: 1 }} 
                                  exit={{ opacity: 0, scale: 0.9 }}
                                  className="flex items-center justify-between bg-background border rounded-lg p-2 text-sm group hover:shadow-sm transition-all hover:border-primary/30"
                                >
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-1">
                                      <Clock className="h-3 w-3 text-muted-foreground" />
                                      <span className="text-xs font-mono text-muted-foreground">
                                        {meal.time || DEFAULT_MEAL_TIMES[cat]}
                                      </span>
                                    </div>
                                    <span className="font-medium truncate block"><T>{meal.name}</T></span>
                                    {meal.calories > 0 && (
                                      <Badge variant="secondary" className="text-[10px] mt-0.5">
                                        {meal.calories} kcal
                                      </Badge>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <Button 
                                      variant="ghost" 
                                      size="icon" 
                                      className="h-6 w-6" 
                                      onClick={() => startEditMeal(dayName, cat, meal)}
                                    >
                                      <Edit3 className="h-3 w-3 text-primary" />
                                    </Button>
                                    <Button 
                                      variant="ghost" 
                                      size="icon" 
                                      className="h-6 w-6" 
                                      onClick={() => removeMeal(dayName, cat, meal.id)}
                                    >
                                      <X className="h-3 w-3 text-destructive" />
                                    </Button>
                                  </div>
                                </motion.div>
                              ))}
                            </AnimatePresence>
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              className="w-full text-xs h-7 text-muted-foreground border border-dashed border-muted-foreground/20 hover:border-primary/40 hover:text-primary"
                              onClick={() => { 
                                setAddDay(dayName); 
                                setAddCategory(cat); 
                                setAddMealTime(DEFAULT_MEAL_TIMES[cat]); 
                                setAddOpen(true); 
                              }}
                            >
                              <Plus className="h-3 w-3 mr-1" />
                              Add
                            </Button>
                          </div>
                        </td>
                      ))}
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            </tbody>
          </table>
        </div>

        {/* Daily Schedule Summary for Today */}
        {weekDates.some(w => w.isToday) && (
          <div className="mt-6 p-4 bg-muted/30 rounded-lg border">
            <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              {t.todaySchedule} ({format(new Date(), 'MMMM d, yyyy', { locale: getDateLocale(language) })})
            </h3>
            <div className="space-y-2">
              {CATEGORIES.map(cat => {
                const today = weekDates.find(w => w.isToday)?.dayName || DAYS_OF_WEEK[new Date().getDay() === 0 ? 6 : new Date().getDay() - 1];
                const todayMeals = planDays[today]?.[cat] || [];
                if (todayMeals.length === 0) return null;
                
                return (
                  <div key={cat} className="flex items-center gap-3 text-sm">
                    <Badge variant="outline" className="w-20 capitalize">{categoryLabel(cat, language)}</Badge>
                    <div className="flex-1 flex flex-wrap gap-2">
                      {todayMeals.map((meal: MealPlanItem) => (
                        <Badge key={meal.id} variant="secondary" className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {meal.time || DEFAULT_MEAL_TIMES[cat]} - {meal.name}
                          {meal.calories > 0 && ` (${meal.calories} kcal)`}
                        </Badge>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </motion.div>
    );
  }

  if (plans.length === 0) {
    return (
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="text-center py-12">
        <motion.div animate={{ y: [0, -8, 0] }} transition={{ duration: 2, repeat: Infinity }}>
          <CalendarDays className="mx-auto h-16 w-16 text-primary/40" />
        </motion.div>
        <h3 className="mt-4 text-sm font-semibold text-foreground">{t.noPlans}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{t.create}</p>
      </motion.div>
    );
  }

  const filteredPlans = plans.filter(p => 
    !searchFilter || p.name.toLowerCase().includes(searchFilter.toLowerCase()) || 
    (p.description || '').toLowerCase().includes(searchFilter.toLowerCase())
  );

  if (filteredPlans.length === 0 && searchFilter) {
    return (
      <div className="text-center py-8">
        <p className="text-muted-foreground">{t.noMatch.replace('{name}', searchFilter)}</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {filteredPlans.map((p, idx) => (
        <motion.div key={p.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: idx * 0.1 }}>
          <Card className="hover:shadow-lg transition-all hover:border-primary/30 group">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg flex items-center gap-2">
                <motion.span animate={{ rotate: [0, 5, -5, 0] }} transition={{ duration: 3, repeat: Infinity, repeatDelay: 2 }}>
                  <CalendarDays className="h-5 w-5 text-primary" />
                </motion.span>
                <T>{p.name}</T>
              </CardTitle>
              {p.description && <p className="text-sm text-muted-foreground"><T>{p.description}</T></p>}
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground mb-3">{t.created} {new Date(p.created_at).toLocaleDateString(language)}</p>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => {
                  setCalendarDate(p.weekStart || format(startOfWeek(new Date(p.created_at), { weekStartsOn: 1 }), 'yyyy-MM-dd'));
                  setWeekOffset(0);
                  setSelectedPlan(p.id);
                }} className="flex-1 bg-gradient-to-r from-primary to-primary/80">
                  {t.selectPlan}
                </Button>
                <Button size="sm" variant="destructive" onClick={() => deletePlan(p.id)} className="opacity-70 group-hover:opacity-100 transition-opacity">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      ))}
    </div>
  );
}
