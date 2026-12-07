# screen-layout: the cross-language screen layout golden

Shared golden of [ADR 0142](../../docs/adr/0142-client-batch.md) D2 and D14 (brief B1004): the runtime's pure `ScreenGeometry` (`engine-mod/src/main/java/dev/mcsupermods/runtime/client/screen/ScreenGeometry.java`), from which `MsmScreen` draws a project screen in game, and the Screen Studio (brief B1010), which draws the same screen in the app, must put every part in the same place on both targets (26.3 and 26.4 place slots alike; B1000 CS3). The font is not known here: a text's place is its top-left corner, never its width.

## The rules

Written from ADR 0142 D2, never from vanilla's screen classes. Everything is in GUI pixels (the window's pixels over the GUI scale), x to the right and y downwards.

- **GUI size.** The window's width and height over the GUI scale, rounded up (`ceil(window / scale)`), as `fixtures/hud-layout`.
- **The background's corner** (`origin`): `(gui_width - width) / 2`, `(gui_height - height) / 2`, each divided as integers divide, rounding towards zero (`Math.trunc` in JavaScript). Every place in a definition is from this corner; on the screen it moves by it.
- **The background** is the part `width` by `height` of its picture, from the picture's top-left corner (a 256 by 256 picture with the panel in its corner works, as does a picture of exactly the screen's size).
- **Words.** The title at `title` (default 8, 6, colour `#404040`); the player's inventory label ("Inventory", always `#404040`) at the first inventory slot's item area moved up `inventory_label_above` (12) pixels, not drawn when `player_inventory` is `false`; each label where written. A label's text is a language key when the game has a translation for it, else plain text.
- **Slots.** The screen's slots in the order written, then, unless the inventory is hidden, the player's 27 inventory slots (rows of nine, `slot_size` 18 apart, from `player_inventory` or `8, height - 82`) and the 9 hotbar slots `hotbar_gap` (58) below the first row. A place is the top-left of the 16 by 16 item area; slot frames are part of the background picture.
- **Bars.** A bar's rectangle is its `x`, `y` and its picture's full size. A bar of source `progress` shows data value 2 of data value 3 (cook progress of total time), `fuel` data value 0 of data value 1 (burn time left of the fuel's burn time): the furnace's four values, signed 16-bit on the wire (ADR 0142 CL3). The filled length along the direction is `ceil(size × value / max)` in integers, at most `size`, and 0 when `value` or `max` is 0 or less. `right` draws the left part, `left` the right part, `up` the bottom part, `down` the top part, each where it sits in the full picture, so `cut` is `[x, y, u, v, width, height]` from the bar's corner and in the picture (`[0, 0, 0, 0, 0, 0]` draws nothing).

## The file

`golden.json`, `format` 1, keys sorted, every value an integer:

- `constants` (written): `item_size`, `slot_size`, `hotbar_gap`, `inventory_label_above`, `label_grey`, `default_size`, `default_title`, `default_inventory_x`, `default_inventory_from_bottom`, and `bar_sources` (each source's `value_index`, `max_index` and default `direction`).
- `views` (input): `window` `[w, h]` and `scale`: 1920 by 1080 at scales 1 to 4 and 854 by 480 (the game's first window, the client GameTest's) at 2.
- `screens`: each with `id` and `name` (the same id), `definition` (input: the screen file exactly as `msm/<ns>/screen/<path>.json` holds it, and the same file the client GameTest opens, `engine-mod/src/gametest/resources/msm/msm_test/screen/`) and `pictures` (input: each picture id to its `[width, height]`); written: `layout`, from the background's corner (`background` `[x, y, w, h]`, `title` `[x, y]`, `inventory_label` `[x, y]` or `null`, `labels` `[[x, y]]`, `slots` `[{role, index, x, y}]` with roles `storage`, `input`, `fuel`, `output`, `player_inventory` (index 9 to 35, the player's inventory slot) and `player_hotbar` (index 0 to 8), `bars` `[{source, direction, picture, rect}]`), and `cases`, one per entry of the top-level `views` in its order, each in GUI pixels on the screen: `window`, `scale`, `gui` `[w, h]`, `left`, `top` (the background's corner), `title` `[x, y]`, `slots` (the screen's own slots in the definition's order, `[x, y]` of each item area), `inventory` (the 27, row by row) and `hotbar` (the 9), both left out when the inventory is hidden, and also `background`, `inventory_label`, `labels` and `bars` (rectangles in `layout.bars`' order). The Screen Studio (B1010) reads `screens[].name`, `definition` and `cases` and compares the fields a case has; it ignores the others.
- `bar_cuts`: inputs `direction`, `size` `[w, h]`, `value`, `max`; written `filled` and `cut`.

The three screens: `msm_test:kiln` (a machine: input, fuel, output, a progress arrow to the right and a fuel flame up, a coloured title, a plain label and a language key label, the inventory where vanilla puts it), `msm_test:satchel` (a two-row container, 196 by 200, the inventory and title moved, a coloured label) and `msm_test:bare` (a hopper-sized container, 120 by 64, the inventory hidden).

## Who writes and checks it

- **Runtime (the writer):** `engine-mod/src/test/java/dev/mcsupermods/runtime/client/screen/ScreenLayoutGoldenTest.java` recomputes every written value from the inputs and fails when the file differs; it also checks each `definition` is the GameTest screen file of its id. After changing a rule on purpose: `cd engine-mod && UPDATE_GOLDENS=1 ./gradlew --no-daemon test --tests '*ScreenLayoutGoldenTest'` (JDK 25). To add a case, add its inputs and run the writer. The client GameTest `MsmScreenClientGameTest` opens the same screens in game on both versions and checks the screen's own corner, slot places and drawn parts against `ScreenGeometry`.
- **App (reader):** the Screen Studio (B1010) reads this file in a unit test and must give the same `origin`, places and cuts. It never writes it.
