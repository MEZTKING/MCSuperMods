/**
 * The banner of a change to Minecraft (ADR 0150 D8, B1225): **This changes Minecraft itself** (or
 * **This adds to Minecraft's list** for a tag that only adds) above the Studio, or under a changed
 * picture in the asset list, with **Compare with Minecraft's** and **Put Minecraft's back** (one
 * undo step). A lazy chunk: `EditorArea` and `AssetList` mount it only for a change.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import { lazy, Suspense, useState } from 'react';
import type {
  MinecraftChangeRecord,
  MinecraftChangesView,
  PutBackTarget,
} from '../../../session/minecraft-changes';
import { Button } from '../../ui/Button';

/** Compare, read when asked: a chunk of its own, so the banner stays small. */
const CompareView = lazy(() => import('./CompareView'));

/**
 * The kinds the game lets a data pack take out (`take-out.ts`'s `TAKE_OUT_KINDS`, kept here as a
 * list so the banner's chunk stays small; a test holds the two equal).
 */
export const BANNER_TAKE_OUT_KINDS: readonly string[] = [
  'minecraft:recipe',
  'minecraft:advancement',
  'minecraft:loot_table',
];

/** The kind of the element holding `record`'s change (by its kind too when the record names one). */
function kindOf(project: Project, record: MinecraftChangeRecord): string | undefined {
  const kind = (record as { readonly kind?: string }).kind;
  if (kind !== undefined) return kind;
  for (const namespace of project.namespaces) {
    const found = namespace.elements.find((entry) => entry.id === record.element);
    if (found !== undefined) return found.kind;
  }
  return undefined;
}

/**
 * What **Put Minecraft's back** puts back: an element with its kind when the record names one
 * (ADR 0156 D7, ADR 0150 plan section 7: a shared name puts nothing back without it), else the
 * asset.
 */
export function putBackTargetOf(record: MinecraftChangeRecord): PutBackTarget {
  if (record.element === undefined) {
    const namespace = (record as { readonly namespace?: string }).namespace;
    return namespace === undefined
      ? { asset: record.asset ?? '' }
      : { asset: record.asset ?? '', namespace };
  }
  const kind = (record as { readonly kind?: string }).kind;
  return (
    kind === undefined ? { element: record.element } : { element: record.element, kind }
  ) as PutBackTarget;
}

/** Props of {@link ChangeBanner}. */
export interface ChangeBannerProps {
  readonly view: MinecraftChangesView;
  readonly record: MinecraftChangeRecord;
  /** The thing's name in words, for the undo label. */
  readonly name: string;
  readonly project: Project;
  /**
   * What the change changes, in words (ADR 0151 D11, B1252: the mod an add-on changes, "This
   * changes Lumen itself"); Minecraft when absent. Take it out stays Minecraft's only.
   */
  readonly base?: string;
}

/** The banner's heading for a change, of Minecraft's file or (with `base`) a mod's. */
export function bannerWords(
  record: Pick<MinecraftChangeRecord, 'how'>,
  base?: string,
): {
  title: string;
  line: string;
} {
  if (base !== undefined) {
    return record.how === 'adds-to'
      ? {
          title: `This adds to ${base}'s list`,
          line: `${base}'s own entries stay, and yours are added to them.`,
        }
      : {
          title: `This changes ${base} itself`,
          line: `Every world that uses your add-on gets yours in place of ${base}’s.`,
        };
  }
  return record.how === 'adds-to'
    ? {
        title: "This adds to Minecraft's list",
        line: "Minecraft's own entries stay, and yours are added to them.",
      }
    : {
        title: 'This changes Minecraft itself',
        line: 'Every world that uses your pack or mod gets yours in place of Minecraft’s.',
      };
}

/** The banner, with Compare and Put back. */
export default function ChangeBanner({ view, record, name, project, base }: ChangeBannerProps) {
  const [comparing, setComparing] = useState(false);
  const [busy, setBusy] = useState(false);
  const words = bannerWords(record, base);
  const owner = base ?? 'Minecraft';
  const target = putBackTargetOf(record);
  const takesOut =
    base === undefined &&
    record.element !== undefined &&
    BANNER_TAKE_OUT_KINDS.includes(kindOf(project, record) ?? '');
  return (
    <aside
      aria-label={words.title}
      data-testid="minecraft-change-banner"
      data-how={record.how}
      className="flex flex-col gap-2 rounded border border-accent/40 bg-note px-2 py-1.5 text-sm"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex min-w-0 flex-1 flex-col">
          <b data-testid="minecraft-change-title">{words.title}</b>
          <span className="text-muted text-xs">{words.line}</span>
        </span>
        <Button
          data-testid="minecraft-change-compare"
          aria-expanded={comparing}
          onClick={() => setComparing((open) => !open)}
        >
          Compare with {owner}&apos;s
        </Button>
        <Button
          data-testid="minecraft-change-put-back"
          disabled={busy}
          title={`Take your change out, so ${owner} uses its own again. Undo brings it back.`}
          onClick={() => {
            setBusy(true);
            void view.putBack(target, name).finally(() => setBusy(false));
          }}
        >
          Put {owner}&apos;s back
        </Button>
        {takesOut && (
          <Button
            data-testid="minecraft-change-take-out"
            title="Take it out of the game altogether, in the picker of Minecraft's files."
            onClick={() => {
              // Loaded when asked: a static import of the window's opener put the window's whole
              // chunk list beside the asset list's mark, in the first paint (B1227's finding).
              void import('../open').then((open) =>
                open.openMinecraftFiles({ select: record.packPath }),
              );
            }}
          >
            Take it out of the game…
          </Button>
        )}
      </div>
      {comparing && (
        <Suspense fallback={null}>
          <CompareView
            view={view}
            record={record}
            project={project}
            {...(base === undefined ? {} : { base })}
          />
        </Suspense>
      )}
    </aside>
  );
}
