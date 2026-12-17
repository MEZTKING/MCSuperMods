/**
 * Test in Bedrock's words and the door's choice (ADR 0160 D5 and its amendment; B1434). Pure:
 * `TestInBedrock.tsx` and `BedrockSettingsSection.tsx` say these, and the tests read them.
 *
 * @packageDocumentation
 */

import { BEDROCK_RELOAD_WORDS, type BedrockDevStatus } from '../../../../shared/bedrock-dev';

/** Every sentence and label the door, its dialogs and Settings > **Bedrock** say. */
export const TEST_IN_BEDROCK_WORDS = {
  test: 'Test in Bedrock',
  testTip:
    'Put your mod’s packs into Bedrock’s development folders and open Minecraft Bedrock. Bedrock reads them each time a world is opened.',
  menu: 'More ways to test in Bedrock',
  reload: 'Reload',
  reloadTip: 'Write your mod’s packs again, then open the world again in Bedrock.',
  putInWorld: 'Put it in a Bedrock world…',
  export: 'Export for Bedrock…',
  exportTip: 'The add-on opens on any device where Bedrock can import it.',
  exportTipWindows:
    'Make an add-on of your mod to give to others. The add-on opens on any device where Bedrock can import it.',
  working: 'Writing your mod’s packs for Bedrock…',
  opened:
    'Your mod’s packs are in Bedrock’s development folders, and Minecraft Bedrock is opening.',
  notOpened:
    'Your mod’s packs are in Bedrock’s development folders. Open Minecraft Bedrock to play them.',
  written: 'Your mod’s packs are written again.',
  behaviour: 'Behaviour pack',
  resources: 'Resource pack',
  firstTimeHeading: 'Switch the packs on in a world',
  firstTime: [
    'Bedrock does not switch new packs on by itself. In Bedrock, open a world’s settings, then Behaviour packs and Resource packs, and activate your mod’s two packs there.',
    'Or close Bedrock and use Put it in a Bedrock world…: MCSuperMods switches them on in that world for you.',
    'From then on that world always has your mod’s newest packs.',
  ],
  reloadWords: BEDROCK_RELOAD_WORDS,
  problems: (count: number): string =>
    count === 1
      ? 'One thing is left out or changed for Bedrock: see Export for Bedrock… for what and why.'
      : `${count} things are left out or changed for Bedrock: see Export for Bedrock… for what and why.`,
  close: 'Close',
  worldTitle: 'Put it in a Bedrock world',
  worldIntro:
    'Choose a world: MCSuperMods writes your mod’s packs and switches them on in it. A copy of the world’s pack lists is kept first. Close the world in Bedrock before you start.',
  worldsLoading: 'Looking for your Bedrock worlds…',
  noWorlds: 'No Bedrock worlds were found on this computer. Make one in Bedrock first.',
  preview: '(Preview)',
  putIn: 'Put it in this world',
  putDone: (world: string): string =>
    `Your mod’s packs are switched on in “${world}”. A copy of its pack lists was kept first.`,
  alreadyOn: (world: string): string =>
    `“${world}” already has your mod’s packs switched on; they are written again.`,
  settingsHeading: 'Bedrock',
  settingsLabel: 'Folder for Test in Bedrock',
  settingsChoose: 'Choose a folder…',
  settingsUseFound: 'Use the one found',
  settingsChecking: 'Checking…',
  recordLabel: 'Note the Bedrock add-on',
  notWindows:
    'Test in Bedrock works on Windows. Export for Bedrock… makes an add-on that opens on any device where Bedrock can import it.',
} as const;

/** The door in the toolbar: Test in Bedrock on Windows, Export for Bedrock… elsewhere. */
export type BedrockDoor = 'test' | 'export' | 'checking';

/** Which door a status gives: `checking` before main has answered. */
export function bedrockDoorOf(status: BedrockDevStatus | null): BedrockDoor {
  if (status === null) return 'checking';
  return status.windows ? 'test' : 'export';
}
