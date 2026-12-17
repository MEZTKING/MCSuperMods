/**
 * The Add dialog's **My templates** group (ADR 0161 D4; B1460), at the top of the templates with
 * their pictures: this computer's templates main keeps, a version the catalogue recalled left
 * out. A lazy chunk; with no templates it shows nothing, so the dialog is as it was. Choosing one
 * makes the dialog's **Create** add it under the name typed (`templates/use/add-mine.ts`).
 *
 * @packageDocumentation
 */

import { useEffect, useState } from 'react';
import type {
  TemplateListItem,
  TemplateRef,
  TemplatesPlatform,
} from '../../../../shared/templates';
import { USE_WORDS } from '../../templates/use/words';
import { pictureAddress } from './picture';

/**
 * The dialog's **Create** on one of My templates (`templates/use/add-mine.ts`, loaded from here
 * so the dialog in the first paint names one chunk only).
 */
export async function addChosen(
  chosen: TemplateRef,
  name: string,
  namespace: string,
  namespaces: readonly string[],
): Promise<void> {
  const { addFromDialog } = await import('../../templates/use/add-mine');
  await addFromDialog({
    ref: { id: chosen.id, version: chosen.version },
    name,
    // The namespace chosen under More options when the mod has it, else the mod's own first.
    ...(namespaces.includes(namespace) && namespace !== 'minecraft' ? { namespace } : {}),
  });
}

/** The texts the dialog's filter reads of a template. */
const textsOf = (item: TemplateListItem): string[] => [
  item.manifest.title,
  item.manifest.description,
  item.manifest.category,
  item.manifest.author,
];

/**
 * Whether a template matches the dialog's filter: every word in its texts, or `fuzzy` (the
 * dialog's own search matching, passed in so this chunk shares no first-paint module).
 */
export function myTemplateMatches(
  item: TemplateListItem,
  filter: string,
  fuzzy: (filter: string, texts: readonly string[]) => boolean = () => false,
): boolean {
  const words = filter
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== '');
  if (words.length === 0) return true;
  const haystack = textsOf(item).join(' ').toLowerCase();
  return words.every((word) => haystack.includes(word)) || fuzzy(filter, textsOf(item));
}

/** One template's picture, read from main when its row is drawn. */
function Picture(props: { platform: Pick<TemplatesPlatform, 'picture'>; item: TemplateListItem }) {
  const [picture, setPicture] = useState<string | null>(null);
  const { platform, item } = props;
  useEffect(() => {
    let live = true;
    if (item.hasPicture) {
      void platform.picture({ id: item.id, version: item.version }).then(
        (base64) => {
          if (live) setPicture(base64);
        },
        () => undefined,
      );
    }
    return () => {
      live = false;
    };
  }, [platform, item]);
  return picture === null ? (
    <span className="size-8 shrink-0 rounded-control border border-border bg-bg" aria-hidden />
  ) : (
    <img
      src={pictureAddress(picture)}
      alt=""
      width={32}
      height={32}
      className="size-8 shrink-0 rounded-control [image-rendering:pixelated]"
    />
  );
}

/** The group. */
export default function MyTemplatesGroup(props: {
  /** Main's templates (default the window's); without them the group shows nothing. */
  platform?: Pick<TemplatesPlatform, 'list' | 'picture'> | undefined;
  filter: string;
  /** The dialog's search matching (`matchesLocally`). */
  fuzzy?(filter: string, texts: readonly string[]): boolean;
  /** The dialog's row and cover-input classes (`wizard/choice.ts`), passed in for the same reason. */
  rowClass: string;
  inputClass: string;
  /** The chosen one, or `null`. */
  chosen: TemplateRef | null;
  onChoose(item: TemplateListItem): void;
}) {
  const platform =
    props.platform ?? (globalThis as { msm?: { templates?: TemplatesPlatform } }).msm?.templates;
  const [list, setList] = useState<readonly TemplateListItem[]>([]);
  useEffect(() => {
    let live = true;
    void platform?.list().then(
      (all) => {
        if (live) setList(all.filter((item) => item.recall === null));
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [platform]);
  const shown = list.filter((item) => myTemplateMatches(item, props.filter, props.fuzzy));
  if (platform === undefined || shown.length === 0) return null;
  const { chosen } = props;
  return (
    <fieldset
      data-testid="template-group-my-templates"
      className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0"
    >
      <legend className="mb-1 p-0 font-semibold text-base">{USE_WORDS.myTemplates}</legend>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-2">
        {shown.map((item) => {
          const key = `${item.id}@${item.version}`;
          return (
            <label key={key} className={props.rowClass}>
              <input
                type="radio"
                name="template"
                value={`my:${key}`}
                className={props.inputClass}
                data-testid={`my-template-${item.id}`}
                checked={chosen?.id === item.id && chosen.version === item.version}
                onChange={() => props.onChoose(item)}
              />
              <Picture platform={platform} item={item} />
              <span className="flex min-w-0 flex-col">
                <span className="font-medium [overflow-wrap:anywhere]">{item.manifest.title}</span>
                <span className="text-muted text-sm [overflow-wrap:anywhere]">
                  {item.manifest.description}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
