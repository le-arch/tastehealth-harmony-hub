import { supabase } from "@/integrations/supabase/client";

const CACHE_KEY = "th_i18n_cache_v2";
type Cache = Record<string, Record<string, string>>;
const pending = new Map<string, Promise<string>>();

const loadCache = (): Cache => {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}"); } catch { return {}; }
};

const saveCache = (cache: Cache) => {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch { /* Storage may be full. */ }
};

/** Shared translation service used by the app-wide translator. */
export async function translateBatch(texts: string[], language: string): Promise<string[]> {
  if (!texts.length || language === "en") return texts;
  const cached = loadCache()[language] || {};
  const key = (text: string) => `${language}:${text}`;
  const hasCached = (text: string) => Object.prototype.hasOwnProperty.call(cached, text);
  const fresh = [...new Set(texts.filter((text) => text && !hasCached(text) && !pending.has(key(text))))];

  if (fresh.length) {
    const request = supabase.functions.invoke("translate-text", { body: { texts: fresh, target: language } })
      .then(({ data, error }) => {
        if (error) throw error;
        if (!Array.isArray(data?.translations) || data.translations.length !== fresh.length) {
          throw new Error("Invalid translation response");
        }
        const translations = new Map(fresh.map((text, index) => [text, String(data.translations[index] || text)]));
        const latest = loadCache();
        latest[language] = { ...(latest[language] || {}), ...Object.fromEntries(translations) };
        saveCache(latest);
        return translations;
      });
    fresh.forEach((text) => {
      const itemKey = key(text);
      const item = request.then((translations) => translations.get(text) || text).finally(() => {
        if (pending.get(itemKey) === item) pending.delete(itemKey);
      });
      pending.set(itemKey, item);
    });
  }

  return Promise.all(texts.map((text) => hasCached(text) ? cached[text] : pending.get(key(text)) ?? text));
}
