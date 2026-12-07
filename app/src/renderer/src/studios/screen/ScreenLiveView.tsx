/**
 * The preview panel's `screen` view (ADR 0142 D14): a block's screen drawn as the game draws it at
 * GUI scale 2, with its picture, slots, bars, words and the player's inventory, following edits by
 * itself. The same drawing as the Screen Studio's (`ScreenDrawing.tsx`), without dragging. A view
 * reads only its props (no session store).
 *
 * @packageDocumentation
 */

import { defaultTargetId, targetById } from '@msm/targets';
import { useMemo } from 'react';
import { resourceFoldersOf } from '../../liveviews/frame/item-picture';
import { LiveViewFrame } from '../../liveviews/frame/LiveViewFrame';
import { STAND_IN_WORDS } from '../../liveviews/looks/particle/look-pictures';
import type { LiveViewProps } from '../../liveviews/registry';
import { ScreenDrawing } from './ScreenDrawing';
import { layoutScreen, screenGeometry } from './screen-layout';
import { screenUsers } from './screen-model';
import { useScreenPictures } from './screen-pictures';

/** The screen view. */
export default function ScreenLiveView(props: LiveViewProps) {
  const { project, element, vanillaAssets, readProject } = props;
  const target = targetById(project.targets[0] ?? defaultTargetId)?.target;
  const geometry = useMemo(() => screenGeometry(target?.client?.screens), [target]);
  const folders = resourceFoldersOf(project);
  const source = useMemo(
    () => ({ vanillaAssets, ...(readProject === undefined ? {} : { readProject }) }),
    [vanillaAssets, readProject],
  );
  const pictures = useScreenPictures(element.data, source, folders?.textures ?? 'textures');
  const users = useMemo(() => screenUsers(project, element.id), [project, element.id]);
  const layout = useMemo(
    () =>
      layoutScreen(element.data, {
        geometry,
        barSize: (picture) => {
          const found = pictures?.get(picture);
          return found === undefined || found === null ? undefined : [found.width, found.height];
        },
      }),
    [element.data, geometry, pictures],
  );
  const data = element.data;
  const background =
    typeof data === 'object' &&
    data !== null &&
    !Array.isArray(data) &&
    typeof data.background === 'string'
      ? data.background
      : '';
  const notes = [
    'Drawn at GUI scale 2 in a 1920 by 1080 window. The words are drawn in a plain font, not Minecraft’s.',
    ...(vanillaAssets === null && background.startsWith('minecraft:') ? [STAND_IN_WORDS] : []),
    ...(users.length === 0 ? ['No block opens this screen yet.'] : []),
  ];
  return (
    <LiveViewFrame title="Screen" fidelity="about_right" notes={notes}>
      <ScreenDrawing
        layout={layout}
        background={background}
        pictures={pictures}
        titleText={users[0]?.name ?? 'The block’s name'}
        frames
        {...(folders === null ? {} : { itemPictures: { ...source, folders } })}
        testId="screen-view"
      />
    </LiveViewFrame>
  );
}
