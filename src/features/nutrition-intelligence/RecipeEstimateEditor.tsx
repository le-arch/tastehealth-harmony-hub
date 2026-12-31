import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { estimateRecipe, foods, type RecipeEstimate } from './estimate';

export const EMPTY_RECIPE: RecipeEstimate = { ingredients: [], servings: 1 };

export default function RecipeEstimateEditor({ value, onChange }: {
  value: RecipeEstimate; onChange: (value: RecipeEstimate) => void;
}) {
  const [foodId, setFoodId] = useState('');
  const [grams, setGrams] = useState('100');
  const estimate = estimateRecipe(value);
  const add = () => {
    const weight = Number(grams);
    if (!foodId || !Number.isFinite(weight) || weight <= 0) return;
    onChange({ ...value, ingredients: [...value.ingredients, { foodId, grams: weight }] });
    setFoodId('');
  };
  return <div className="space-y-3 rounded-lg border p-3">
    <div>
      <h3 className="text-sm font-semibold">Ingredient calorie estimator</h3>
      <p className="text-xs text-muted-foreground">Choose ingredients and enter their weighed amounts. Use the matching raw or cooked entry.</p>
    </div>
    <div className="grid grid-cols-[1fr_5rem] gap-2">
      <div><Label htmlFor="estimate-food">Ingredient</Label>
        <select id="estimate-food" className="h-10 w-full rounded-md border bg-background px-2 text-sm" value={foodId} onChange={e => setFoodId(e.target.value)}>
          <option value="">Choose food</option>
          {foods.map(food => <option key={food.id} value={food.id}>{food.name}</option>)}
        </select>
      </div>
      <div><Label htmlFor="estimate-grams">Grams</Label><Input id="estimate-grams" type="number" min="0.1" step="any" value={grams} onChange={e => setGrams(e.target.value)} /></div>
    </div>
    <Button type="button" variant="outline" size="sm" disabled={!foodId || !(Number(grams) > 0)} onClick={add}><Plus className="h-4 w-4" />Add ingredient</Button>
    {value.ingredients.map((item, index) => <div key={index} className="flex items-center justify-between text-sm gap-2">
      <span>{foods.find(food => food.id === item.foodId)?.name || item.foodId} · {item.grams} g</span>
      <Button type="button" variant="ghost" size="icon" aria-label="Remove ingredient" onClick={() => onChange({ ...value, ingredients: value.ingredients.filter((_, i) => i !== index) })}><X className="h-4 w-4" /></Button>
    </div>)}
    {value.ingredients.length > 0 && <>
      <div><Label htmlFor="estimate-servings">Servings in the whole recipe</Label>
        <Input id="estimate-servings" type="number" min="1" step="1" value={value.servings || ''} onChange={e => onChange({ ...value, servings: Number(e.target.value) })} />
      </div>
      {estimate ? <p className="text-sm font-medium" role="status">Per serving · ~{estimate.calories} kcal · P {estimate.protein} g · C {estimate.carbs} g · F {estimate.fats} g</p>
        : <p className="text-sm text-destructive">Enter a valid serving count.</p>}
    </>}
    <p className="text-xs text-muted-foreground">Estimates use USDA FoodData Central, Standard Reference 28. Preparation and portion sizes can change the result.</p>
  </div>;
}
