import { useEffect, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { getMealDatabase } from "@/utils/customMealDatabase";
import type { MealDBItem } from "@/data/mealDatabase";
import { translateBatch } from "./translate";

const normalize = (text: string) => text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().trim();

/** Search the original meal names and their translations in the selected language. */
export function useMealSearch(active: boolean) {
  const { language } = useLanguage();
  const [index, setIndex] = useState<{ language: string; entries: Record<string, string> }>({ language: "", entries: {} });

  useEffect(() => {
    if (!active || language === "en") return;
    let cancelled = false;
    const texts = [...new Set(getMealDatabase().flatMap((meal) => [meal.name, meal.description]).filter(Boolean))];
    const batches: string[][] = [];
    for (let i = 0; i < texts.length; i += 40) batches.push(texts.slice(i, i + 40));
    let next = 0;
    const worker = async () => {
      while (!cancelled && next < batches.length) {
        const batch = batches[next++];
        try {
          const translated = await translateBatch(batch, language);
          if (cancelled) return;
          const entries = Object.fromEntries(batch.map((text, i) => [text, translated[i] || text]));
          setIndex((previous) => ({ language, entries: { ...(previous.language === language ? previous.entries : {}), ...entries } }));
        } catch {
          // Original names remain searchable if the provider is unavailable.
        }
      }
    };
    void Promise.all(Array.from({ length: Math.min(3, batches.length) }, worker));
    return () => { cancelled = true; };
  }, [active, language]);

  return (meal: MealDBItem, query: string) => {
    const term = normalize(query);
    if (!term) return true;
    const entries = index.language === language ? index.entries : {};
    return [meal.name, meal.description, entries[meal.name] || "", entries[meal.description] || ""]
      .some((text) => normalize(text).includes(term));
  };
}
