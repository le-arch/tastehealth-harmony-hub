// Translate app strings through Google Cloud Translation or the configured AI gateway.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function decodeEntities(value: string): string {
  const named: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };
  return value.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (entity, code: string) => {
    if (code[0] !== "#") return named[code.toLowerCase()] || entity;
    const number = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return number >= 0 && number <= 0x10ffff ? String.fromCodePoint(number) : entity;
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { texts, target } = await req.json();
    if (!Array.isArray(texts) || !target) {
      return new Response(JSON.stringify({ error: "texts[] and target required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (target === "en") {
      return new Response(JSON.stringify({ translations: texts }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const languageNames: Record<string, string> = {
      fr: "French", es: "Spanish", pt: "Portuguese", de: "German", it: "Italian", nl: "Dutch",
      ar: "Arabic", "zh-CN": "Simplified Chinese", "zh-TW": "Traditional Chinese", ja: "Japanese",
      ko: "Korean", hi: "Hindi", sw: "Swahili", ha: "Hausa", yo: "Yoruba", ig: "Igbo",
      ru: "Russian", tr: "Turkish", pl: "Polish", uk: "Ukrainian", vi: "Vietnamese",
      th: "Thai", id: "Indonesian", he: "Hebrew", fa: "Persian", ur: "Urdu",
    };
    const langName = languageNames[target] || target;

    // Use Google Cloud Translation when its server-side secret is configured.
    // The key stays in Supabase secrets and is never shipped to the browser.
    const GOOGLE_TRANSLATE_API_KEY = Deno.env.get("GOOGLE_TRANSLATE_API_KEY");
    if (GOOGLE_TRANSLATE_API_KEY) {
      try {
        const protectedTexts = texts.map((text: string) => {
          const values: string[] = [];
          const masked = text.replace(/TasteHealth|\{\{[^{}]+\}\}|\{[^{}]+\}|%[sd]/g, (value) => {
            values.push(value);
            return `ZXQPH${values.length - 1}QXZ`;
          });
          return { masked, values };
        });
        const googleResponse = await fetch(`https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(GOOGLE_TRANSLATE_API_KEY)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ q: protectedTexts.map((item) => item.masked), target, format: "text" }),
        });
        if (!googleResponse.ok) throw new Error(`Google returned ${googleResponse.status}`);
        const googleData = await googleResponse.json();
        if (!Array.isArray(googleData.data?.translations) || googleData.data.translations.length !== texts.length) {
          throw new Error("Invalid Google translation response");
        }
        const translations = googleData.data.translations.map((item: { translatedText?: string }, index: number) =>
          decodeEntities(item.translatedText || "").replace(/ZXQPH(\d+)QXZ/g, (token, position) => protectedTexts[index].values[Number(position)] ?? token)
        );
        return new Response(JSON.stringify({ translations }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      } catch (error) {
        console.error("Google Cloud Translation failed; using configured AI fallback.", String(error));
      }
    }
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("Translation provider is not configured");
    const numbered = texts.map((t: string, i: number) => `${i + 1}. ${t}`).join("\n");

    const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Lovable-API-Key": LOVABLE_API_KEY,
        "X-Lovable-AIG-SDK": "vercel-ai-sdk",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          {
            role: "system",
            content: `Translate each numbered app string into ${langName}. Preserve the meaning, formatting, placeholders, product names (including TasteHealth), emojis, and punctuation. Do not add explanations. Return ONLY a JSON object: {"items":["translation1","translation2",...]} in the same order. No commentary.`,
          },
          { role: "user", content: numbered },
        ],
        response_format: { type: "json_object" },
      }),
    });

    if (!resp.ok) {
      const body = await resp.text();
      if (resp.status === 429) {
        return new Response(JSON.stringify({ error: "rate_limited" }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      if (resp.status === 402) {
        return new Response(JSON.stringify({ error: "credits_exhausted" }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      throw new Error(`Gateway ${resp.status}: ${body}`);
    }

    const data = await resp.json();
    const content = data.choices?.[0]?.message?.content || "{}";
    const parsed = JSON.parse(content);
    if (!Array.isArray(parsed.items) || parsed.items.length !== texts.length || !parsed.items.every((item: unknown) => typeof item === "string")) {
      throw new Error("Invalid translation response");
    }
    const items = parsed.items;

    return new Response(JSON.stringify({ translations: items }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
