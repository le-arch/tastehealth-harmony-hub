
import type React from "react";
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { getLS, setLS, LS_KEYS, MealPlan, createEmptyWeek } from "@/utils/localStorage";
import { startOfWeek, format } from "date-fns";

interface CreateMealPlanDialogProps {
  onMealPlanCreated?: () => void;
  buttonText?: string;
  buttonIcon?: React.ReactNode;
}

export function CreateMealPlanDialog({ onMealPlanCreated, buttonText = "Create Meal Plan", buttonIcon = <Plus className="mr-2 h-4 w-4" /> }: CreateMealPlanDialogProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const t = { button: buttonText, title: 'Create Meal Plan', name: 'Plan Name', nameHint: 'Enter plan name', description: 'Description', descriptionHint: 'Description (optional)', create: 'Create Plan', created: 'Meal plan created!' };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const plans = getLS<MealPlan[]>(LS_KEYS.MEAL_PLANS, []);
    const newPlan: MealPlan = {
      id: crypto.randomUUID(), name, description, created_at: new Date().toISOString(),
      weekStart: format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd'),
      days: createEmptyWeek(),
    };
    setLS(LS_KEYS.MEAL_PLANS, [...plans, newPlan]);
    toast.success(t.created);
    setOpen(false); setName(""); setDescription("");
    onMealPlanCreated?.();
    // Force re-render by dispatching storage event
    window.dispatchEvent(new Event('storage'));
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>{buttonIcon}{t.button}</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{t.title}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="plan-name" className="block text-sm font-medium mb-1">{t.name}</label>
            <Input id="plan-name" placeholder={t.nameHint} value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <label htmlFor="plan-description" className="block text-sm font-medium mb-1">{t.description}</label>
            <Textarea id="plan-description" placeholder={t.descriptionHint} value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
          </div>
          <Button type="submit" disabled={!name} className="w-full">{t.create}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
