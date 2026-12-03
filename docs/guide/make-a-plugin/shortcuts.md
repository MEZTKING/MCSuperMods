# Shortcuts

Point `shortcuts` (Tier 1, data; experimental). Default keys for the plugin's own [commands](commands.md), in the manifest's `data` file:

```json
{ "shortcuts": [{ "command": "sample.welcome.open-board", "keys": "Mod+Alt+W" }] }
```

`keys` are `+`-joined names, modifiers first. `Mod` is Ctrl on Windows and Linux and Cmd on macOS. MCSuperMods owns the key map, so a key is **not given** when:

- MCSuperMods uses it already, or keeps it for itself: editing text (`Mod+C`, `Mod+V`, `Mod+F`…), the window (`Mod+W`, `Mod+Q`, `Alt+F4`), zoom, the developer tools, `Tab`, and `F1`, `F11` and `F12`;
- it is a plain typing key without a modifier (only the function keys may be used alone);
- the user chose it for something else, or an earlier plugin has it;
- it names a command the plugin does not have, or keys the app does not know.

A refused key is listed on the plugin's card in Settings → Plugins with the reason; the command still works from the palette. The sample gives Ctrl+Alt+W (Cmd+Alt+W) to **Open the welcome board**.
