import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

export default function MealPhotoInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [error, setError] = useState('');
  const load = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 20 * 1024 * 1024) {
      setError('Choose an image smaller than 20 MB.'); return;
    }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      try {
        const scale = Math.min(1, 400 / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Image unavailable');
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        onChange(canvas.toDataURL('image/jpeg', 0.65));
        setError('');
      } catch { setError('Could not process this image.'); }
      finally { URL.revokeObjectURL(url); }
    };
    image.onerror = () => { URL.revokeObjectURL(url); setError('Could not open this image.'); };
    image.src = url;
  };
  return <div className="space-y-2">
    <Label htmlFor="meal-photo">Meal photo (optional)</Label>
    <input id="meal-photo" type="file" accept="image/*" className="block w-full text-sm" onChange={e => load(e.target.files?.[0])} />
    <p className="text-xs text-muted-foreground">Use the photo as a reference while selecting ingredients and portions.</p>
    {value && <div className="flex items-center gap-3"><img src={value} alt="Meal preview" className="h-16 w-16 rounded object-cover" />
      <Button type="button" variant="outline" size="sm" onClick={() => onChange('')}>Remove photo</Button></div>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}
