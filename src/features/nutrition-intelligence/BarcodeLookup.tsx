import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface Product {
  name: string;
  caloriesPer100g: number;
  allergens?: string;
}
interface Detector { detect(image: Blob): Promise<{ rawValue: string }[]> }
type DetectorConstructor = new () => Detector;

export default function BarcodeLookup({ onUse }: { onUse: (name: string, calories: number) => void }) {
  const [code, setCode] = useState('');
  const [grams, setGrams] = useState('100');
  const [product, setProduct] = useState<Product | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const Detector = (globalThis as unknown as { BarcodeDetector?: DetectorConstructor }).BarcodeDetector;

  const scan = async (file?: File) => {
    if (!file || !Detector) return;
    try {
      const results = await new Detector().detect(file);
      const value = results.map(result => result.rawValue).find(raw => /^\d{8,14}$/.test(raw));
      if (!value) throw new Error('No barcode');
      setCode(value); setProduct(null); setMessage('Barcode detected. Select Look up product to continue.');
    } catch { setMessage('No product barcode found. Enter the number printed on the package.'); }
  };
  const lookup = async () => {
    if (!/^\d{8,14}$/.test(code.trim())) { setMessage('Enter an 8–14 digit product barcode.'); return; }
    setBusy(true); setProduct(null); setMessage('');
    try {
      const response = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code.trim()}.json?fields=product_name,nutriments,allergens`, {
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error('Lookup failed');
      const data = await response.json();
      const item = data.product;
      const kcal = item?.nutriments?.['energy-kcal_100g'];
      if (data.status !== 1 || !item?.product_name || typeof kcal !== 'number' || !Number.isFinite(kcal) || kcal < 0) {
        setMessage('No usable calorie data found. Enter calories manually or use the ingredient estimator.'); return;
      }
      setProduct({ name: item.product_name, caloriesPer100g: kcal, allergens: item.allergens });
    } catch { setMessage('Product lookup is unavailable. You can still estimate ingredients or enter calories.'); }
    finally { setBusy(false); }
  };
  const weight = Number(grams);
  return <details className="space-y-3 rounded-lg border p-3">
    <summary className="cursor-pointer text-sm font-semibold">Look up a packaged food</summary>
    <p className="text-xs text-muted-foreground">Look up a barcode with Open Food Facts. Only the barcode is sent when you select Look up product.</p>
    <div><Label htmlFor="product-code">Product barcode</Label>
      <Input id="product-code" inputMode="numeric" value={code} onChange={e => { setCode(e.target.value.replace(/\D/g, '')); setProduct(null); }} /></div>
    {Detector && <div><Label htmlFor="barcode-image">Read barcode from image</Label>
      <input id="barcode-image" type="file" accept="image/*" capture="environment" className="block w-full text-sm" onChange={e => scan(e.target.files?.[0])} /></div>}
    <Button type="button" variant="outline" size="sm" disabled={busy || !code} onClick={lookup}>{busy ? 'Looking up…' : 'Look up product'}</Button>
    {message && <p role="status" className="text-sm">{message}</p>}
    {product && <div className="space-y-2">
      <p className="text-sm font-medium" data-no-translate>{product.name} · {product.caloriesPer100g} kcal / 100 g</p>
      <p className="text-xs text-muted-foreground" data-no-translate>{product.allergens || 'Allergen information unavailable. Check the package label.'}</p>
      <Label htmlFor="product-grams">Portion in grams</Label>
      <Input id="product-grams" type="number" min="1" value={grams} onChange={e => setGrams(e.target.value)} />
      <Button type="button" disabled={!Number.isFinite(weight) || weight <= 0} onClick={() => {
        onUse(product.name, Math.round(product.caloriesPer100g * weight / 100)); setMessage('Calorie estimate copied. Review before adding the meal.');
      }}>Use {Number.isFinite(weight) && weight > 0 ? Math.round(product.caloriesPer100g * weight / 100) : '—'} kcal</Button>
    </div>}
    <p className="text-xs text-muted-foreground">Data from <a className="underline" href="https://world.openfoodfacts.org/" target="_blank" rel="noreferrer">Open Food Facts</a>. Verify the package ingredients and values.</p>
  </details>;
}
