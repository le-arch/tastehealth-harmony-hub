const ALLERGEN_GROUPS: Record<string, string[]> = {
  nut: ['peanut', 'groundnut', 'almond', 'walnut', 'cashew', 'pecan', 'hazelnut', 'pistachio', 'macadamia', 'nut'],
  'tree nut': ['almond', 'walnut', 'cashew', 'pecan', 'hazelnut', 'pistachio', 'macadamia', 'brazil nut', 'tree nut'],
  peanut: ['peanut', 'groundnut'], groundnut: ['peanut', 'groundnut'],
  dairy: ['milk', 'dairy', 'cheese', 'butter', 'cream', 'yogurt', 'yoghurt', 'whey', 'casein', 'ghee'],
  milk: ['milk', 'dairy', 'cheese', 'butter', 'cream', 'yogurt', 'yoghurt', 'whey', 'casein', 'ghee'],
  shellfish: ['shellfish', 'shrimp', 'prawn', 'crayfish', 'crab', 'lobster', 'oyster', 'mussel'],
  shrimp: ['shellfish', 'shrimp', 'prawn', 'crayfish', 'crab', 'lobster'],
  prawn: ['shellfish', 'shrimp', 'prawn', 'crayfish', 'crab', 'lobster'],
  crayfish: ['shellfish', 'shrimp', 'prawn', 'crayfish', 'crab', 'lobster'],
  gluten: ['gluten', 'wheat', 'barley', 'rye', 'flour', 'malt', 'couscous', 'semolina'],
  wheat: ['wheat', 'gluten', 'barley', 'rye', 'flour', 'malt', 'couscous', 'semolina'],
  fish: ['fish', 'salmon', 'tuna', 'tilapia', 'sardine', 'mackerel', 'anchov', 'cod', 'herring'],
  egg: ['egg', 'mayonnaise', 'mayo'],
  soy: ['soy', 'soya', 'tofu', 'tempeh', 'edamame'],
};
const french: Record<string, string> = {
  arachide: 'peanut', 'huile d’arachide': 'peanut', lait: 'milk', 'produits laitiers': 'dairy',
  oeuf: 'egg', oeufs: 'egg', ble: 'wheat', soja: 'soy', poisson: 'fish',
  crustaces: 'shellfish', crustace: 'shellfish', noix: 'nut', sesame: 'sesame',
};
const normalize = (value: string) => value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').replace(/’/g, "'").trim();
const ingredientTranslations: Record<string, string[]> = {
  peanut: ['arachide', 'cacahuete'], groundnut: ['arachide'], almond: ['amande'],
  walnut: ['noix'], cashew: ['noix de cajou'], milk: ['lait'], cheese: ['fromage'],
  butter: ['beurre'], cream: ['creme'], yogurt: ['yaourt'], fish: ['poisson'],
  salmon: ['saumon'], tuna: ['thon'], shrimp: ['crevette'], prawn: ['crevette'],
  crab: ['crabe'], lobster: ['homard'], egg: ['oeuf'], wheat: ['ble'],
  barley: ['orge'], flour: ['farine'], soy: ['soja'], sesame: ['sesame'],
};

export function matchesAllergen(text: string, allergy: string): boolean {
  const normalizedText = normalize(text);
  let key = normalize(allergy).replace(/_/g, ' ');
  key = french[key] || key;
  if (!(key in ALLERGEN_GROUPS) && key.endsWith('s')) key = key.slice(0, -1);
  if (!key) return false;
  const aliases = ALLERGEN_GROUPS[key] || [key];
  return aliases.some(alias => [alias, ...(ingredientTranslations[alias] || [])]
    .some(word => normalizedText.includes(normalize(word))));
}
