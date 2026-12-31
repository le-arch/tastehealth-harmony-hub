import type { Locale } from "date-fns";
import { ar, de, enUS, es, faIR, fr, he, hi, id, it, ja, ko, nl, pl, pt, ru, th, tr, uk, vi, zhCN, zhTW } from "date-fns/locale";

const locales: Record<string, Locale> = {
  ar, de, en: enUS, es, fa: faIR, fr, he, hi, id, it, ja, ko, nl, pl, pt, ru, th, tr, uk, vi,
  "zh-CN": zhCN, "zh-TW": zhTW,
};

export function getDateLocale(language: string): Locale {
  return locales[language] || locales[language.split("-")[0].toLowerCase()] || enUS;
}
