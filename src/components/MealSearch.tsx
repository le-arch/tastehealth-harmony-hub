
import { useState, useMemo, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Search, Heart, ArrowLeft, Clock, Users, ChefHat } from "lucide-react";
import { MEAL_CATEGORIES, MealDBItem } from "@/data/mealDatabase";
import { getMealDatabase } from '@/utils/customMealDatabase';
import { getLS, setLS, LS_KEYS, FavoriteMeal } from "@/utils/localStorage";
import { toast } from "sonner";
import { useMealSearch } from '@/i18n/useMealSearch';
import T from '@/components/T';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface MealSearchProps {
  onSelectMeal: (mealId: string) => void;
}

const MealSearch = ({ onSelectMeal }: MealSearchProps) => {
  const [searchTerm, setSearchTerm] = useState("");
  const matchesMeal = useMealSearch(Boolean(searchTerm.trim()));
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedMeal, setSelectedMeal] = useState<MealDBItem | null>(null);
  const [favorites, setFavorites] = useState<FavoriteMeal[]>(getLS(LS_KEYS.FAVORITES, []));

  const [visibleCount, setVisibleCount] = useState(24);
  const t = {
    back: 'Back to meals', nutrition: 'Nutrition Facts', nutrient: 'Nutrient', amount: 'Amount', calories: 'Calories', protein: 'Protein', carbs: 'Carbohydrates', fats: 'Fats', fiber: 'Fiber', sugar: 'Sugar', sodium: 'Sodium', ingredients: 'Ingredients', method: 'Method',
    search: 'Search meals by name or description…', all: 'All', none: 'No meals found matching your search.', loadMore: 'Load More', remaining: 'remaining',
    removed: 'removed from favorites', added: 'added to favorites!', proteinUnit: 'protein', custom: 'Personal recipe', approximate: 'Calorie values are estimates',
  };
  const categoryName = (category: string) => category;

  const filtered = useMemo(() => getMealDatabase().filter(m => {
    const matchSearch = matchesMeal(m, searchTerm);
    const matchCat = selectedCategory === "all" || m.category === selectedCategory;
    return matchSearch && matchCat;
  }), [searchTerm, selectedCategory, matchesMeal]);

  const isFavorited = (id: string) => favorites.some(f => f.id === id);

  const toggleFavorite = (meal: MealDBItem) => {
    let updated: FavoriteMeal[];
    if (isFavorited(meal.id)) {
      updated = favorites.filter(f => f.id !== meal.id);
      toast.success(`${meal.name} ${t.removed}`);
    } else {
      updated = [...favorites, {
        id: meal.id, name: meal.name, calories: meal.nutrition.calories,
        protein: meal.nutrition.protein, carbs: meal.nutrition.carbs,
        fats: meal.nutrition.fats, imageUrl: meal.image, category: meal.category,
      }];
      toast.success(`${meal.name} ${t.added}`);
    }
    setFavorites(updated);
    setLS(LS_KEYS.FAVORITES, updated);
  };

  if (selectedMeal) {
    return (
      <div className="space-y-6">
        <Button variant="outline" onClick={() => setSelectedMeal(null)} className="flex items-center gap-2">
          <ArrowLeft className="h-4 w-4" /> {t.back}
        </Button>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div>
            <img src={selectedMeal.image} alt={selectedMeal.name} className="w-full h-64 object-cover rounded-xl" />
            <div className="mt-4 flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold"><T>{selectedMeal.name}</T></h2>
                <p className="text-muted-foreground"><T>{selectedMeal.description}</T></p>
              </div>
              <Button variant="ghost" size="icon" onClick={() => toggleFavorite(selectedMeal)}>
                <Heart className={`h-6 w-6 ${isFavorited(selectedMeal.id) ? 'fill-red-500 text-red-500' : 'text-muted-foreground'}`} />
              </Button>
            </div>
            <Badge className="mt-2 capitalize">{categoryName(selectedMeal.category)}</Badge>
          </div>
          <div className="space-y-4">
            <Card>
              <CardContent className="pt-4">
                <h3 className="font-semibold mb-3 text-lg">{t.nutrition}</h3>
                {selectedMeal.nutritionEstimated && <p className="text-xs text-muted-foreground mb-2">{t.approximate}</p>}
                <Table>
                  <TableHeader>
                    <TableRow><TableHead>{t.nutrient}</TableHead><TableHead className="text-right">{t.amount}</TableHead></TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow><TableCell>{t.calories}</TableCell><TableCell className="text-right font-medium">{selectedMeal.nutrition.calories > 0 ? selectedMeal.nutrition.calories + ' kcal' : 'Unavailable'}</TableCell></TableRow>
                    {!selectedMeal.macrosUnknown && <TableRow><TableCell>{t.protein}</TableCell><TableCell className="text-right">{selectedMeal.nutrition.protein}g</TableCell></TableRow>}
                    {!selectedMeal.macrosUnknown && <TableRow><TableCell>{t.carbs}</TableCell><TableCell className="text-right">{selectedMeal.nutrition.carbs}g</TableCell></TableRow>}
                    {!selectedMeal.macrosUnknown && <TableRow><TableCell>{t.fats}</TableCell><TableCell className="text-right">{selectedMeal.nutrition.fats}g</TableCell></TableRow>}
                    {!selectedMeal.macrosUnknown && <TableRow><TableCell>{t.fiber}</TableCell><TableCell className="text-right">{selectedMeal.nutrition.fiber}g</TableCell></TableRow>}
                    {!selectedMeal.nutrientsIncomplete && !selectedMeal.macrosUnknown && <TableRow><TableCell>{t.sugar}</TableCell><TableCell className="text-right">{selectedMeal.nutrition.sugar}g</TableCell></TableRow>}
                    {!selectedMeal.nutrientsIncomplete && !selectedMeal.macrosUnknown && <TableRow><TableCell>{t.sodium}</TableCell><TableCell className="text-right">{selectedMeal.nutrition.sodium}mg</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardContent className="pt-4">
              <h3 className="font-semibold mb-3 text-lg flex items-center gap-2"><ChefHat className="h-5 w-5" /> {t.ingredients}</h3>
              <ul className="space-y-1">
                    {selectedMeal.recipe.ingredients.map((ing, i) => (
                  <li key={i} className="flex items-center gap-2 text-sm py-1 border-b last:border-0">
                    <span className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
                    <T>{ing}</T>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <h3 className="font-semibold mb-3 text-lg flex items-center gap-2"><Clock className="h-5 w-5" /> {t.method}</h3>
              <ol className="space-y-2">
                {selectedMeal.recipe.method.map((step, i) => (
                  <li key={i} className="flex gap-3 text-sm py-1">
                    <span className="font-bold text-primary shrink-0">{i + 1}.</span>
                    <T>{step}</T>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1 relative">
          <Input placeholder={t.search} value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-10" />
          <Search className="h-4 w-4 absolute left-3 top-3 text-muted-foreground" />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Badge variant={selectedCategory === "all" ? "default" : "outline"} className="cursor-pointer" onClick={() => setSelectedCategory("all")}>{t.all}</Badge>
        {MEAL_CATEGORIES.map(cat => (
          <Badge key={cat} variant={selectedCategory === cat ? "default" : "outline"} className="cursor-pointer capitalize" onClick={() => setSelectedCategory(cat)}>{categoryName(cat)}</Badge>
        ))}
      </div>
      {filtered.length === 0 ? (
        <div className="text-center py-12"><p className="text-muted-foreground">{t.none}</p></div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.slice(0, visibleCount).map(meal => (
              <Card key={meal.id} className="cursor-pointer hover:shadow-lg transition-shadow overflow-hidden group" onClick={() => setSelectedMeal(meal)}>
                <div className="relative">
                  <img src={meal.image} alt={meal.name} loading="lazy" className="w-full h-40 object-cover group-hover:scale-105 transition-transform duration-300" />
                  <Button variant="ghost" size="icon" className="absolute top-2 right-2 bg-background/80 backdrop-blur-sm rounded-full" onClick={(e) => { e.stopPropagation(); toggleFavorite(meal); }}>
                    <Heart className={`h-4 w-4 ${isFavorited(meal.id) ? 'fill-red-500 text-red-500' : ''}`} />
                  </Button>
                  <Badge className="absolute bottom-2 left-2 capitalize">{categoryName(meal.category)}</Badge>
                </div>
                <CardContent className="p-3">
                  <h3 className="font-semibold text-sm mb-1"><T>{meal.name}</T></h3>
                  <p className="text-xs text-muted-foreground mb-2 line-clamp-1"><T>{meal.description}</T></p>
                  <div className="flex gap-2 flex-wrap">
                    <Badge variant="secondary" className="text-xs">{meal.nutrition.calories > 0 ? '~' + meal.nutrition.calories + ' kcal' : 'Nutrition unavailable'}</Badge>
                    {!meal.macrosUnknown && <Badge variant="outline" className="text-xs">{meal.nutrition.protein}g {t.proteinUnit}</Badge>}
                    {meal.nutritionEstimated && <Badge variant="outline" className="text-xs">{t.approximate}</Badge>}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          {visibleCount < filtered.length && (
            <div className="text-center pt-4">
              <Button variant="outline" onClick={() => setVisibleCount(c => c + 24)}>
                {t.loadMore} ({filtered.length - visibleCount} {t.remaining})
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default MealSearch;
