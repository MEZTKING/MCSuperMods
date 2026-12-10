# ADR 0130: One mode, with More options in each section

## Context

MCSuperMods has three modes (`UiMode` `'very-easy' | 'easy' | 'advanced'`): Easy and Advanced since ADR 0047, Very easy since ADR 0083 (Home, Make something, My things, Things to fix in plain words, the name-only New mod dialog, no ids, the `forbiddenIn` sweep). On 2026-11-23 the user first said "easy and advanced is all we need", then, asked for an opinion, chose **one mode**: "keep just one mode that explain everything properly and easy, and for advanced users you can find extra settings if you look for it and need it", and asked to see examples first. Three ways of tucking the extras away were shown (https://claude.ai/artifact/3bDds9SbjYbYm5MNc5qMW1: per-section More options, one Show technical details switch, an Expert menu); the user chose **More options in each section**.

## Decision

**D1 One mode.** The mode switch, View > Mode, Settings' mode choice and the first-run mode question go away. `UiMode` is removed from the UI; stored values (`very-easy`, `easy`, `advanced`) are read once and dropped. Code that branches on the mode takes the one path described below.

**D2 Plain by default, explained.** Every screen uses Very easy's words: no id, path or namespace in text, labels, tooltips or placeholders by default (the `forbiddenIn` sweep runs over the default view of every Studio, dialog and panel). Each Studio section opens with a one-line "why" in the subject's terms ("A diamond sword does 7 damage") and its common settings, each with a short help line. A first-time **New here?** tip per Studio says what the thing needs and how to try it, and is dismissed once.

**D3 More options in each section.** At the bottom of every Studio section, a **More options** disclosure holds everything else of that section: the rarer settings, ids and model or file references, raw values (the section's own JSON shown as editable text), and the fields Advanced showed. It opens in place, remembers its state per section, and its contents may show ids. Nothing Advanced could do is removed; each advanced thing sits in the section it changes.

**D4 Where the rest lives.** The things that were whole Advanced surfaces get a place by the same rule, next to what they act on:
- A thing's whole raw JSON: **More options** at the bottom of its Studio ("Edit as raw text").
- Its id and rename: the Name section's More options.
- Lowered files and Used by: the Studio's last section, **Where it goes**, under its More options.
- The element list shows names and groups; a thing's id appears in its own Name section's More options, and search still finds ids (`@`, `#` and typed ids, ADR 0124).
- Function and script editors are the Studios of those kinds, unchanged.
- Java project export, More exports and Plugins stay in the File and Help menus and Settings, with plain names.
- Command palette (Ctrl+Shift+P) and search (Ctrl+K) stay; their commands name the More options they open.

**D5 Home and the rest.** Home is ADR 0129's gallery (layout A) for everyone; Make something, My things, Things to fix in plain words, Ask the helper, Draw it for me and the name-only New mod dialog are the one way. The AI helper, search wording and plain problems keep one set of words (the plainest of the old ones), with ids only where a More options panel or search shows them.

**D6 Docs and tests.** The guide's mode pages (`very-easy.md`, the modes parts of `getting-started.md`) become one page on finding More options; every guide page drops mode wording. The AI prompt topic files lose mode words (re-pin the hash, within budget). Tests that ran per mode run once; the per-mode e2e specs (`modes-path`, `very-easy-path`) become one spec. ADR 0047 and ADR 0083 are superseded in their mode switch; their Home, plain words and Things to fix live on.

## Consequences

- One way to use the app, explained in place; experts find each extra in the section it belongs to.
- A wide change: about 20 renderer files branch on the mode today, plus many tests and guide pages. It runs as its own brief after ADR 0129's Home work merges.
- Sections must be split into common and More options settings, Studio by Studio; a Studio not yet split shows all its fields in the main area (never hidden), and the audit lists it.
- Vetoable defaults: the New here? tip, More options remembered per section, the element list without ids, the Where it goes section.

## Status

Accepted (2026-11-23, the user's choice of one mode with More options in each section). Supersedes the mode switch of ADRs 0047 and 0083. **Accepted with findings at close B1205 (2026-12-10)**: the split was finished by [ADR 0148](0148-plain-everywhere.md) (Plain everywhere), and the plan that carried this ADR after 1.5.8 is folded in below and deleted. `docs/ONE-MODE-AUDIT.md` holds the audit's last state.

## From the plan (the fixes after 1.5.8)

The orchestrator's plan of 2026-11-23 (at `42012ec`, the 1.5.8 commit; briefs B700 to B716 with the live views briefs B641 to B645, five waves of at most five) carried this ADR after 1.5.8 and wrote [ADR 0131](0131-one-toolbar-row-and-settings-over-dialogs.md). It was folded in here and deleted at B1205.

**What it found at `42012ec`.** The toolbar was the expert one (about 24 controls, two rows at 1280 px, tips saying "project"); the element list put kind words before names (Tags, Worldgen, Models and animations) and its empty lines named buttons that had left the toolbar; the Studios and surfaces of the audit were unsplit, the schema form labelled fields with raw keys, and the status bar and the native menus were not in plain words; Settings replaced the one open dialog at seven call sites, so the painter and the Creator lost their work; idea cards were not the gallery's cards and vehicle stills were busy with skin sheets; three e2e flakes and a fourth (`creator-path`, a save's temporary file caught in a listing); search's four misses (guide entries had no depth); `app.asar` unmeasured since B656.

**Its decisions** (vetoable defaults) and where they went: D1 to D4 (one toolbar row with Save and More, Save accented while unsaved, Play's status only when it matters, Settings over the open dialog) are ADR 0131 D1 to D5; D5 the element list's words ("World generation", "Mobs", "Pictures and sounds", "More things (N)", kind words as sub-headings); D6 clips step their own pixel ratio down (2, 1.5, 1) while under 24 frames a second (amends ADR 0128 D3); D7 idea cards use the gallery's card; D8 guide entries carry heading depth (built by ADR 0148 D8 as a signal between guide entries only); D9 the schema form in words with keys in More options (ADR 0148 D2); D10 Script and Function stay editors with their frames swept (ADR 0148 D1).

**Its briefs, as they ended:**

| Brief | Outcome |
|---|---|
| B700 measure `app.asar` | No DEVLOG entry of its own; its method (`pnpm --filter @msm/app dist:dir`, then `node tools/check-size/index.ts`) became the one every later close uses |
| B701 one toolbar row (and the `launchers-path` flake) | Ran 2026-11-23 (ADR 0131 D1 to D4); the main session's wiring step I1 after it |
| B702 Settings over the open dialog | Ran 2026-11-23 (ADR 0131 D5) |
| B703 element list, asset list and status bar | Ran 2026-11-23; `plain-sweep.ts` (`expectPlain`) from it |
| B711 native menus and the guide | Ran 2026-11-23 |
| B713 Showcase and gallery polish | Ran 2026-11-23 (D6, D7, calm stills) |
| B714 the e2e and test flakes by root cause | Ran 2026-11-25 (CI's tests in bounded concurrency) |
| B705 the blocks and items Studios split | Ran 2026-11-25 |
| B716 the export, install and other dialogs | Ran 2026-11-25 ("Dialogs swept" in the audit) |
| B641, B712, B642, B643, B644, B645 | Live views 4, closed at B645 into [ADR 0122](0122-live-views-assembled-structures.md) |
| B704 search's four misses | Never ran; taken by ADR 0148's B1202 |
| B706 the worldgen Studios split | Never ran; B1193 |
| B707 Recipe, Tag, Names, Pack settings | Never ran; B1194 |
| B708 Rule book, Script and Function | Never ran; B1199 |
| B709 the schema form in words | Never ran; B1195 |
| B710 Add and Problems in plain words | Never ran; Problems by B1066 ([ADR 0143](0143-ui-polish.md)), Add by B1198 |
| B715 Structure and Template pool split | Never ran; B1197 |

**Its questions**, never answered: (1) mods save by themselves? Default: keep Save (ADR 0131 D2; asked again with ADR 0148's close); (2) a Make something button in the toolbar row? Default: no; (3) a release after waves 1 and 3: done on the user's standing word (1.5.9 to 1.5.11).

**Its notes worth keeping, with their outcome:** B641's processor view listed "No blockstate for minecraft:…" ids when the Minecraft folder was not set up (for the structures views' owner); engine follow-ups of B641 (default properties in block state tests, `isFullBlock` for air and the sea lantern; the `KNOWN` entries of `structures-parity.test.ts`); the land-still queue kept making clip areas after Home unmounted (named for B713, which left it as outside its files; it failed the 1.5.30 release's CI twice and was fixed by ADR 0148's map-rc, finding F3 there); Try it's first-run card and hold picker inside the picture at narrow widths (taken by the Try it follow-ups, ADR 0147); B702's leftovers (the texture picker's own Set up closing the picker, native menu commands replacing an open dialog, z-[70] dialogs above Settings; ADR 0131 D5 gains "a dialog that closes itself before asking for the set-up is not kept; Settings opens over what was under it"); CI timeouts by contention (fixed at the cause by B714's bounded concurrency); B711's leftovers (done by B716); B705's leftovers (the Vanilla block rules view by name and the `plain-no-ids` cases, done by B1203; `world-addition-map` in `section-why.ts` not added, the section passes its own why); B716's leftovers (messages by B1203, "Upgrade project target…" now "Move to another Minecraft version…"; the upgrade report's rows by id under More options remain, ADR 0148 F15).
