# Themes

Point `themes` (Tier 1, data; experimental). Colour themes people choose in **Settings → Looks** ([Looks](../looks.md)), in the manifest's `data` file:

```json
{
  "themes": [
    {
      "id": "sample.welcome.sunrise",
      "name": "Sunrise",
      "light": { "bg": "#fdf6ec", "panel": "#ffffff", "border": "#d9c9b3", "text": "#22190f", "muted": "#6b5a45", "accent": "#8a4b00", "error": "#b3261e", "warning": "#7a5200" },
      "dark": { "bg": "#1d1712", "panel": "#2a211a", "border": "#4a3b2c", "text": "#f6ecdf", "muted": "#c2b29d", "accent": "#ffb454", "error": "#ff8a80", "warning": "#ffd27a" }
    }
  ]
}
```

- A theme gives all eight colours, `bg`, `panel`, `border`, `text`, `muted`, `accent`, `error` and `warning`, as `#rrggbb`, once for light and once for dark. **A theme follows the computer for light or dark**: it uses its dark colours when the computer is set to dark.
- MCSuperMods checks each theme and refuses it whole, with the reason in Looks, unless text is at least 4.5 to 1 against the background and the panel, and the accent and error colours are at least 3 to 1 against the panel, in both sets. The id starts with the plugin's namespace, the name is at most 60 letters, and a plugin may bring at most 8 themes.
- A theme changes MCSuperMods' own colours, the text editor included; previews of Minecraft things and Try it keep the game's colours.
- When the plugin is off, MCSuperMods uses its own look and keeps the person's choice until the plugin is back.
