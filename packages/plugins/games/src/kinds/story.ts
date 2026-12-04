/**
 * The kind `msm:story` (ADR 0132 D4; plan `docs/PLAN-game-studio.md`, batch 2): a map's story,
 * people to talk to and steps players finish in order, shown as their own advancements tab. B741
 * made this file with the kind's schema (`::msm::games::Story` in `@msm/schemas`' `games.mcdoc`)
 * and its default data; B742 gives it its lowering and lists it ({@link STORY_KIND_LISTED}).
 */
import type { ElementKind, Json } from '@msm/plugin-api';
import { MSM_SCHEMA_REFS } from '@msm/schemas';
import { lowerStory } from '../lowering/story/index';

/**
 * Whether the plugin contributes `msm:story`: `false` until B742 makes a story lower to its
 * advancements and functions. While it is `false`, the kind, its validator and its Studio are
 * left out of every list.
 */
export const STORY_KIND_LISTED = false;

/** The kind's schema reference (`::msm::games::Story`). */
const STORY_SCHEMA = MSM_SCHEMA_REFS.story;

/**
 * A new story: its own tab, started by a command, with one step that is finished as soon as the
 * story starts (`given`); the Story Studio (B743) adds people and steps.
 */
const STORY_DEFAULT: Json = {
  name: 'My story',
  tab: { title: 'My story', description: 'A story in this map.', icon: 'minecraft:writable_book' },
  start: 'command',
  steps: [
    {
      id: 'start',
      title: 'The story begins',
      description: 'Find out what happens next.',
      hidden: false,
      when: { type: 'given' },
      does: [],
      toast: true,
      announce: false,
    },
  ],
  repeatable: false,
};

/** A story (ADR 0132 D4), lowered to an advancements tab and its functions (B742). */
export const storyKind: ElementKind = {
  id: 'msm:story',
  schema: STORY_SCHEMA,
  folder: 'story',
  defaultData: STORY_DEFAULT,
  lower: lowerStory,
};
