/**
 * A small copy of a project screen (ADR 0142 D2, D14; B1011, B1011b): the Screen Studio's own
 * drawing (`studios/screen/ScreenDrawing.tsx`, B1010), placed by `layoutScreen` as the runtime
 * places it and scaled down, with nothing to drag or choose. {@link ScreenCopy} draws any screen
 * from its data and a picture source (Try it's own-screen copy uses it, with the block's items);
 * {@link ScreenThumbnail} is the Inventory section's picker copy, reading pictures through the
 * blocks and items Studio host. Both follow the screen's edits by themselves.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import type { Target } from '@msm/plugin-api';
import { useMemo } from 'react';
import type { ItemPictureSource } from '../../liveviews/frame/item-picture';
import { useHostProjectReader } from '../../liveviews/looks/particle/host-reader';
import type { LookPictureSource } from '../../liveviews/looks/particle/look-pictures';
import { blockKey, menuSlotsOf, type Stack } from '../screen/run-it';
import { ScreenDrawing } from '../screen/ScreenDrawing';
import { layoutScreen, screenGeometry, screenSlotsOf } from '../screen/screen-layout';
import { useScreenPictures } from '../screen/screen-pictures';
import { asObject } from './blocks-items-model';
import { useBlocksItemsStudioHost } from './host';

/** An item in one of the block's slots (by the block's slot index). */
export interface ScreenCopyItem {
  readonly slot: number;
  readonly id: string;
  readonly count: number;
}

/** Props of {@link ScreenCopy}. */
export interface ScreenCopyProps {
  /** The screen's data (`msm:screen`). */
  data: Json | undefined;
  /** The project's target, for its screen facts and resource folders; the defaults without it. */
  target?: Pick<Target, 'client' | 'folders'> | undefined;
  /** Where the background and bar pictures come from. */
  source: LookPictureSource;
  /** The title's words: the block's name. */
  titleText: string;
  /** Items in the block's slots, drawn in place; none by default. */
  items?: readonly ScreenCopyItem[] | undefined;
  /** Drawn width in pixels; the height follows the screen's shape. */
  width: number;
  testId: string;
}

/** Does nothing: a copy's items do not move. */
const stayPut = (): void => undefined;

/** A screen drawn still and small; see the module comment. */
export function ScreenCopy(props: ScreenCopyProps) {
  const { data, target, source } = props;
  const geometry = useMemo(() => screenGeometry(target?.client?.screens), [target]);
  const folders = target?.folders?.resource ?? null;
  const pictures = useScreenPictures(data, source, folders?.textures ?? 'textures');
  const layout = useMemo(
    () =>
      layoutScreen(data, {
        geometry,
        barSize: (picture) => {
          const found = pictures?.get(picture);
          return found === undefined || found === null ? undefined : [found.width, found.height];
        },
      }),
    [data, geometry, pictures],
  );
  const run = useMemo(() => {
    const items = props.items ?? [];
    if (items.length === 0) return undefined;
    const menu = menuSlotsOf(data, geometry);
    const stacks: Record<string, Stack> = {};
    for (const item of items) {
      const key = blockKey(item.slot);
      if (item.count < 1 || !menu.some((slot) => slot.key === key)) continue;
      stacks[key] = { item: { id: item.id, works: true, burnTicks: 0 }, count: item.count };
    }
    return Object.keys(stacks).length === 0 ? undefined : { menu, stacks, onSlotClick: stayPut };
  }, [data, geometry, props.items]);
  const itemPictures: ItemPictureSource | undefined =
    folders === null
      ? undefined
      : {
          vanillaAssets: source.vanillaAssets,
          folders,
          ...(source.readProject === undefined ? {} : { readProject: source.readProject }),
        };
  const background = asObject(data).background;
  return (
    <div style={{ width: props.width, maxWidth: '100%' }} data-testid={`${props.testId}-frame`}>
      <ScreenDrawing
        layout={layout}
        background={typeof background === 'string' ? background : ''}
        pictures={pictures}
        titleText={props.titleText}
        frames
        {...(run === undefined ? {} : { run })}
        {...(itemPictures === undefined ? {} : { itemPictures })}
        testId={props.testId}
      />
    </div>
  );
}

/** Props of {@link ScreenThumbnail}. */
export interface ScreenThumbnailProps {
  /** The screen's id, for the caption. */
  id: string;
  data: Json | undefined;
  /** The project's target, for its screen facts and resource folders. */
  target?: Pick<Target, 'client' | 'folders'> | undefined;
  /** The title's words: the block's name. */
  titleText?: string;
  /** Drawn width in pixels; the height follows the screen's shape. */
  width?: number;
  testId?: string;
}

/** The Inventory section's copy of a screen; see the module comment. */
export function ScreenThumbnail(props: ScreenThumbnailProps) {
  const host = useBlocksItemsStudioHost();
  const readProject = useHostProjectReader(host);
  const vanillaAssets = host?.modelPreview?.vanilla ?? null;
  const source = useMemo(
    () => ({ vanillaAssets, ...(readProject === undefined ? {} : { readProject }) }),
    [vanillaAssets, readProject],
  );
  const testId = props.testId ?? 'screen-thumbnail';
  const slots = screenSlotsOf(props.data);
  const roles = [...new Set(slots.map((slot) => slot.role))].filter((role) => role !== 'storage');
  return (
    <figure className="flex flex-col gap-1" data-testid={testId}>
      <ScreenCopy
        data={props.data}
        target={props.target}
        source={source}
        titleText={props.titleText ?? 'The block’s name'}
        width={props.width ?? 176}
        testId={`${testId}-drawing`}
      />
      <figcaption className="text-muted text-xs">
        {props.id}: {slots.length} slot{slots.length === 1 ? '' : 's'}
        {roles.length > 0
          ? ` (${[...new Set(slots.map((slot) => slot.role))].sort().join(', ')})`
          : ''}
        .
      </figcaption>
    </figure>
  );
}

export default ScreenThumbnail;
