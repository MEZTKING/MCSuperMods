/**
 * The words of **Publish to Modrinth…** (ADR 0152 D1, D4 to D9; B1265): every sentence the
 * dialog shows, in one place, so B1268 can list them and the tests can find them. Modrinth's own
 * names for its things (project, version, gallery, summary, description) in English.
 *
 * @packageDocumentation
 */

import type { PublishRoute } from '@msm/interop';

/** The dialog's steps, in order. */
export const PUBLISH_STEPS = [
  'where',
  'what',
  'page',
  'pictures',
  'version',
  'check',
  'send',
] as const;

/** One step of the dialog (the done step follows a send). */
export type PublishStep = (typeof PUBLISH_STEPS)[number] | 'done';

/** Each step's name in the step list. */
export const STEP_NAMES: Readonly<Record<PublishStep, string>> = {
  where: 'Where',
  what: 'What',
  page: 'Page',
  pictures: 'Pictures',
  version: 'Version',
  check: 'Check',
  send: 'What will be sent',
  done: 'Done',
};

/** What each route holds, in words (ADR 0152 D3). */
export const ROUTE_HOLDS: Readonly<Record<PublishRoute, string>> = {
  'fabric-mod': 'Your whole mod as one .jar, with MCSuperMods’ runtime inside. Needs Fabric.',
  'neoforge-mod': 'Your whole mod as one .jar, with MCSuperMods’ runtime inside. Needs NeoForge.',
  'data-pack': 'Recipes, loot tables, tags, functions and other data, as a .zip for any world.',
  'resource-pack': 'Pictures, sounds, models and words, as a .zip for the resource packs menu.',
  'paper-plugin': 'Your game as one plugin for a Paper server, so players need no mods.',
};

export const PUBLISH_WORDS = {
  title: 'Publish to Modrinth',
  intro:
    'Put your mod on Modrinth, where players find and download mods. Nothing is sent until you press Publish.',
  back: 'Back',
  next: 'Next',
  close: 'Close',
  cancel: 'Cancel',

  noToken: 'Save your Modrinth token first: MCSuperMods needs it to publish for you.',
  tokenSettings: 'Open Settings > Modrinth',
  tokenSet: (tail: string | null) =>
    tail === null ? 'Publishing with your token.' : `Publishing with your token (ending …${tail}).`,

  // Where
  whereHeading: 'Where should it go?',
  whereNew: 'A new project on Modrinth',
  whereNewHelp: 'MCSuperMods makes it as a draft; only you see it until you submit it.',
  whereRecorded: (title: string) => `A new version of my project ${title}`,
  whereRecordedHelp: 'The project this mod was published to before.',
  whereExisting: 'A project I already have',
  whereExistingHelp: 'Paste its Modrinth link or its address, such as my-mod.',
  existingLabel: 'Link or address',
  findProject: 'Find my project',
  finding: 'Asking Modrinth…',
  found: (title: string) => `Found ${title} on Modrinth.`,
  foundVersions: (count: number) =>
    count === 1 ? 'It has 1 version.' : `It has ${count} versions.`,
  notFound: 'Modrinth has no project with that link or address that your token can see.',
  findFirst: 'Press Find my project on the Where step, so MCSuperMods knows which project.',
  notMember:
    'Your Modrinth account is not on this project’s team, so MCSuperMods cannot add versions to it.',
  notALink: 'That is not a Modrinth project link or address.',
  brokenRecord: 'Forget this record',
  recordForgotten: 'The record is forgotten; publish it as a new project or one you have.',

  // What
  whatHeading: 'What should players get?',
  whatHelp: 'Each one you tick becomes its own version on Modrinth, with the same number.',
  notOffered: 'Not offered:',

  // Page
  pageHeading: 'The project’s page',
  pageNotNew: 'Your project’s page stays as it is on Modrinth. Change it there if you want to.',
  titleLabel: 'Title',
  slugLabel: 'Address',
  slugHelp: (slug: string) => `modrinth.com/mod/${slug === '' ? '…' : slug}`,
  checkName: 'Check the name',
  checkingName: 'Asking Modrinth…',
  nameFree: 'This address is free.',
  nameTaken: 'Another project already has this address. Choose another.',
  summaryLabel: 'Summary',
  summaryHelp: 'One or two sentences about what your mod adds, not repeating the title.',
  descriptionLabel: 'Description',
  descriptionHelp:
    'Modrinth’s rules: the description says honestly what your project adds. Markdown works here.',
  descriptionPreview: 'As Modrinth shows it',
  descriptionEmpty: 'Nothing written yet.',
  previewLimits:
    'Shown with MCSuperMods’ Markdown: Modrinth’s page may draw tables, pictures and spacing a little differently.',
  categoriesLabel: 'Categories',
  chooseCategories: 'Choose categories',
  loadingCategories: 'Asking Modrinth…',
  categoriesNone: 'None chosen yet. Press Choose categories to see Modrinth’s list.',
  licenceLabel: 'Licence',
  licenceFromMod: (words: string) => `Your mod’s licence: ${words}.`,
  licenceOtherLabel: 'Licence id (SPDX), such as MIT',
  licenceLinkLabel: 'Link to the licence’s words',
  linksHeading: 'Links',
  links: {
    source: 'Source code',
    issues: 'Where to report problems',
    wiki: 'Wiki',
    discord: 'Discord invite',
  },

  // Pictures
  picturesHeading: 'Pictures',
  picturesLoading: 'Finding your pictures…',
  picturesNone: 'No pictures yet. Take one in Try it, or choose one from your computer.',
  iconLabel: 'Icon',
  iconNone: 'No icon',
  iconHelp: 'Modrinth shows it beside your project’s name. MCSuperMods makes it square and small.',
  iconNotNew: 'Your project keeps the icon it has on Modrinth.',
  galleryLabel: 'Gallery',
  galleryHelp:
    'Pick the pictures for your project’s gallery; the first is featured. Each is made smaller to fit 5 MB.',
  galleryNotNew:
    'The pictures are added to your project’s gallery. MCSuperMods never removes or reorders pictures already there.',
  pictureFromComputer: 'A picture from my computer…',
  pictureTitle: 'Title',
  pictureDescription: 'Description',
  featured: 'Featured',
  remove: 'Remove',
  pictureSize: (width: number, height: number) => `${width} × ${height} pixels`,

  // Version
  versionHeading: 'The version',
  numberLabel: 'Version number',
  lastPublished: (number: string) => `Last published: ${number}.`,
  firstPublish: 'This is the first version MCSuperMods publishes for this mod.',
  bumpPatch: 'A small fix',
  bumpMinor: 'New features',
  bumpMajor: 'Bigger change',
  numberWritten: 'The number is written into your mod, so the file says the same as Modrinth.',
  typeLabel: 'Version type',
  types: { release: 'Release', beta: 'Beta', alpha: 'Alpha' },
  changelogLabel: 'What changed',
  changelogHelp: 'What is in this box is what Modrinth shows. Markdown works here.',
  cardHeading: 'As Modrinth lists it',
  cardGame: (versions: string) => `Minecraft ${versions}`,

  // Check
  checkHeading: 'Before publishing',
  checking: 'Building your mod and checking it…',
  checkAgain: 'Check again',
  checksBlock: 'Fix these before publishing:',
  checksSay: 'Good to know:',
  checksClear: 'Nothing stops this publish.',
  checkFailed: 'MCSuperMods could not build your mod to check it:',

  // What will be sent
  sendHeading: 'What will be sent',
  sendHelp:
    'This is every request Publish sends to Modrinth, in order, and nothing else. Your token is shown only by its end.',
  making: 'Making the list…',
  makeAgain: 'Make the list again',
  stale: 'You changed something since this list was made. Make the list again before publishing.',
  blocked: 'Fix what the Check step lists before publishing.',
  saveList: 'Save this list',
  saveListTitle: 'Save the list of what will be sent',
  saveListName: 'What will be sent to Modrinth.txt',
  savedList: 'The list is saved.',
  totals: (requests: number, size: string) =>
    `${requests === 1 ? '1 request' : `${requests} requests`}, ${size} in all.`,
  publish: 'Publish',
  publishing: 'Publishing…',
  stop: 'Stop',
  stopping: 'Stopping after this request…',
  progressProject: 'Making the project',
  progressVersion: (route: string, number: string) => `Uploading ${route} as version ${number}`,
  progressPicture: 'Adding a picture to the gallery',
  progress: (index: number, total: number, words: string, size: string, waiting?: number) =>
    waiting === undefined
      ? `${index + 1} of ${total}: ${words}, ${size}…`
      : `${index + 1} of ${total}: Modrinth asked to wait ${waiting} seconds; waiting…`,

  // Done
  doneHeading: 'Published',
  doneStopped: 'Stopped. What reached Modrinth before you pressed Stop stays there:',
  doneFailed: 'Modrinth did not take everything:',
  doneNothing: 'Nothing reached Modrinth.',
  doneReached: 'What reached Modrinth:',
  doneProject: (title: string) => `The project ${title}`,
  doneVersion: (number: string, route: string) => `Version ${number}, ${route}`,
  donePictures: (count: number) =>
    count === 1 ? '1 picture in the gallery' : `${count} pictures in the gallery`,
  openOnModrinth: 'Open on Modrinth',
  review: 'Look at your project’s page, then press Submit for review on Modrinth.',
  recordLabel: 'Record the publish',
  recordFailed: 'The publish could not be written into your mod:',
} as const;

/** The size of `bytes` in words: "2.1 MB", "340 KB", "12 bytes". */
export function sizeWords(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return bytes === 1 ? '1 byte' : `${bytes} bytes`;
}

/** A Modrinth project's page. */
export function projectAddress(slugOrId: string): string {
  return `https://modrinth.com/project/${encodeURIComponent(slugOrId)}`;
}

/** A Modrinth version's page. */
export function versionAddress(project: string, versionId: string): string {
  return `${projectAddress(project)}/version/${encodeURIComponent(versionId)}`;
}

/**
 * The project a pasted link or address names: `my-mod`, `modrinth.com/mod/my-mod`,
 * `https://modrinth.com/project/AbCd1234/versions`; `null` for anything else.
 */
export function projectRefOf(text: string): string | null {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  if (/^[A-Za-z0-9_.+-]{1,64}$/.test(trimmed)) return trimmed;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  if (url.hostname !== 'modrinth.com' && url.hostname !== 'www.modrinth.com') return null;
  const [, kind, ref] = url.pathname.split('/');
  if (kind === undefined || ref === undefined || !/^[A-Za-z0-9_.+-]{1,64}$/.test(ref)) {
    return null;
  }
  return ['mod', 'project', 'datapack', 'resourcepack', 'plugin', 'modpack', 'shader'].includes(
    kind,
  )
    ? ref
    : null;
}

/** A project address from a title: lower case, dashes between words, 3 to 64 characters. */
export function slugOf(title: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/, '');
  return slug.length >= 3 ? slug : slug === '' ? '' : `${slug}-mod`;
}
