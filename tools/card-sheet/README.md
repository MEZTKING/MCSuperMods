# card-sheet

The contact sheet of every card picture (ADR 0143 D8, B1053).

```sh
node tools/card-sheet/index.ts --out <file.png> [--title <words>]
```

It draws, at 240 by 150 and through the app's own code (`cardStill`, `lookStill` and `drawnStill` with the library's `artLookPng` and the pure PNG codec), every card of:

- **Home**: the first five Featured cards, Learn's two (icons, drawn as grey boxes marked `icon`), then every gallery group;
- **the Catalogue**: the game types, then **More to start from**;
- **New project**: every starter under its category;
- **the Creator's flow picker**: every flow under its group;
- **Home with a mod**: every Make tile under its group, the look of its first flow (the tool-like tiles keep their icon).

Each card shows its title, its lead slot and colours (`bottle #78b8f0`; `example (...)` when the still is the example's own pictures, with the look it falls back to) and its id. A red bar under a still marks a card in a breach, and the breaches are listed at the foot of the sheet and printed:

- **P2**: two cards on a screen with the same lead and colours; two cards with the same lead within one row (any run of ten cards on Home, the Catalogue and Home with a mod, of four in New project's and the Creator's grids); byte-identical stills.
- **P3**: two stills that differ in under 25 % of their pixels (a pixel differs at an OKLab distance of 0.02) and by a mean OKLab difference under 0.08.
- **P5**: a look whose slot Blockloom does not draw (a placeholder).

The checks also take the pictures a card may show at run time: a gallery card shows its example's own pictures unless they are alike to a still already shown, and then its look (`card-picture.ts`), so every look is checked against every other card's pictures. **Open the Game and map Studio** has a look of its own (`gallery-model.ts`' `GAME_HUB_LEAD_LOOK`, B1055) and is checked like every other card.

The screens, the drawing and the checks live in `app/test/components/ui/card-pictures-model.ts`, which `card-pictures-unique.test.ts` uses too; this tool only draws the sheet. The tool never fails on a breach (the test does). It takes about 20 s.

Kept sheets: `docs/reference/ui-polish/card-pictures-before.png` (at B1053's base) and `card-pictures-after.png`. Re-run it when Blockloom's vendored core changes (ADR 0143 D8 P6).
