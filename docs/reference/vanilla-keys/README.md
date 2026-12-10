# Vanilla key bindings (B406 dumps)

Dumped on 2026-11-14 by the B406 spike (vehicles batch; answers in [ADR 0090](../../adr/0090-vehicles.md)'s findings) in the running client, headless on Linux, for
26.3 and 26.4-snapshot-7 (Fabric Loader reports `26.4-alpha.7`). They are the source of `TargetFacts.controls` (ADR 0088
D9, brief B410); nothing reads them at build time.

`vanilla-keys-26.4.json` was dumped again on 2026-12-10 by B1215 in the 26.4 release client (ADR 0149 D2), by the same
method: a throwaway client GameTest run by `./gradlew runClientGameTest -Pmc=26.4` under Xvfb with Mesa's EGL, calling
only public methods (`Options.keyMappings`, `KeyMapping.getName`, `getDefaultKey`, `getCategory`, the `KEY_*` and
`MOUSE_BUTTON_*` constants of `InputConstants` through `Type.getOrCreate`), deleted afterwards. Against snapshot-7: one
new control, `key.repeatRecipeOrTrade` (R, category `minecraft:inventory`); every name and code table the same; the
debug controls keep their names (`key.debug.fpsCharts` and `key.debug.improvedTransparency` are still there and there
is no `key.debug.fps`, although the release's vanilla-mcdoc `Keybind` enum swaps them). `registeredOutside` names a
vanilla control `KeyMapping.get` finds that is in neither `Options.keyMappings` nor `Options.debugKeys`
(`key.debug.environmentAttributeOptions`, F3+5); it is not in `vanillaKeys`, as B406 counted only `keyMappings`.

- `keyNames`: every valid `InputConstants` name: the `KEY_*` and `MOUSE_BUTTON_*` constants, plus every keyboard code from
  0 to 400 that has a name, plus `key.keyboard.unknown` (unbound). Equal on both versions (255 names).
- `keyNamesFromInputConstants`: the constants only (122 names).
- `keyboardNamesByCode0to400`, `mouseNamesByCode0to10`: the name of each code. Keyboard codes are USB HID usage ids (SDL
  scancodes: 4 is `a`), not GLFW key codes; mouse codes start at 1 (`key.mouse.left`), 0 is not a button.
- `vanillaKeys`: each vanilla control (category in the `minecraft` namespace) to its default key; `vanillaCategories`
  their categories. Most `key.debug.*` controls are vanilla's F3 combinations (`key.debug.modifier` is F3); the spike
  did not measure whether they also take the plain key, so a conflict check should treat them apart. The differences between the versions: 26.3 `key.socialInteractions` (P) is 26.4 `key.otherPlayers` (P), and the 26.4 release adds `key.repeatRecipeOrTrade` (R).
- `nonVanillaMappings`: the spike's own two test keys (26.3); on 26.4 the runtime's and its GameTest mod's keys; ignore them.
