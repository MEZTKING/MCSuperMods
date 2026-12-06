/**
 * Play with friends (ADR 0133 D7 to D9, B769): the plain words of the local server's card and
 * panel, the panel's open state and its lazy host.
 *
 * The panel itself (`ServerPanel.tsx`) is a lazy chunk: this file is what the Play menu and the
 * Game Studio's Test and share tab load up front. {@link openPlayWithFriends} opens it (the Play
 * menu's entry, and Plan A's `onPlayWithFriends()` handler, B735); {@link ServerPanelHost} shows
 * it while it is open (mounted once by the Play controls, which are there whenever a mod is open).
 *
 * The default view never shows a port, an address, a path or a log line: those are under More
 * options (ADR 0130). Main words the server's state (`LocalServerStatus.label`) and its failures;
 * everything else the card and the panel say is here.
 *
 * @packageDocumentation
 */

import { createElement, lazy, Suspense } from 'react';
import { create } from 'zustand';
import type { LocalServerStatus } from '../../../../shared/platform';

/** Where the Minecraft EULA is read (the address the server's own `eula.txt` names). */
export const MINECRAFT_EULA_URL = 'https://aka.ms/MinecraftEULA';

/** The words of Play with friends. */
export const SERVER_WORDS = {
  menu: 'Play with friends',
  menuHint: 'Start a server on this computer that friends can join.',
  title: 'Play with friends',
  saving: 'Saving…',
  building: 'Building your mod…',
  looking: 'Looking for your server…',
  blocked: 'Your mod could not be built. Fix what Things to fix lists, then try again.',
  make: 'Make the server',
  cancel: 'Cancel',
  close: 'Close',
  tryAgain: 'Try again',
  making: 'Making the server…',
  eulaIntro:
    'Minecraft servers only start once you have read and accepted the Minecraft End User Licence Agreement (EULA).',
  eulaLink: 'Read the Minecraft EULA',
  eulaTick: 'I have read the Minecraft EULA and I accept it',
  eulaHint: 'MCSuperMods never accepts it for you. It remembers your answer for this server.',
  eulaFirst: 'Tick the box to accept the Minecraft EULA first.',
  javaFound: (version: string | null): string =>
    version === null
      ? 'Java was found on this computer.'
      : `Java ${version} was found on this computer.`,
  javaLooking: 'Java is looked for when the server is made.',
  start: 'Start the server',
  starting: 'Starting the server…',
  join: 'Join',
  joinHint: 'Opens Minecraft with your mod and joins your server.',
  joining: 'Opening Minecraft…',
  joined: 'Minecraft is starting and joins your server by itself.',
  joinNeedsTest:
    'Press Play once first: it makes the instance Minecraft joins your server from. Then press Join again.',
  restart: 'Restart the server',
  restarting: 'Restarting the server…',
  stopping: 'Stopping the server…',
  restartHint: 'Changes to your mod reach the server when it restarts.',
  stop: 'Stop',
  copy: 'Copy the address for friends',
  copied: 'The address is copied. Send it to your friends.',
  copyFailed: 'The address could not be copied. It is under More options.',
  sameNetwork:
    'Friends on the same network as you (the same Wi-Fi at home) join from Multiplayer, then Direct Connection, with the address you copy here.',
  sameMods:
    'Your friends need the same mods as the server: your mod and Fabric. A modpack of your mod gives them both.',
  outside:
    'Friends outside your home network can only join if you set up your own router for it; MCSuperMods does not change your router.',
  appOpen: 'The server runs only while MCSuperMods is open. Closing MCSuperMods stops it.',
  otherRuns: (name: string): string =>
    `${name} is running. Stop it to start the server for this mod.`,
  logLabel: "The server's log",
  logEmpty: 'Nothing yet.',
  detailsName: 'Server name',
  detailsMinecraft: 'Minecraft',
  detailsLoader: 'Mod loader',
  detailsFiles: 'Mod files',
  detailsAddresses: 'Addresses',
  detailsPort: 'Port',
  detailsFolder: 'Folder',
  detailsJava: 'Java',
  noService: 'Playing with friends is not available here.',
  detailsSoftware: 'Server software',
  detailsPlugin: 'Plugin file',
} as const;

/**
 * The words of a Paper server (ADR 0134 D7, B789): the choice, the card, the two download hosts
 * said before the first download (the user's answer to question 1), and joining without mods.
 */
export const PAPER_SERVER_WORDS = {
  choiceLabel: 'Which server',
  fabric: 'Fabric server',
  fabricHint: 'Players need your mod and Fabric.',
  paper: 'Paper server',
  paperHint: 'Players join without any mods.',
  title: 'Make a Paper server',
  made: (name: string): string =>
    `A Paper server on this computer named ${name}, with your game as a plugin and no mods.`,
  appOpen:
    'It runs only while MCSuperMods is open, and it does not start until you accept the Minecraft EULA.',
  downloads:
    "MCSuperMods will download the Paper server from papermc.io. Paper then downloads Minecraft's server from Mojang.",
  untouched: 'Your launcher and its instances are not touched.',
  make: 'Make the Paper server',
  noMods: (mcVersion: string): string =>
    `Your friends need no mods: Minecraft ${mcVersion} on its own joins this server.`,
  joinHint: 'Opens Minecraft without mods and joins your server.',
  joinNeedsPlain:
    'Press Play without mods once first: it makes the instance Minecraft joins your server from. Then press Join again.',
  software: (build: number | null): string => (build === null ? 'Paper' : `Paper, build ${build}`),
} as const;

/** The panel's state in words: main's label, with the progress line while busy. */
export function serverStateWords(status: LocalServerStatus): string {
  return status.progress ?? status.label;
}

/** The name a Paper server of a mod gets (as main names it). */
export function paperServerName(namespace: string, mcVersion: string): string {
  return `MCSuperMods Paper Server ${namespace} (${mcVersion})`;
}

/** Whether the server in `status` is running or on its way (Stop is offered). */
export function serverLive(status: LocalServerStatus): boolean {
  return (
    status.state === 'starting' ||
    status.state === 'downloading' ||
    status.state === 'running' ||
    status.state === 'stopping'
  );
}

/**
 * What the search finds for Play with friends (ADR 0124 D1), in the shape of a built-in
 * command line (`search/sources/commands.ts`'s `CommandLine`): the palette's owner adds it as
 * the command `playWithFriends`, whose handler calls {@link openPlayWithFriends}.
 */
export const PLAY_WITH_FRIENDS_SEARCH = {
  id: 'playWithFriends',
  title: 'Play with friends…',
  sentence: 'Start a server on this computer so friends on the same network can join your mod.',
  words: [
    'play with friends',
    'friends',
    'multiplayer',
    'server',
    'local server',
    'host',
    'lan',
    'co-op',
    'coop',
    'together',
    'join',
    'eula',
  ],
} as const;

/** The panel's open state. */
interface PlayWithFriendsState {
  open: boolean;
}

/** Whether the Play with friends panel is open. */
export const usePlayWithFriends = create<PlayWithFriendsState>()(() => ({ open: false }));

/**
 * Opens Play with friends: the Play menu's entry, and the handler the Game Studio's Test and
 * share tab passes as `onPlayWithFriends` (B735). The panel shows wherever
 * {@link ServerPanelHost} is mounted (the Play controls, while a mod is open).
 */
export function openPlayWithFriends(): void {
  usePlayWithFriends.setState({ open: true });
}

/** Closes the panel (the server keeps running). */
export function closePlayWithFriends(): void {
  usePlayWithFriends.setState({ open: false });
}

/** Whether this app can start a local server (the preload offers `localServer`). */
export function playWithFriendsAvailable(): boolean {
  const msm = (globalThis as { msm?: { localServer?: unknown; instances?: unknown } }).msm;
  return msm?.localServer !== undefined && msm.instances !== undefined;
}

const LazyServerPanel = lazy(() => import('./ServerPanel'));

/** Shows the Play with friends panel (a lazy chunk) while it is open. */
export function ServerPanelHost() {
  const open = usePlayWithFriends((state) => state.open);
  if (!open) return null;
  return createElement(
    Suspense,
    { fallback: null },
    createElement(LazyServerPanel, { onClose: closePlayWithFriends }),
  );
}
