/**
 * Home (ADR 0083 D2): Very easy mode's editor area when no thing is open. With a project it
 * shows "Make something" (big tiles opening Creator flows, the Rule book, the painter or the AI
 * helper) and "My things" (one card per set or thing); without one it offers a new mod (a name
 * only, ADR 0083 D6), opening one, "Surprise me" (ADR 0086) and the recent mods. Presentational: the host does the work.
 *
 * The showcase **See what you can make** (ADR 0118 D1; B569), built by the host, sits under
 * the buttons without a mod, and between the Make tiles and My things with one: open while the
 * mod has no things, folded to a **Show what you can make** link after that (the fold is the
 * host's preference). Test ids: `home-showcase`, `home-showcase-show`, `home-showcase-hide`.
 *
 * The search's large bar (ADR 0124 D10; B667), built by the host, heads Home with and without a
 * mod (`home-search`).
 *
 * Without a mod (ADR 0128 D5, ADR 0129 D5, the user's layout A): the hero (ADR 0143 D6, B1059:
 * the product name, the headline at Display size, the sentence and the three start actions as
 * large buttons on the left, the stage with a Featured clip on the right half), **Your mods** as cards when there are any
 * (`YourMods.tsx`), **Your modpacks** under it (`YourModpacks.tsx`, B750), the gallery of everything that can be made in the showcase's place
 * (`gallery/HomeGallery.tsx`, built by the host, Featured first and **More ideas** as its last
 * row, layout A). Test ids add `home-hero`, `home-hero-picture`.
 *
 * The row **Learn** (B911, ADR 0132 D13; `gallery/LearnRow.tsx`): the Redstone showroom's card,
 * then **Your first mod**; without a mod under Your modpacks, with one under My things.
 *
 * The page column (ADR 0143 D1, B1055): with and without a mod, Home's content is one centred
 * column as wide as a whole number of cards (`PageColumn`), every row aligned to its edges; 24
 * pixels between rows and sections, 40 above the first row (D10).
 *
 * The plugins' rows (ADR 0137 D2 `homeRows`, B849) come last, with and without a mod: one row a
 * plugin, read from `plugin-rows-store.ts` and drawn by the lazy `PluginRows.tsx`
 * (`home-plugin-rows`).
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import type { TargetFacts } from '@msm/plugin-api';
import { Dices, FilePlus, FolderOpen } from 'lucide-react';
import { lazy, type ReactNode, Suspense } from 'react';
import type {
  ModpackListEntry,
  RecentProjectSummary,
  RecentProjectView,
} from '../../../../shared/platform';
import type { ThingPictures } from '../thing-picker/ThingPicker';
import { largeButtonClass } from '../ui/Button';
import { PageColumn } from '../ui/PageColumn';
import { type LearnPictures, LearnRow } from './gallery/LearnRow';
import { MakeTiles, type TileStill } from './MakeTiles';
import { MyThings, type ThingPluginItem } from './MyThings';
import { type PluginHomeCard, usePluginHomeRows } from './plugin-rows-store';
import type { ThingCard } from './things';
import type { ShownTile } from './tiles';
import { YourModpacks } from './YourModpacks';
import { YourMods } from './YourMods';

/** Props of {@link Home}. */
export interface HomeProps {
  project: Project | null;
  tiles: readonly ShownTile[];
  onTile(tile: ShownTile): void;
  cards: readonly ThingCard[];
  /** The target's texture folder, for the cards' pictures. */
  texturesFolder: string;
  pictures?: ThingPictures | null;
  onOpenThing(card: ThingCard): void;
  onEditInCreator?(card: ThingCard): void;
  onRenameThing(card: ThingCard): void;
  onDuplicateThing(card: ThingCard): void;
  onDeleteThing(card: ThingCard): void;
  /** The plugins' commands in a thing's menu (B846). */
  thingPluginItems?(card: ThingCard): readonly ThingPluginItem[];
  /** Starts a new mod (asks only for a name). */
  onNewProject(): void;
  /** "Surprise me": a random mod (ADR 0086); without a mod open it starts a new one. */
  onSurprise?(): void;
  onOpenProject(): void;
  recentProjects?: readonly RecentProjectView[];
  onOpenRecent?(root: string): void;
  /** Your mods' **Remove from this list** (ADR 0128 D4). */
  onRemoveRecent?(root: string): void;
  /** Your mods' **Show in folder**. */
  onShowRecentInFolder?(root: string): void;
  /** **Export for Bedrock…** in a recent mod's card menu (ADR 0155 D15); hidden without it. */
  onExportRecentForBedrock?: ((root: string) => void) | undefined;
  /** Reads a recent mod's picture and thing count for its card. */
  recentSummary?(root: string): Promise<RecentProjectSummary>;
  /** The remembered modpacks for **Your modpacks** (B750); absent shows no such row. */
  modpacks?: readonly ModpackListEntry[];
  /** Opens the Modpack Studio, on the modpack in `root` when given (B750). */
  onOpenModpack?(root: string | null): void;
  /** Every built-in target, for the cards' "Made for Minecraft X" (ADR 0136 D5). */
  targets?: readonly TargetFacts[];
  /** **Tell me about test versions of Minecraft**, for the cards' "can move to Y". */
  testVersions?: boolean;
  /** The showcase gallery (**See what you can make**); absent shows none. */
  showcase?: ReactNode;
  /** Whether the showcase stays open for a mod that has things (default folded). */
  showcaseOpen?: boolean;
  /** Opens or folds the showcase of a mod that has things. */
  onShowcaseOpenChange?(open: boolean): void;
  /** The search's large bar ("What do you want to make?"); absent shows none. */
  search?: ReactNode;
  /**
   * The hero's stage at its right without a mod (ADR 0143 D6: `gallery/HeroStage.tsx`, lazy,
   * built by the host); under the words below 1,000 pixels; absent shows none.
   */
  heroPicture?: ReactNode;
  /** Opens a card of a plugin's row (B849); absent: the plugins' cards cannot be used. */
  onPluginCard?(card: PluginHomeCard): void;
  /** The row **Learn**'s Redstone showroom (B911); absent shows no Learn row. */
  onOpenShowroom?(): void;
  /** The row **Learn**'s **Your first mod** (the Welcome dialog). */
  onFirstMod?(): void;
  /** The row **Learn**'s pictures (`gallery/LearnPicture.tsx`, built by the host). */
  learnPictures?: LearnPictures;
  /** Test hook: how a Make tile's picture is drawn. */
  tileStill?: TileStill;
}

/** The row **Learn**, when the host offers the showroom. */
function Learn(props: HomeProps) {
  if (props.onOpenShowroom === undefined) return null;
  return (
    <LearnRow
      onOpenShowroom={props.onOpenShowroom}
      {...(props.onFirstMod === undefined ? {} : { onFirstMod: props.onFirstMod })}
      {...(props.learnPictures === undefined ? {} : { pictures: props.learnPictures })}
    />
  );
}

/** The plugins' rows (ADR 0137 D2 `homeRows`, B849), a chunk of their own. */
const PluginRows = lazy(() => import('./PluginRows'));

/** The one slot of the plugins' rows, after the app's own rows; nothing without plugins. */
function PluginRowsSlot(props: { onOpen: ((card: PluginHomeCard) => void) | undefined }) {
  const rows = usePluginHomeRows();
  if (rows.length === 0) return null;
  return (
    <Suspense fallback={null}>
      <PluginRows rows={rows} onOpen={props.onOpen} />
    </Suspense>
  );
}

/** The product name in the hero's tag. */
export const PRODUCT_NAME = 'MCSuperMods';
/** The hero's headline (the user's layout A). */
export const HERO_HEADLINE = 'Make anything Minecraft can do, without code.';
/** The hero's sentence. */
export const HERO_SENTENCE =
  'A mod is a set of new things for Minecraft: blocks, items, mobs and what they do. Start a new one, or pick something below and press Make this. Everything here is a real example you can open and change.';

/** The hero's main action: a large primary (ADR 0143 D7, 40 pixels, `text-base`). */
const heroPrimaryClass =
  'inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-control border border-accent ' +
  'bg-accent px-4 font-semibold text-base text-on-accent hover:border-text';

/** The link that opens the folded showcase (ADR 0118 D1). */
export const SHOW_SHOWCASE = 'Show what you can make';
/** The link that folds it again. */
export const HIDE_SHOWCASE = 'Hide what you can make';

const linkClass =
  'inline-flex min-h-[24px] items-center self-start cursor-pointer text-accent text-sm underline-offset-2 hover:underline';

/** The showcase of a Home with a mod: open while it has no things, else folded (ADR 0118 D1). */
function ModShowcase(props: HomeProps) {
  if (props.showcase === undefined || props.showcase === null) return null;
  if (props.cards.length === 0) {
    return <div data-testid="home-showcase">{props.showcase}</div>;
  }
  if (props.showcaseOpen !== true) {
    return (
      <button
        type="button"
        data-testid="home-showcase-show"
        className={linkClass}
        onClick={() => props.onShowcaseOpenChange?.(true)}
      >
        {SHOW_SHOWCASE}
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-1" data-testid="home-showcase">
      {props.showcase}
      <button
        type="button"
        data-testid="home-showcase-hide"
        className={linkClass}
        onClick={() => props.onShowcaseOpenChange?.(false)}
      >
        {HIDE_SHOWCASE}
      </button>
    </div>
  );
}

/** Home. */
export function Home(props: HomeProps) {
  if (props.project === null) {
    const recent = props.recentProjects ?? [];
    return (
      <section
        aria-label="Home"
        data-testid="home"
        className="relative flex min-h-0 flex-col overflow-auto pb-10"
      >
        <PageColumn className="flex min-w-0 flex-col gap-6 pt-4">
          {props.search !== undefined && props.search !== null && (
            <div className="flex w-full justify-center" data-testid="home-search">
              {props.search}
            </div>
          )}
          <header
            className="mb-4 grid items-center gap-6 rounded-hero border border-border bg-panel p-6 [grid-template-columns:minmax(0,1fr)_minmax(0,1fr)] max-[1000px]:[grid-template-columns:minmax(0,1fr)]"
            data-testid="home-hero"
          >
            <div className="flex min-w-0 flex-col gap-3">
              <span className="text-muted text-xs">{PRODUCT_NAME}</span>
              <h1 className="font-semibold text-3xl">{HERO_HEADLINE}</h1>
              <p className="max-w-[72ch] text-base text-muted">{HERO_SENTENCE}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  className={heroPrimaryClass}
                  data-testid="home-new"
                  onClick={props.onNewProject}
                >
                  <FilePlus size={18} aria-hidden />
                  Start a new mod
                </button>
                <button
                  type="button"
                  className={largeButtonClass}
                  data-testid="home-open"
                  onClick={props.onOpenProject}
                >
                  <FolderOpen size={18} aria-hidden />
                  Open a mod
                </button>
                {props.onSurprise !== undefined && (
                  <button
                    type="button"
                    className={largeButtonClass}
                    data-testid="home-surprise"
                    title="Makes a random mod to start from"
                    onClick={props.onSurprise}
                  >
                    <Dices size={18} aria-hidden />
                    Surprise me
                  </button>
                )}
              </div>
            </div>
            {props.heroPicture !== undefined && props.heroPicture !== null && (
              <div className="min-w-0" data-testid="home-hero-picture">
                {props.heroPicture}
              </div>
            )}
          </header>
          {props.onOpenRecent !== undefined && (
            <YourMods
              recent={recent}
              onOpen={props.onOpenRecent}
              {...(props.onRemoveRecent === undefined ? {} : { onRemove: props.onRemoveRecent })}
              {...(props.onShowRecentInFolder === undefined
                ? {}
                : { onShowInFolder: props.onShowRecentInFolder })}
              onExportForBedrock={props.onExportRecentForBedrock}
              {...(props.recentSummary === undefined ? {} : { summary: props.recentSummary })}
              {...(props.targets === undefined ? {} : { targets: props.targets })}
              testVersions={props.testVersions === true}
            />
          )}
          {props.onOpenModpack !== undefined && props.modpacks !== undefined && (
            <YourModpacks
              modpacks={props.modpacks}
              offerNew={recent.length > 0}
              onOpen={props.onOpenModpack}
            />
          )}
          <Learn {...props} />
          {props.showcase !== undefined && props.showcase !== null && (
            <div className="w-full min-w-0" data-testid="home-showcase">
              {props.showcase}
            </div>
          )}
          <PluginRowsSlot onOpen={props.onPluginCard} />
        </PageColumn>
      </section>
    );
  }
  return (
    <section
      aria-label="Home"
      data-testid="home"
      className="relative flex min-h-0 flex-col overflow-auto pb-10"
    >
      <PageColumn className="flex min-w-0 flex-col gap-6 pt-4">
        {props.search !== undefined && props.search !== null && (
          <div className="flex w-full justify-center" data-testid="home-search">
            {props.search}
          </div>
        )}
        <MakeTiles
          tiles={props.tiles}
          onTile={props.onTile}
          {...(props.tileStill === undefined ? {} : { tileStill: props.tileStill })}
        />
        <ModShowcase {...props} />
        <MyThings
          project={props.project}
          cards={props.cards}
          texturesFolder={props.texturesFolder}
          pictures={props.pictures ?? null}
          onOpen={props.onOpenThing}
          {...(props.onEditInCreator === undefined
            ? {}
            : { onEditInCreator: props.onEditInCreator })}
          onRename={props.onRenameThing}
          onDuplicate={props.onDuplicateThing}
          onDelete={props.onDeleteThing}
          {...(props.thingPluginItems === undefined ? {} : { pluginItems: props.thingPluginItems })}
        />
        <Learn {...props} />
        <PluginRowsSlot onOpen={props.onPluginCard} />
      </PageColumn>
    </section>
  );
}
