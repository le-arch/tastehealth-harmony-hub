# Automatic translation

The app-wide `AutoTranslate` component translates rendered interface text, recipe descriptions, ingredients, and instructions as they appear. It also handles labels, placeholders, tooltips, and image descriptions. Original database records stay unchanged. Journal entries and text being edited are excluded.

Choose a language in the sidebar or Settings. The picker includes common languages and accepts another Google Translate language code through **Other language**. Dates use the selected locale when available.

## Google Cloud Translation

The Supabase `translate-text` function uses Google Cloud Translation when the `GOOGLE_TRANSLATE_API_KEY` secret is configured. Enable the Cloud Translation API for the Google Cloud project and set the key in Supabase secrets. Keep it on the server.

```sh
supabase secrets set GOOGLE_TRANSLATE_API_KEY=YOUR_KEY
supabase functions deploy translate-text
```

The function can also use the existing Lovable AI gateway when `LOVABLE_API_KEY` is configured. Translation requires a configured provider and an internet connection. Translated text is cached in the browser. Review provider pricing and the text sent to the provider before enabling it for production.
