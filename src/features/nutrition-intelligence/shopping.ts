export interface ShoppingItem { name: string; amount: number | null; unit: string; recipes: number }
const fractions: Record<string, number> = { '½': .5, '¼': .25, '¾': .75, '⅓': 1/3, '⅔': 2/3, '⅛': .125 };
const units: Record<string, string> = {
  g: 'g', gram: 'g', grams: 'g', kg: 'kg', kilogram: 'kg', kilograms: 'kg',
  cup: 'cup', cups: 'cup', tbsp: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp',
  tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp', clove: 'clove', cloves: 'clove',
};

/** Combine only matching ingredient names and units. Unclear quantities remain as written. */
export function buildShoppingList(ingredients: string[]): ShoppingItem[] {
  const items = new Map<string, ShoppingItem>();
  for (const original of ingredients) {
    const text = original.trim();
    const match = text.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?|[½¼¾⅓⅔⅛])\s*([\s\S]*)$/);
    let amount: number | null = null, unit = '', name = text;
    if (match) {
      const number = match[1].trim();
      if (fractions[number]) amount = fractions[number];
      else if (number.includes('/')) {
        const parts = number.split(/\s+/);
        const [a, b] = parts[parts.length - 1].split('/').map(Number);
        if (b > 0) amount = (parts.length > 1 ? Number(parts[0]) : 0) + a / b;
      } else amount = Number(number);
      const rest = match[2].trim();
      const unitMatch = rest.match(/^(kg|grams?|g|cups?|tbsp|tablespoons?|tsp|teaspoons?|cloves?)\b\s*(.*)$/i);
      if (unitMatch) { unit = units[unitMatch[1].toLowerCase()]; name = unitMatch[2].trim(); }
      else { unit = 'count'; name = rest; }
      if (!name || amount === null || !Number.isFinite(amount)) { amount = null; unit = ''; name = text; }
    }
    const key = [name.toLowerCase(), unit, amount === null ? 'unmeasured' : 'measured'].join('|');
    const previous = items.get(key);
    if (previous) {
      if (amount !== null && previous.amount !== null) previous.amount += amount;
      previous.recipes++;
    } else items.set(key, { name, amount, unit, recipes: 1 });
  }
  return [...items.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function shoppingLabel(item: ShoppingItem): string {
  if (item.amount === null) return item.name;
  const amount = Math.round(item.amount * 100) / 100;
  return `${amount} ${item.unit === 'count' ? '' : item.unit + ' '}${item.name}`;
}
