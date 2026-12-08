/**
 * A list tab of the Game and map Studio (B730): the mod's own things of the tab's kinds in
 * groups on the left, each group with **Make a new one** and an empty state in plain words, and
 * the chosen thing's Studio on the right (the app's own form, which picks it through the Studio
 * registry). A role or a place of the game opens the game's Studio at that field.
 *
 * B1056 (ADR 0143 D19, audit K4): the list and the Studio sit in one centred column, the list 280
 * to 360 pixels wide and the Studio at most 880, so a wide window leaves no half-empty pane.
 *
 * The thing a tab last showed is remembered in the hub's store and shown again when the tab is
 * opened. The list of things is one Tab stop with a roving focus (ADR 0143 D24): the arrow keys,
 * Home and End move between the things; the **Make a new one** buttons stay stops of their own.
 *
 * @packageDocumentation
 */

import { STORY_KIND_LISTED } from '@msm/plugin-games';
import { Plus } from 'lucide-react';
import { type KeyboardEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { buttonClass } from '../../../components/ui/Button';
import {
  type HubGroup,
  type HubItem,
  type HubListTabId,
  hubGroups,
  hubTab,
  itemShowing,
  itemsOf,
} from '../../hub-model';
import { useHubStore } from '../../hub-store';
import { useHub } from './hub-context';
import { TabIntro } from './TabIntro';

/** The words on the right before anything is chosen, per tab. */
const PICK_WORDS: Readonly<Record<HubListTabId, string>> = Object.freeze({
  teams: 'Pick a team, role or kit on the left to change it here.',
  timers: 'Pick a timer or score on the left to change it here.',
  areas: 'Pick an area or place on the left to change it here.',
  // B743: the Command blocks tab lists chains too.
  'command-blocks': 'Pick a command chain or a function on the left to change it here.',
  story: STORY_KIND_LISTED
    ? 'Pick a story, goal or dialog on the left to change it here.'
    : 'Pick a goal or dialog on the left to change it here.',
  // A list only once `msm:main_lobby` is listed (B881; B889).
  lobby: 'Pick a main lobby or a game’s lobby on the left to change it here.',
});

/** The item the tab shows: the remembered one while its thing is selected, else the closest. */
function shownItem(
  groups: readonly HubGroup[],
  chosenKey: string | undefined,
  selectedId: string | null,
  selectedPointer: string | null,
): HubItem | undefined {
  if (selectedId === null) return undefined;
  const remembered = itemsOf(groups).find((item) => item.key === chosenKey);
  if (remembered !== undefined && remembered.elementId === selectedId) {
    // The form clears the pointer once it has focused it: keep the remembered part.
    if (selectedPointer === null || selectedPointer === remembered.pointer) return remembered;
  }
  return itemShowing(groups, selectedId, selectedPointer);
}

/** A list tab; see the module comment. */
export function ThingsTab({
  tab,
  // --- B743: a tab's own part above the lists (the Command blocks tab's chains). ---
  extra,
}: {
  tab: HubListTabId;
  /** Shown between the tab's intro and its lists (B743). */
  extra?: ReactNode;
}) {
  const hub = useHub();
  const chosenKey = useHubStore((state) => state.chosen[tab]);
  const choose = useHubStore((state) => state.choose);
  // B889: the game's own parts are the chosen game's.
  const groups = useMemo(() => hubGroups(hub.project, tab, hub.game), [hub.project, tab, hub.game]);
  const shown = shownItem(groups, chosenKey, hub.selectedId, hub.selectedPointer);
  const listRef = useRef<HTMLElement>(null);
  const [focusKey, setFocusKey] = useState<string | undefined>(undefined);
  const allItems = itemsOf(groups);
  // The one thing of the list in the Tab order: the last focused, else the shown, else the first.
  const rovingKey =
    allItems.find((item) => item.key === focusKey)?.key ?? shown?.key ?? allItems[0]?.key;

  const open = (item: HubItem): void => {
    choose(tab, item.key);
    hub.onOpen(item.elementId, item.pointer);
  };

  // Opening the tab shows again the thing it last showed, if it is still there.
  useEffect(() => {
    const remembered = itemsOf(groups).find((item) => item.key === chosenKey);
    if (remembered !== undefined && remembered.elementId !== hub.selectedId) {
      hub.onOpen(remembered.elementId, remembered.pointer);
    }
  }, [tab]);

  const onListKey = (event: KeyboardEvent<HTMLElement>): void => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const buttons = [
      ...(listRef.current?.querySelectorAll<HTMLButtonElement>('[data-hub-item]') ?? []),
    ];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    event.preventDefault();
    const next =
      buttons[
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? buttons.length - 1
            : event.key === 'ArrowDown'
              ? at + 1
              : at - 1
      ];
    next?.focus();
  };

  return (
    <div
      className="mx-auto flex min-h-0 w-full max-w-[1256px] flex-1 flex-col gap-3"
      data-testid={`game-hub-tab-${tab}-view`}
    >
      <TabIntro tab={tab} />
      {extra /* B743 */}
      <div className="flex min-h-0 flex-1 flex-col gap-4 md:flex-row">
        <nav
          ref={listRef}
          aria-label={hubTab(tab).label}
          className="flex w-full shrink-0 flex-col gap-4 md:w-[clamp(280px,24%,360px)]"
          data-testid={`game-hub-list-${tab}`}
          onKeyDown={onListKey}
        >
          {groups.map((group) => (
            <GroupList
              key={group.id}
              group={group}
              shownKey={shown?.key}
              rovingKey={rovingKey}
              onItemFocus={setFocusKey}
              onOpen={open}
              onMake={() => {
                const make = group.make;
                if (make === null) return;
                if (make.type === 'kind') hub.onMakeNew(make.kind);
                else hub.onOpen(make.gameId, make.pointer);
              }}
            />
          ))}
        </nav>
        {/* At least as tall as its Studio (B749): the tab is held to the window's height, so a
            long Studio ran out past the frame's bottom edge (the story chart's notes). */}
        <div
          className="min-h-fit min-w-0 flex-1 rounded border border-border p-3 md:max-w-[880px]"
          data-testid="game-hub-studio"
        >
          {shown === undefined ? (
            // An empty state (ADR 0143 D22): one sentence, centred in a block at most 320 wide.
            <p
              className="mx-auto mt-10 max-w-[320px] text-center text-base text-muted"
              data-testid="game-hub-studio-empty"
            >
              {PICK_WORDS[tab]}
            </p>
          ) : (
            hub.studio
          )}
        </div>
      </div>
    </div>
  );
}

/** One group: its title, its things or its empty state, and **Make a new one**. */
function GroupList(props: {
  group: HubGroup;
  shownKey: string | undefined;
  rovingKey: string | undefined;
  onItemFocus(key: string): void;
  onOpen(item: HubItem): void;
  onMake(): void;
}) {
  const { group } = props;
  const titleId = `game-hub-group-${group.id}-title`;
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-1.5"
      data-testid={`game-hub-group-${group.id}`}
    >
      <h3 id={titleId} className="font-semibold text-sm">
        {group.title}
      </h3>
      {group.items.length === 0 ? (
        <p className="text-muted text-sm" data-testid={`game-hub-group-${group.id}-empty`}>
          {group.empty}
        </p>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {group.items.map((item) => {
            const current = item.key === props.shownKey;
            return (
              <li key={item.key}>
                <button
                  type="button"
                  data-hub-item=""
                  tabIndex={item.key === props.rovingKey ? 0 : -1}
                  onFocus={() => props.onItemFocus(item.key)}
                  aria-current={current ? 'true' : undefined}
                  className={`flex min-h-[28px] w-full cursor-pointer flex-col items-start rounded px-2 py-1 text-left text-sm ${
                    current ? 'bg-accent/15 text-text' : 'hover:bg-bg'
                  }`}
                  data-testid="game-hub-item"
                  data-key={item.key}
                  onClick={() => props.onOpen(item)}
                >
                  <span className="[overflow-wrap:anywhere]">{item.name}</span>
                  {item.detail !== undefined && (
                    <span className="text-muted text-xs">{item.detail}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {group.make !== null && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid={`game-hub-make-${group.id}`}
          onClick={props.onMake}
        >
          <Plus size={14} aria-hidden />
          {group.make.label}
        </button>
      )}
    </section>
  );
}
