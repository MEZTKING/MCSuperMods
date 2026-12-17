# B1501: long Tab walks (ADR 0143 F6, ADR 0163 D11)

The focus walk of `app/e2e/ui-shots.spec.ts` on the two screens of ADR 0143 F6, at 1,920 by 1,080 in the dark look, before and after `RovingList` (`app/src/renderer/src/components/ui/RovingList.tsx`, its keys in `roving-keys.ts`). The walk normally stops at 150 Tab presses; for these counts it ran with up to 600, so the "before" numbers are the whole walks, not the cut ones of ADR 0143's close.

| Screen | Before | After |
|---|---|---|
| `game-game` (Bed Wars' Game tab) | 309 stops | 90 stops |
| `studio-mob` (`msm_examples:wanderer`) | 120 stops | 94 stops |

No stop without a visible focus, before or after. `focus-walks.json` holds the walk's results; the `*-walk-*.txt` files list every stop (the nearest section's test id, the element's test id or tag, its name).

What became one Tab stop each:

- **Game Studio:** the shops (each shop's offers a list of their own inside an open shop), the generators and the team bases.
- **Mob Studio:** the seven animation pickers, and the sixteen sections from **Sounds** to **Boss bar** (each row named by its section).

How it was measured (from `app/`, after `pnpm --filter @msm/app build`):

```sh
UI_SHOTS=<folder> UI_SHOTS_SIZES=1920x1080 UI_SHOTS_LOOKS=dark \
  xvfb-run -a -s "-screen 0 2600x1500x24" \
  pnpm exec playwright test -c e2e/playwright.config.ts ui-shots -g "game-game|studio-mob"
```

with `runFocusChecks(window, 600)` in place of the default 150 for the run (not committed).
