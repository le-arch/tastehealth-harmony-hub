import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { translateBatch } from "@/i18n/translate";

type TranslationRecord = { source: string; translated: string; language: string };
type TextJob = { node: Text; source: string; original: string; prefix: string; suffix: string; expected: string };
type AttributeJob = { element: Element; attribute: string; source: string; expected: string };

const textRecords = new WeakMap<Text, TranslationRecord>();
const attributeRecords = new WeakMap<Element, Map<string, TranslationRecord>>();
const TEXT_EXCLUSIONS = "script,style,noscript,textarea,input,code,pre,[contenteditable='true'],[data-no-translate]";
const ATTRIBUTE_EXCLUSIONS = "script,style,noscript,code,pre,[contenteditable='true'],[data-no-translate]";
const TRANSLATED_ATTRIBUTES = ["aria-label", "placeholder", "title", "alt"];

/** Translate visible app copy centrally, including content rendered after navigation. */
export default function AutoTranslate() {
  const { language } = useLanguage();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const languageRef = useRef(language);
  languageRef.current = language;

  useEffect(() => {
    const root = document.body;

    let timer: ReturnType<typeof setTimeout> | undefined;
    let disposed = false;
    const failedTexts = new Set<string>();
    setFailed(false);

    const translateJobs = async (textJobs: TextJob[], attributeJobs: AttributeJob[]) => {
      const jobs = [
        ...textJobs.map((job) => ({ source: job.source, apply: (translatedCore: string) => {
          if (job.node.nodeValue !== job.expected) return;
          const translated = `${job.prefix}${translatedCore}${job.suffix}`;
          textRecords.set(job.node, { source: job.original, translated, language });
          job.node.nodeValue = translated;
        }})),
        ...attributeJobs.map((job) => ({ source: job.source, apply: (translated: string) => {
          if (job.element.getAttribute(job.attribute) !== job.expected) return;
          const records = attributeRecords.get(job.element) || new Map<string, TranslationRecord>();
          records.set(job.attribute, { source: job.source, translated, language });
          attributeRecords.set(job.element, records);
          job.element.setAttribute(job.attribute, translated);
        }})),
      ];

      const unique = [...new Set(jobs.map((job) => job.source))].filter((source) => !failedTexts.has(source));
      for (let offset = 0; offset < unique.length; offset += 40) {
        const batch = unique.slice(offset, offset + 40);
        try {
          const translated = await translateBatch(batch, language);
          if (disposed || languageRef.current !== language) return;
          const map = new Map(batch.map((source, index) => [source, translated[index] || source]));
          jobs.filter((job) => map.has(job.source)).forEach((job) => job.apply(map.get(job.source) || job.source));
        } catch {
          if (disposed) return;
          batch.forEach((source) => failedTexts.add(source));
          setFailed(true);
        }
      }
    };

    const scan = (start: Node) => {
      const textJobs: TextJob[] = [];
      const attributeJobs: AttributeJob[] = [];
      const considerText = (node: Text) => {
        const parent = node.parentElement;
        if (!parent || parent.closest(TEXT_EXCLUSIONS)) return;
        const option = parent.closest("option");
        if (option && !option.hasAttribute("value")) return;

        const value = node.nodeValue || "";
        const record = textRecords.get(node);
        if (record && value === record.translated && record.language === language) return;
        const original = record && value === record.translated ? record.source : value;
        if (!/\p{L}/u.test(original) || /^(?:https?:\/\/\S+|\S+@\S+\.\S+)$/i.test(original.trim())) return;

        if (language === "en") {
          if (value !== original) node.nodeValue = original;
          textRecords.set(node, { source: original, translated: original, language });
          return;
        }
        const leading = original.match(/^\s*/)?.[0] || "";
        const trailing = original.match(/\s*$/)?.[0] || "";
        const core = original.slice(leading.length, original.length - trailing.length || original.length);
        if (!core) return;
        textJobs.push({ node, source: core, original, prefix: leading, suffix: trailing, expected: value });
      };

      const considerElement = (element: Element) => {
        if (element.closest(ATTRIBUTE_EXCLUSIONS)) return;
        for (const attribute of TRANSLATED_ATTRIBUTES) {
          const value = element.getAttribute(attribute);
          if (!value) continue;
          const record = attributeRecords.get(element)?.get(attribute);
          if (record && value === record.translated && record.language === language) continue;
          const source = record && value === record.translated ? record.source : value;
          if (language === "en") {
            if (source !== value) element.setAttribute(attribute, source);
            const records = attributeRecords.get(element) || new Map<string, TranslationRecord>();
            records.set(attribute, { source, translated: source, language });
            attributeRecords.set(element, records);
          } else {
            attributeJobs.push({ element, attribute, source, expected: value });
          }
        }
      };

      if (start.nodeType === Node.TEXT_NODE) considerText(start as Text);
      else if (start.nodeType === Node.ELEMENT_NODE) {
        const element = start as Element;
        considerElement(element);
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
        let current: Node | null;
        while ((current = walker.nextNode())) {
          if (current.nodeType === Node.TEXT_NODE) considerText(current as Text);
          else considerElement(current as Element);
        }
      }

      if (textJobs.length || attributeJobs.length) void translateJobs(textJobs, attributeJobs);
    };

    const pendingNodes = new Set<Node>();
    const scheduleScan = (nodes: Set<Node>) => {
      nodes.forEach((node) => pendingNodes.add(node));
      if (timer) return;
      timer = setTimeout(() => {
        timer = undefined;
        pendingNodes.forEach((node) => { if (node.isConnected) scan(node); });
        pendingNodes.clear();
      }, 60);
    };

    const observer = new MutationObserver((mutations) => {
      const targets = new Set<Node>();
      mutations.forEach((mutation) => {
        if (mutation.type === "characterData") targets.add(mutation.target);
        else if (mutation.type === "attributes") targets.add(mutation.target);
        else mutation.addedNodes.forEach((node) => targets.add(node));
      });
      if (targets.size) scheduleScan(targets);
    });

    observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: TRANSLATED_ATTRIBUTES });
    scan(root);

    return () => {
      disposed = true;
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, [language, retry]);

  if (!failed || language === "en") return null;
  return (
    <div data-no-translate role="status" className="fixed bottom-4 right-4 z-[100] rounded-lg border bg-background p-3 text-sm shadow-lg">
      Translation is unavailable. <button className="ml-1 font-medium underline" onClick={() => setRetry((value) => value + 1)}>Retry</button>
    </div>
  );
}
