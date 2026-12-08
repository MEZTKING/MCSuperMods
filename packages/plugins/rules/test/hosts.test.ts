/**
 * `ruleRoutes` (ADR 0144 D1, D2, D6, D8; B1097): the catalogue's Paper and function tables with
 * their counts, the route of every sample rule against the compiler's own plain-or-script choice
 * (so the two never drift), and the user's word of 2026-12-08: on Fabric every rule keeps
 * today's route, so a Fabric lowering does not change; the function route is chosen only on a
 * Paper server and in a vanilla export.
 */
import type { Json, JsonObject } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  CONDITIONS,
  compileRuleBook,
  PAPER_COMMAND_EVENT_ACTIONS,
  type RuleHost,
  type RuleRouteName,
  ruleRoutes,
  STEPS,
  TRIGGERS,
  VALUES,
} from '../src';
import { SAMPLES } from './samples';
import { book, PROJECT } from './support';

const [bundle] = builtInTargets;
const target = bundle?.target as NonNullable<typeof bundle>['target'];

const onPaper = <T extends { paper: unknown }>(entries: readonly T[]): T[] =>
  entries.filter((entry) => entry.paper === true);

/** The route the compiler gives a one-book sample's rule `index`: event or script. */
function compilerRoute(rules: Json[], counters: Json[], key: string): RuleRouteName | 'none' {
  const result = compileRuleBook(book(rules, counters), PROJECT, target);
  const script = (result.script ?? []).join('\n');
  if (script.includes(`// rule:${key}`)) return 'script';
  return result.patches.length > 0 ? 'event' : 'none';
}

const routesOf = (rules: Json[], host: RuleHost, counters: Json[] = []) =>
  ruleRoutes([book(rules, counters)], PROJECT, target, host).rules;

const AREA_RULE = (steps: Json[], key = 'a', onlyIf?: JsonObject): JsonObject => ({
  do: steps,
  key,
  ...(onlyIf === undefined ? {} : { only_if: onlyIf }),
  when: { subject: 'demo:arena', trigger: 'area_entered' },
});

describe('the catalogue on Paper and in functions (ADR 0144 D2, D6)', () => {
  it('runs 32 of 69 triggers, 63 of 70 steps, 26 of 27 conditions and 14 of 17 values on Paper', () => {
    const counts = {
      triggers: `${onPaper(TRIGGERS).length} of ${TRIGGERS.length}`,
      steps: `${onPaper(STEPS).length} of ${STEPS.length}`,
      conditions: `${onPaper(CONDITIONS).length} of ${CONDITIONS.length}`,
      values: `${onPaper(VALUES).length} of ${VALUES.length}`,
      functionSteps: STEPS.filter((step) => step.functionRoute).length,
      functionConditions: CONDITIONS.filter((condition) => condition.functionRoute).length,
    };
    console.log(`Rules on Paper: ${JSON.stringify(counts)}`);
    expect(counts).toEqual({
      triggers: '32 of 69',
      steps: '63 of 70',
      conditions: '26 of 27',
      values: '14 of 17',
      functionSteps: 49,
      functionConditions: 18,
    });
  });

  it('says what every entry that cannot run needs, in plain words', () => {
    for (const entry of [...TRIGGERS, ...STEPS, ...CONDITIONS, ...VALUES]) {
      if (entry.paper === true) continue;
      expect(entry.paper.needs, entry.id).toMatch(/^[A-Z].* needs MSM's Fabric mod\.$/);
    }
  });

  it('runs every games trigger on Paper and keeps the 37 about project things on the mod', () => {
    for (const trigger of TRIGGERS.filter((entry) => entry.signal !== undefined)) {
      expect(trigger.paper, trigger.id).toBe(true);
    }
    const kept = TRIGGERS.filter((entry) => entry.paper !== true).map((entry) => entry.group);
    expect(kept).toHaveLength(37);
    expect(new Set(kept)).toEqual(
      new Set([
        'blocks',
        'containers',
        'machines',
        'portals',
        'items',
        'thrown',
        'mobs',
        'effects',
        'keys',
        'vehicles',
      ]),
    );
  });

  it('lets a command event hold exactly the actions of ADR 0144 D5', () => {
    expect(PAPER_COMMAND_EVENT_ACTIONS).toEqual(
      [
        'apply_effect',
        'damage',
        'explode',
        'give_item',
        'heal',
        'launch',
        'open_dialog',
        'play_sound',
        'run_function',
        'run_script',
        'set_block_state',
        'spawn_particle',
      ].sort(),
    );
  });
});

describe('ruleRoutes on Fabric: today unchanged', () => {
  it('has a target', () => {
    expect(target).toBeDefined();
  });

  for (const sample of SAMPLES) {
    it(`gives ${sample.name} the compiler's own route`, () => {
      const routes = routesOf(sample.rules, 'fabric', sample.counters ?? []);
      for (const route of routes) {
        expect(route.route, route.key).not.toBe('function');
        expect(route.route, route.key).toBe(
          compilerRoute(sample.rules, sample.counters ?? [], route.key),
        );
      }
    });
  }

  it('never takes the function route on Fabric, even for a hook that fits it', () => {
    const rules = [AREA_RULE([{ step: 'show_message', text: ['In!'] }])];
    expect(routesOf(rules, 'fabric').map((route) => route.route)).toEqual(['script']);
    expect(routesOf(rules, 'paper').map((route) => route.route)).toEqual(['function']);
    expect(routesOf(rules, 'vanilla').map((route) => route.route)).toEqual(['function']);
  });

  it('leaves the Fabric lowering of a function-shaped hook byte for byte as today', () => {
    const rules = [AREA_RULE([{ step: 'show_message', text: ['In!'] }])];
    const result = compileRuleBook(book(rules), PROJECT, target);
    expect(result.problems).toEqual([]);
    // Today's bridge: the rule is in the generated script, heard through the signal command.
    expect((result.script ?? []).join('\n')).toContain('msm.events.on("command"');
    expect(routesOf(rules, 'fabric')[0]?.route).toBe('script');
  });
});

describe('ruleRoutes on Paper and in vanilla exports (ADR 0144 D2)', () => {
  it('sends a hook to the function route only when every rule on it fits', () => {
    const fits = AREA_RULE([{ step: 'give_item', item: 'minecraft:diamond' }], 'a');
    const waits = AREA_RULE([{ seconds: 1, step: 'wait' }], 'b');
    expect(routesOf([fits], 'paper').map((route) => route.route)).toEqual(['function']);
    expect(routesOf([fits, waits], 'paper').map((route) => route.route)).toEqual([
      'script',
      'script',
    ]);
  });

  it('keeps readings in numbers, counters and looking places on the script', () => {
    const cases: Json[][] = [
      [{ amount: { value: 'player_level' }, step: 'hurt' }],
      [{ amount: 1, counter: 'clicks', scope: 'player', step: 'add_to_counter' }],
      [{ step: 'teleport', to: { place: 'player_looking' } }],
      [{ step: 'show_message', text: ['Level ', { value: 'player_level' }] }],
    ];
    for (const steps of cases) {
      expect(routesOf([AREA_RULE(steps)], 'paper')[0]?.route, JSON.stringify(steps)).toBe('script');
    }
  });

  it('takes scores and timers in texts, function conditions and nested steps', () => {
    const rule = AREA_RULE(
      [
        {
          conditions: [{ condition: 'is_day' }],
          do: [
            {
              step: 'show_message',
              text: [
                'Score ',
                { objective: 'demo:points', value: 'score' },
                ', left ',
                { timer: 'demo:round', value: 'timer_left' },
              ],
            },
          ],
          else: [{ step: 'teleport', to: { offset: [0, 5, 0], place: 'offset' } }],
          step: 'if',
        },
      ],
      'a',
      { conditions: [{ condition: 'player_sneaking' }], match: 'all' },
    );
    expect(routesOf([rule], 'vanilla')[0]?.route).toBe('function');
  });

  it('says why a rule cannot run on Paper: the trigger first, then the parts in catalogue order', () => {
    const [onBlock] = routesOf(
      [
        {
          do: [{ step: 'show_message', text: ['Hi'] }],
          key: 'a',
          when: { subject: 'demo:plain_block', trigger: 'block_used' },
        },
      ],
      'paper',
    );
    expect(onBlock).toMatchObject({
      paper: false,
      needs: "A rule about your own blocks needs MSM's Fabric mod.",
    });
    const [onMob] = routesOf(
      [
        {
          do: [
            { animation: 'wave', step: 'play_animation' },
            { hud: 'demo:mana', step: 'show_hud' },
          ],
          key: 'b',
          when: { subject: 'minecraft:cow', trigger: 'any_mob_used' },
        },
      ],
      'paper',
    );
    expect(onMob).toMatchObject({
      paper: false,
      route: 'script',
      sentence: expect.stringMatching(/^When a player uses /),
    });
    // `show_hud` comes before `play_animation` in the catalogue.
    expect(onMob?.needs).toBe("Showing something on the screen needs MSM's Fabric mod.");
    const [ownMob] = routesOf(
      [
        {
          do: [{ step: 'show_message', text: ['Hi'] }],
          key: 'c',
          when: { subject: 'demo:guard', trigger: 'any_mob_used' },
        },
      ],
      'paper',
    );
    expect(ownMob?.needs).toBe("A rule about your own mobs needs MSM's Fabric mod.");
  });

  it("runs a project command's plain event on Paper", () => {
    const [route] = routesOf(
      [
        {
          do: [{ amount: 2, step: 'heal' }],
          key: 'a',
          when: { subject: 'demo:hello', trigger: 'command_used' },
        },
      ],
      'paper',
    );
    expect(route).toMatchObject({ paper: true, route: 'event' });
    expect(route?.needs).toBeUndefined();
  });

  it('lists only enabled rules, by book', () => {
    const rules = [
      AREA_RULE([{ step: 'show_message', text: ['In!'] }], 'on'),
      { ...AREA_RULE([], 'off'), enabled: false },
    ];
    const result = ruleRoutes([book(rules)], PROJECT, target, 'paper');
    expect(result.rules.map((route) => route.key)).toEqual(['on']);
    expect([...result.byBook.keys()]).toEqual(['demo:rules']);
  });
});
