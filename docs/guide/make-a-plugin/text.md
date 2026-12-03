# Text

Point `text` (Tier 1, data; experimental). The plugin's own words in other languages, as `locales/<language>.json` files listed in the manifest's `locales`:

```json
{
  "Add a welcome": "Willkommen hinzufügen",
  "Welcome board": "Willkommenstafel",
  "Saved {count} times": "{count} Mal gespeichert"
}
```

- A key is the words as the plugin writes them (a label is looked up by its own text, so labels need no special form), or a key the plugin uses only in code.
- In code, `context.text(key, values)` gives the words in the user's language, with `{name}` filled from `values`: `context.text('Saved {count} times', { count: 3 })`.
- The language is MCSuperMods' language if one is set, else the computer's, else the plugin's own words; an exact tag (`de-AT`) is tried before its base (`de`).
- Command titles, Home cards, Settings pages and the plugin's views use the plugin's words. MCSuperMods' own words cannot be replaced by a plugin yet.
