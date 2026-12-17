import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { defineConfig } from 'vitepress';

/**
 * The MCSuperMods documentation site (ADR 0039): the user guide in `docs/guide/`, built by
 * VitePress and deployed to GitHub Pages under `/MCSuperMods/` by `.github/workflows/docs.yml`.
 *
 * Dead links fail the build. Guide pages link to repository files outside `docs/guide/` with
 * absolute `https://github.com/MEZTKING/MCSuperMods/blob/main/…` URLs (ADR 0039 D2), so every
 * relative link must resolve to another guide page.
 */

const repository = 'https://github.com/MEZTKING/MCSuperMods';

/**
 * The pages live outside this package (`srcDir` is `../guide`), where pnpm's strict layout
 * lets nothing resolve `vue`; point the compiled pages at this package's copy.
 */
const vueRoot = dirname(createRequire(import.meta.url).resolve('vue/package.json'));

export default defineConfig({
  srcDir: '../guide',
  base: '/MCSuperMods/',
  title: 'MCSuperMods',
  description: 'Desktop mod maker for Minecraft Java: the user guide.',
  lang: 'en-GB',
  // The guide's index is README.md (it also renders on GitHub); serve it as the home page.
  rewrites: { 'README.md': 'index.md' },
  ignoreDeadLinks: false,
  lastUpdated: false,
  // The guide is plain Markdown that also renders on GitHub, and its prose names placeholders
  // such as <namespace>: treat raw HTML as text so Vue does not read them as elements.
  markdown: { html: false },
  vite: { resolve: { alias: [{ find: /^vue(?=$|\/)/, replacement: vueRoot }] } },
  themeConfig: {
    nav: [
      { text: 'Guide', link: '/getting-started' },
      { text: 'GitHub', link: repository },
    ],
    // The order of the guide index table (docs/guide/README.md).
    sidebar: [
      {
        text: 'Guide',
        items: [
          { text: 'Overview', link: '/' },
          { text: 'Your first mod', link: '/first-mod' },
          { text: 'Plain words and More options', link: '/more-options' },
          { text: 'Search everything', link: '/search' },
          { text: 'See what you can make', link: '/showcase' },
          { text: 'Playing and testing your mod', link: '/playing-and-testing' },
          { text: 'Instances and servers', link: '/instances' },
          { text: 'Try it', link: '/try-it' },
          { text: 'Getting started', link: '/getting-started' },
          { text: 'Structures', link: '/structures' },
          { text: 'Copy a building', link: '/copy-a-building' },
          { text: 'Checking Copy a building', link: '/copy-a-building-check' },
          { text: 'Convert a world', link: '/convert-a-world' },
          { text: 'Checking Convert a world', link: '/convert-a-world-check' },
          { text: 'Export for Bedrock', link: '/export-for-bedrock' },
          { text: 'Checking Export for Bedrock', link: '/export-for-bedrock-check' },
          { text: 'Bedrock projects', link: '/bedrock-projects' },
          { text: 'Checking Bedrock projects', link: '/bedrock-projects-check' },
          { text: 'Worldgen', link: '/worldgen' },
          { text: 'The World designer', link: '/world-designer' },
          { text: 'The live world map', link: '/live-world' },
          { text: 'Live views of your data', link: '/live-views' },
          { text: 'Blocks and items', link: '/blocks-and-items' },
          { text: 'Block types and plants', link: '/block-types-and-plants' },
          { text: 'Commands and creative tabs', link: '/commands-and-tabs' },
          { text: 'Containers and machines', link: '/containers-and-machines' },
          { text: 'Screens and displays', link: '/screens-and-displays' },
          { text: 'Block sounds', link: '/sounds' },
          { text: 'Portals', link: '/portals' },
          { text: 'Particles', link: '/particles' },
          { text: 'Villagers and traders', link: '/villagers-and-traders' },
          { text: 'Fluids', link: '/fluids' },
          { text: 'Boats', link: '/boats' },
          { text: 'Vehicles', link: '/vehicles' },
          { text: 'Keys and the screen', link: '/keys-and-hud' },
          { text: 'Game modes', link: '/game-modes' },
          { text: 'The Game and map Studio', link: '/game-studio' },
          { text: 'Command blocks', link: '/command-blocks' },
          { text: 'Redstone', link: '/redstone' },
          { text: 'NeoForge mods', link: '/neoforge' },
          { text: 'Paper servers', link: '/paper' },
          { text: 'Maps', link: '/maps' },
          { text: 'The Creator', link: '/creator' },
          { text: 'Rules', link: '/rules' },
          { text: 'Status effects and throwables', link: '/effects-and-throwables' },
          { text: 'Potions and brewing', link: '/potions' },
          { text: 'Adding to vanilla', link: '/adding-to-vanilla' },
          { text: 'Change anything in Minecraft', link: '/change-minecraft' },
          { text: 'Bring in a pack or mod', link: '/bring-in-a-pack-or-mod' },
          { text: 'Checking Bring in a pack or mod', link: '/bring-in-check' },
          { text: 'Publish to Modrinth', link: '/publish-to-modrinth' },
          { text: 'Checking Publish to Modrinth', link: '/publish-to-modrinth-check' },
          { text: 'Project history', link: '/project-history' },
          { text: 'Working together', link: '/working-together' },
          { text: 'Checking working together', link: '/working-together-check' },
          { text: 'Will it slow the game?', link: '/performance' },
          { text: 'Entities and models', link: '/entities-and-models' },
          { text: 'Mob behaviours', link: '/mob-behaviours' },
          { text: 'Scripting', link: '/scripting' },
          { text: 'Eject to a Java project', link: '/eject' },
          { text: 'The AI helper', link: '/ai-helper' },
          { text: 'Checking the AI helper', link: '/ai-helper-check' },
          { text: 'AI pictures', link: '/ai-pictures' },
          { text: 'Drawing pictures', link: '/pictures' },
          { text: 'Moving to a newer Minecraft', link: '/targets' },
          { text: 'Older versions of Minecraft', link: '/older-versions' },
          { text: 'Plugins', link: '/plugins' },
          { text: 'Templates', link: '/templates' },
          { text: 'Checking the catalogue', link: '/catalogue-check' },
          { text: 'Looks', link: '/looks' },
          { text: 'Modpacks', link: '/modpacks' },
        ],
      },
      {
        text: 'Make a plugin',
        collapsed: true,
        items: [
          { text: 'Overview', link: '/make-a-plugin/' },
          { text: 'Start a plugin', link: '/make-a-plugin/new-plugin' },
          { text: 'The plugin kit', link: '/make-a-plugin/kit' },
          { text: 'Dev mode and the inspector', link: '/make-a-plugin/dev-mode' },
          { text: 'Permissions', link: '/make-a-plugin/permissions' },
          { text: 'Changesets', link: '/make-a-plugin/changesets' },
          { text: 'Commands', link: '/make-a-plugin/commands' },
          { text: 'Shortcuts', link: '/make-a-plugin/shortcuts' },
          { text: 'Home rows', link: '/make-a-plugin/home-rows' },
          { text: 'Settings pages', link: '/make-a-plugin/settings-pages' },
          { text: 'Studio layouts', link: '/make-a-plugin/studio-layouts' },
          { text: 'Studio sections', link: '/make-a-plugin/studio-sections' },
          { text: 'Views', link: '/make-a-plugin/views' },
          { text: 'Live views', link: '/make-a-plugin/live-views' },
          { text: 'Fixes', link: '/make-a-plugin/fixes' },
          { text: 'AI tools', link: '/make-a-plugin/ai-tools' },
          { text: 'Themes', link: '/make-a-plugin/themes' },
          { text: 'Try it tools', link: '/make-a-plugin/try-it-tools' },
          { text: 'Export steps', link: '/make-a-plugin/export-steps' },
          { text: 'Hooks', link: '/make-a-plugin/hooks' },
          { text: 'Text', link: '/make-a-plugin/text' },
          { text: 'The catalogue', link: '/make-a-plugin/catalogue' },
          { text: 'Stability and deprecations', link: '/make-a-plugin/stability' },
          { text: 'The sample app plugin', link: '/make-a-plugin/sample' },
        ],
      },
      {
        text: 'Reference',
        items: [{ text: 'Templates, starters and examples', link: '/templates-and-examples' }],
      },
    ],
    outline: [2, 3],
    search: { provider: 'local' },
    socialLinks: [{ icon: 'github', link: repository }],
    footer: {
      message: 'Released under the MIT Licence.',
      copyright: 'Copyright (c) 2026 MEZTKING and MCSuperMods contributors',
    },
  },
});
