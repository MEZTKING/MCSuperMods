/**
 * The settings the search finds (ADR 0124 D1, D3; B662): one line per setting of the Settings
 * dialog, with its label exactly as the dialog shows it, one plain sentence, the section it sits
 * in and the extra words people type for it. Each line of the dialog carries
 * `data-setting="<id>"`; `settings-catalogue.test.tsx` checks every line here against the
 * dialog's real controls and every control against a line (a line inside a More options is
 * checked with it open, ADR 0130 D3).
 * `SettingsDialog`'s `focusSetting` opens the dialog at a line by its id.
 *
 * @packageDocumentation
 */

export interface SettingsCatalogueEntry {
  /** The line's id (`data-setting` in the dialog; `focusSetting` takes it). */
  readonly id: string;
  /** The line's label, exactly as the dialog shows it. */
  readonly title: string;
  /** One plain sentence on what the setting does (British English). */
  readonly sentence: string;
  /** The heading of the dialog section the line sits under. */
  readonly section: string;
  /** Extra words people type for it (American spellings and short forms included). */
  readonly words?: readonly string[];
  /** The line sits inside a More options of its section (ADR 0130 D3). */
  readonly more?: boolean;
}

export const SETTINGS_CATALOGUE: readonly SettingsCatalogueEntry[] = [
  {
    id: 'install-target',
    title: 'Install packs into',
    sentence: 'Choose the game folder or launcher instance that packs and mods are installed into.',
    section: 'Game locations',
    words: ['install target', 'instance', 'launcher', 'game folder', 'location', 'where'],
  },
  {
    id: 'minecraft-folder',
    title: 'Official launcher folder',
    sentence: 'Use another Minecraft folder in place of the one found for the official launcher.',
    section: 'Game locations',
    words: ['.minecraft', 'minecraft folder', 'game directory', 'path', 'browse', 'detected'],
  },
  {
    id: 'launcher-folders',
    title: 'Other launchers',
    sentence:
      'Add the folder of a Prism Launcher, MultiMC or CurseForge install kept somewhere else.',
    section: 'Game locations',
    words: ['prism', 'multimc', 'polymc', 'curseforge', 'launcher folder', 'instances'],
  },
  {
    id: 'instances-list',
    title: 'Instances MSM made',
    sentence:
      'See, open or remove the launcher instances and servers MCSuperMods made for playing and testing.',
    section: 'Game locations',
    words: [
      'instance',
      'instances',
      'test instance',
      'managed instance',
      'server',
      'remove instance',
      'delete instance',
      'recycle bin',
      'show in folder',
    ],
  },
  {
    id: 'instances-ask',
    title: 'Ask before making an instance',
    sentence: 'Choose whether MCSuperMods asks before it makes a launcher instance or a server.',
    section: 'Game locations',
    words: [
      'make an instance',
      'new instance',
      'ask',
      'confirm',
      'offer',
      'by itself',
      'automatic',
    ],
  },
  {
    id: 'vanilla-assets',
    title: 'Vanilla assets',
    sentence:
      'Copy the models and textures of your own Minecraft into the cache so the preview can show them.',
    section: 'Vanilla assets',
    words: ['extract', 'unpack', 'client jar', 'textures', 'models', 'cache', 'preview'],
  },
  {
    id: 'auto-update',
    title: 'Check for updates automatically',
    sentence: 'Look for a new release of MCSuperMods shortly after it starts.',
    section: 'Updates',
    words: ['update', 'auto update', 'new version', 'release', 'upgrade', 'download'],
  },
  {
    id: 'test-versions',
    title: 'Tell me about test versions of Minecraft',
    sentence:
      'Also tell you when a snapshot or pre-release of Minecraft is ready for your mod, not only real releases.',
    section: 'Updates',
    words: ['snapshot', 'snapshots', 'pre-release', 'prerelease', 'test version', 'beta'],
  },
  {
    id: 'looks',
    title: 'Colours of MCSuperMods',
    sentence:
      'Follow your computer, always light, always dark, or a theme a plugin brings; it changes at once.',
    section: 'Looks',
    words: [
      'theme',
      'themes',
      'dark mode',
      'light mode',
      'dark colours',
      'dark colors',
      'colors',
      'appearance',
      'look',
      'night mode',
    ],
  },
  {
    id: 'size-of-everything',
    title: 'Size of everything',
    sentence:
      'Makes all text and pictures bigger or smaller; Automatic makes them a little bigger on very wide windows.',
    section: 'Looks',
    words: [
      'zoom',
      'zoom in',
      'zoom out',
      'scale',
      'ui scale',
      'text size',
      'font size',
      'bigger text',
      'smaller text',
      'size',
    ],
  },
  {
    id: 'software-drawing',
    title: 'Draw without the graphics card',
    sentence: 'Software drawing: slower, but works with a blocked graphics card.',
    section: 'Looks',
    words: ['webgl', 'gpu', 'software drawing', 'graphics card'],
  },
  {
    id: 'showcase-clips',
    title: 'Play showcase clips',
    sentence: 'Play the moving pictures on Home and in New project; off shows still pictures.',
    section: 'Showcase',
    words: ['animation', 'animations', 'moving pictures', 'video', 'autoplay', 'motion'],
  },
  {
    id: 'my-style',
    title: 'Use my style',
    sentence:
      'Let the block pictures you liked in Draw lean the next ones towards your taste; shows how many picks it has learned from.',
    section: 'Pictures',
    words: [
      'my style',
      'taste',
      'picks',
      'i like this',
      'learned',
      'favourite',
      'favorite',
      'preferences',
      'texture style',
      'art style',
      'blockloom',
      'draw it for me',
      'drawn blocks',
      'pixel art',
    ],
  },
  {
    id: 'my-style-forget',
    title: 'Forget my style',
    sentence: 'Forget every picture you liked, so Draw starts again from its usual pictures.',
    section: 'Pictures',
    words: ['reset style', 'clear style', 'delete style', 'forget picks', 'start over'],
  },
  {
    id: 'my-style-save',
    title: 'Save my style as a file…',
    sentence: 'Save your style as a .msmstyle.json file to keep it or give it to a friend.',
    section: 'Pictures',
    words: ['export style', 'share style', 'backup style', 'msmstyle', 'style file'],
  },
  {
    id: 'my-style-use-file',
    title: 'Use a style file…',
    sentence: 'Take on a style from a .msmstyle.json file; it replaces your own.',
    section: 'Pictures',
    words: ['import style', 'load style', 'open style', 'msmstyle', "friend's style"],
  },
  {
    id: 'remember-searches',
    title: 'Remember my searches',
    sentence: 'Keep your recent searches and chosen results on this computer so they come first.',
    section: 'Search',
    words: ['search history', 'recent searches', 'history', 'privacy', 'recent'],
  },
  {
    id: 'clear-searches',
    title: 'Clear my searches',
    sentence: 'Forget the searches and results remembered so far.',
    section: 'Search',
    words: ['clear history', 'delete history', 'forget', 'erase', 'privacy', 'reset'],
  },
  {
    id: 'backups-folder',
    title: 'Backups folder',
    sentence: 'Open the folder on this computer where the world backups are kept.',
    section: 'World backups',
    words: ['backup', 'backups', 'zip', 'saves', 'open folder'],
  },
  {
    id: 'backups-before-install',
    title: 'Back up a world before installing into it',
    sentence: 'Save a copy of the whole world before a data pack is installed into it.',
    section: 'World backups',
    words: ['backup', 'save copy', 'world copy', 'safety', 'data pack'],
  },
  {
    id: 'backups-keep',
    title: 'Backups to keep per world',
    sentence: 'Choose how many backups of each world are kept before the oldest is deleted.',
    section: 'World backups',
    words: ['backup count', 'how many backups', 'old backups', 'delete backups', 'limit'],
  },
  {
    id: 'backups-restore',
    title: 'Restore a backup',
    sentence: 'Unpack a world backup beside the world as a new world folder.',
    section: 'World backups',
    words: ['restore', 'undo world', 'get my world back', 'recover', 'lost world'],
  },
  {
    id: 'history-cap',
    title: 'Most history a mod may keep',
    sentence:
      "Choose how much room a mod's history may take before its oldest points that are not named go.",
    section: 'History',
    words: [
      'history size',
      'history limit',
      'cap',
      'disk space',
      'storage',
      'points',
      'old versions',
      'how much history',
    ],
  },
  {
    id: 'history-smaller',
    title: 'Make it smaller',
    sentence: "See which old points would go from the open mod's history, then remove them.",
    section: 'History',
    words: [
      'prune history',
      'clean up history',
      'free space',
      'delete old points',
      'shrink history',
      'history too big',
    ],
  },
  {
    id: 'history-off',
    title: 'Turn history off for this mod',
    sentence: 'Stop making new points for the open mod; the points already made stay.',
    section: 'History',
    words: [
      'disable history',
      'stop history',
      'no history',
      'history off',
      'turn off points',
      'versions off',
    ],
  },
  {
    id: 'ai-key',
    title: 'Your Anthropic key',
    sentence: 'Save, check or remove the key the AI helper uses to talk to Claude.',
    section: 'AI helper',
    words: ['api key', 'claude key', 'anthropic', 'ai key', 'token', 'set up ai'],
  },
  {
    id: 'ai-model',
    title: 'Model',
    sentence: 'Choose which Claude model the AI helper uses.',
    section: 'AI helper',
    words: ['ai model', 'claude', 'opus', 'sonnet', 'haiku', 'cheaper', 'smarter'],
  },
  {
    id: 'ai-effort-chat',
    title: 'Effort for questions and small changes',
    sentence:
      'Choose how long the AI helper thinks before it answers a question or makes a small change.',
    section: 'AI helper',
    words: ['effort', 'thinking', 'chat', 'questions', 'cost', 'speed'],
  },
  {
    id: 'ai-effort-build',
    title: 'Effort for whole builds',
    sentence: 'Choose how long the AI helper thinks before it builds a whole mod.',
    section: 'AI helper',
    words: ['effort', 'thinking', 'build', 'cost', 'speed'],
  },
  {
    id: 'ai-fallbacks',
    title: 'Let Anthropic answer with another Claude model when this one declines',
    sentence: 'Let another Claude model answer when the chosen one declines a request.',
    section: 'AI helper',
    words: ['fallback', 'fall back', 'declines', 'refuses', 'other model'],
  },
  {
    id: 'ai-limits',
    title: 'Default limits',
    sentence:
      'Set how many steps and how much writing a run of the AI helper may take before it pauses.',
    section: 'AI helper',
    words: ['limits', 'steps', 'tokens', 'budget', 'cost', 'pause', 'pacing', 'more options'],
    more: true,
  },
  {
    id: 'ai-pictures-service',
    title: 'Image service',
    sentence: 'Choose the service that draws AI pictures from a description.',
    section: 'AI pictures',
    words: ['ai pictures', 'ai art', 'retro diffusion', 'openai', 'image ai', 'textures'],
  },
  {
    id: 'ai-pictures-key',
    title: 'Image service key',
    sentence: 'Save, test or clear your key for the image service.',
    section: 'AI pictures',
    words: ['api key', 'ai pictures key', 'openai key', 'retro diffusion key', 'token'],
  },
  {
    id: 'modrinth-token',
    title: 'Your Modrinth token',
    sentence: 'Save, check or forget the token MCSuperMods uses to publish your mod to Modrinth.',
    section: 'Modrinth',
    words: [
      'modrinth token',
      'modrinth',
      'personal access token',
      'pat',
      'publish',
      'upload',
      'api key',
    ],
  },
  {
    id: 'bedrock-dev-folder',
    title: 'Folder for Test in Bedrock',
    sentence: "Where Test in Bedrock puts your mod's packs.",
    section: 'Bedrock',
    words: ['test in bedrock', 'development folder'],
  },
  {
    id: 'plugins-all-off',
    title: 'All plugins off',
    sentence:
      'Turn every plugin made by other people off at once, or back on, and leave the start with plugins off.',
    section: 'Plugins',
    words: [
      'plugins off',
      'turn off plugins',
      'disable plugins',
      'safe mode',
      'plugins are off',
      'turn them back on',
      'add-ons off',
      'extensions off',
    ],
  },
  {
    id: 'plugins-add-file',
    title: 'Add a plugin from a file…',
    sentence:
      'See your plugins and what each may do, turn one on or off for every mod or this one, add one from its file or remove one.',
    section: 'Plugins',
    words: [
      'yours',
      'my plugins',
      'add plugin',
      'install plugin',
      'msmplugin',
      'plugin file',
      'remove plugin',
      'uninstall plugin',
      'off for this mod',
      'what it may do',
      'permissions',
      'add-ons',
      'extensions',
    ],
  },
  {
    id: 'plugins-add-link',
    title: 'Add from a link…',
    sentence: 'Add a plugin from its link on the internet, after seeing what it may do.',
    section: 'Plugins',
    words: ['plugin link', 'plugin url', 'download plugin', 'add plugin', 'install plugin'],
  },
  {
    id: 'plugins-get-more',
    title: 'Get more',
    sentence: "Find plugins in MCSuperMods' catalogue, see what each adds and may do, and add one.",
    section: 'Plugins',
    words: [
      'catalogue',
      'catalog',
      'more plugins',
      'find plugins',
      'browse plugins',
      'plugin store',
      'marketplace',
      'add-ons',
      'extensions',
    ],
  },
  {
    id: 'plugins-look-for-updates',
    title: 'Look for plugin updates',
    sentence:
      'Let MCSuperMods look once a day for updates to your plugins, which are never added without your say.',
    section: 'Plugins',
    words: ['plugin updates', 'update plugins', 'check for updates', 'updates ready', 'recall'],
  },
  {
    id: 'plugins-folder',
    title: 'Open plugins folder',
    sentence: 'Open the folder where plugins made by other people are installed.',
    section: 'Plugins',
    words: ['plugins', 'add-ons', 'addons', 'extensions', 'third party', 'plugin folder'],
  },
  {
    id: 'templates',
    title: 'My templates',
    sentence: 'Open a template file, save yours as files, share them or remove them.',
    section: 'Templates',
    words: ['template', 'share template', 'open template', 'msmtemplate'],
  },
  {
    id: 'together-name',
    title: 'Your name for others',
    sentence: 'Choose the name the people you work on a mod with see beside your changes.',
    section: 'Working together',
    words: ['working together', 'my name', 'display name', 'nickname', 'co-op', 'collaborate'],
  },
  {
    id: 'together-finding',
    title: 'Finding each other',
    sentence:
      'Use a free address check so two computers find each other over the internet, or none.',
    section: 'Working together',
    words: [
      'working together',
      'stun',
      'stun server',
      'address check',
      'cloudflare',
      'connection',
      'internet',
      'collaborate',
    ],
  },
  {
    id: 'together-relay',
    title: 'A relay of your own',
    sentence:
      'Give the address, user name and password of a relay for when two computers cannot reach each other.',
    section: 'Working together',
    words: [
      'working together',
      'relay',
      'turn',
      'turn server',
      'only through my relay',
      'relay password',
      'cannot connect',
      'collaborate',
      'multiplayer editing',
    ],
  },
];
