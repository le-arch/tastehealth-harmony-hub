import React, { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Sparkles } from 'lucide-react';
import { getLS, LS_KEYS, ProfileData } from '@/utils/localStorage';
import { MealDBItem } from '@/data/mealDatabase';
import { getMealDatabase } from '@/utils/customMealDatabase';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { getMealRules, matchesMealRules, preferenceScore } from '@/features/nutrition-intelligence/suitability';
import T from '@/components/T';

const MealRecommendations: React.FC = () => {
  const profile = getLS<ProfileData | null>(LS_KEYS.PROFILE, null);
  const prefs = getLS<any>('th_nutrition_prefs', { dietType: 'balanced', allergies: '', calorieGoal: '2000' });
  const [selected, setSelected] = useState<MealDBItem | null>(null);

  const calorieGoal = parseInt(profile?.calorieGoal || prefs.calorieGoal) || 2000;
  const perMealCal = Math.round(calorieGoal / 3);

  const rules = getMealRules();
  const dietaryRestrictions = rules.restrictions;
  const allergies = rules.allergies;
  const recommended = getMealDatabase()
    .filter(meal => meal.nutrition.calories > 0 && matchesMealRules(meal, rules))
    .sort((a, b) => preferenceScore(b, rules) - preferenceScore(a, rules)
      || Math.abs(a.nutrition.calories - perMealCal) - Math.abs(b.nutrition.calories - perMealCal))
    .slice(0, 6);

  if (recommended.length === 0) return <Card><CardHeader><CardTitle>Recommended for you</CardTitle></CardHeader>
    <CardContent><p className="text-sm text-muted-foreground">No recipes match the recorded restrictions. Review your preferences and ingredient lists.</p></CardContent></Card>;

  const tt = { title: 'Recommended For You', viewHint: 'Click to view nutrition', basedOn: 'Based on', perMeal: 'kcal/meal target', avoiding: 'Avoiding', nutrition: 'Nutrition Facts', nutrient: 'Nutrient', amount: 'Amount', calories: 'Calories', protein: 'Protein', carbs: 'Carbs', fats: 'Fats', fiber: 'Fiber', sugar: 'Sugar', sodium: 'Sodium', balanced: 'balanced' };

  const restrictionLabels = dietaryRestrictions.length > 0
    ? dietaryRestrictions.map(r => r.charAt(0).toUpperCase() + r.slice(1)).join(', ')
    : tt.balanced;

  return (
    <>
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-amber-500" />
            {tt.title}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {recommended.map(meal => (
              <button
                type="button"
                key={meal.id}
                onClick={() => setSelected(meal)}
                className="text-left rounded-lg overflow-hidden border group hover:shadow-md focus:ring-2 focus:ring-primary/50 transition-all"
                title={tt.viewHint}
              >
                <img src={meal.image} alt={meal.name} className="w-full h-20 object-cover group-hover:scale-105 transition-transform" />
                <div className="p-2">
                  <p className="text-xs font-medium truncate"><T>{meal.name}</T></p>
                  <div className="flex items-center gap-1 mt-1">
                    <Badge variant="secondary" className="text-[10px]">{meal.nutrition.calories} kcal</Badge>
                    <Badge variant="outline" className="text-[10px]">P:{meal.nutrition.protein}g</Badge>
                  </div>
                </div>
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground mt-2">Check full ingredient labels and cross-contact before eating. Recipe nutrition is estimated.</p>
          <p className="text-xs text-muted-foreground mt-2">
            {tt.basedOn} {restrictionLabels} • ~{perMealCal} {tt.perMeal}
            {allergies.length > 0 && ` • ${tt.avoiding}: ${allergies.join(', ')}`}
          </p>
        </CardContent>
      </Card>

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-md">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle><T>{selected.name}</T></DialogTitle>
              </DialogHeader>
              <img src={selected.image} alt={selected.name} className="w-full h-40 object-cover rounded-lg" />
              <p className="text-sm text-muted-foreground"><T>{selected.description}</T></p>
              <h3 className="font-semibold text-sm">{tt.nutrition}</h3>
              <Table>
                <TableHeader>
                  <TableRow><TableHead>{tt.nutrient}</TableHead><TableHead className="text-right">{tt.amount}</TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow><TableCell>{tt.calories}</TableCell><TableCell className="text-right font-medium">{selected.nutrition.calories} kcal</TableCell></TableRow>
                  <TableRow><TableCell>{tt.protein}</TableCell><TableCell className="text-right">{selected.nutrition.protein}g</TableCell></TableRow>
                  <TableRow><TableCell>{tt.carbs}</TableCell><TableCell className="text-right">{selected.nutrition.carbs}g</TableCell></TableRow>
                  <TableRow><TableCell>{tt.fats}</TableCell><TableCell className="text-right">{selected.nutrition.fats}g</TableCell></TableRow>
                  <TableRow><TableCell>{tt.fiber}</TableCell><TableCell className="text-right">{selected.nutrition.fiber}g</TableCell></TableRow>
                  {!selected.nutrientsIncomplete && <TableRow><TableCell>{tt.sugar}</TableCell><TableCell className="text-right">{selected.nutrition.sugar}g</TableCell></TableRow>}
                  {!selected.nutrientsIncomplete && <TableRow><TableCell>{tt.sodium}</TableCell><TableCell className="text-right">{selected.nutrition.sodium}mg</TableCell></TableRow>}
                </TableBody>
              </Table>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

export default MealRecommendations;
