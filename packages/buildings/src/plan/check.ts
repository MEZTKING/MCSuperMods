/**
 * The building plan's checker (ADR 0145 D6, A13): reads {@link ./schema}'s plain data, so it
 * refuses what the JSON Schema refuses (an unknown field among it), and then the few rules a
 * schema cannot say. It never throws; what is wrong comes back as sentences with their place,
 * fit to be sent back to the AI helper or shown in the plan editor.
 */
import type { Problem } from '@msm/plugin-api';
import { BUILDING_LIMITS } from '../model/limits';
import {
  BUILDING_PLAN_PROPOSAL_SCHEMA,
  BUILDING_PLAN_SCHEMA,
  type PlanSchemaNode,
  type PlanSchemaObject,
} from './schema';
import type { BuildingPlan, BuildingPlanProposal, PlanFootprint, PlanMass } from './types';

/** One thing wrong with a plan. */
export interface PlanIssue {
  /** Where: `masses[0].roof.pitch`; empty for the plan itself. */
  path: string;
  /** What, as a sentence in plain words. */
  message: string;
}

/** A checked plan, or what is wrong with it. */
export type PlanCheck<T> = { ok: true; value: T } | { ok: false; issues: PlanIssue[] };

/** The code of a plan that does not pass the check. */
export const PLAN_PROBLEM_CODE = 'buildings.plan-invalid';

/** The most issues one check answers. */
export const MAX_PLAN_ISSUES = 20;

const NOT_SET = Symbol('not set');

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const join = (path: string, key: string): string => (path === '' ? key : `${path}.${key}`);

const PATTERNS = new Map<string, RegExp>();
function matches(pattern: string, text: string): boolean {
  let compiled = PATTERNS.get(pattern);
  if (compiled === undefined) {
    compiled = new RegExp(pattern);
    PATTERNS.set(pattern, compiled);
  }
  return compiled.test(text);
}

function nounOf(node: PlanSchemaNode): string {
  if ('anyOf' in node) return node.anyOf.map(nounOf).join(' or ');
  switch (node.type) {
    case 'object':
      return 'an object';
    case 'integer':
      return 'a whole number';
    case 'string':
      return node.enum === undefined ? 'text' : `one of ${node.enum.join(', ')}`;
    case 'boolean':
      return 'true or false';
    case 'array':
      return 'a list';
  }
}

function sameJsonType(node: PlanSchemaNode, value: unknown): boolean {
  if ('anyOf' in node) return node.anyOf.some((variant) => sameJsonType(variant, value));
  switch (node.type) {
    case 'object':
      return isRecord(value);
    case 'integer':
      return typeof value === 'number';
    case 'string':
      return typeof value === 'string';
    case 'boolean':
      return typeof value === 'boolean';
    case 'array':
      return Array.isArray(value);
  }
}

/** The property every form of an `anyOf` fixes to one word, when there is one. */
function discriminatorOf(variants: readonly PlanSchemaNode[]): string | undefined {
  const first = variants[0];
  if (first === undefined || 'anyOf' in first || first.type !== 'object') return undefined;
  for (const key of Object.keys(first.properties)) {
    const every = variants.every((variant) => {
      if ('anyOf' in variant || variant.type !== 'object') return false;
      const property = variant.properties[key];
      return (
        property !== undefined &&
        !('anyOf' in property) &&
        property.type === 'string' &&
        property.const !== undefined
      );
    });
    if (every) return key;
  }
  return undefined;
}

/**
 * Checks a value against a node and answers a clean copy of it (members in the schema's order,
 * members that are `undefined` left out), or {@link NOT_SET} when something was wrong.
 */
function checkNode(
  node: PlanSchemaNode,
  value: unknown,
  path: string,
  issues: PlanIssue[],
): unknown {
  const fail = (message: string, at: string = path): typeof NOT_SET => {
    if (issues.length < MAX_PLAN_ISSUES) issues.push({ path: at, message });
    return NOT_SET;
  };
  if ('anyOf' in node) {
    const key = discriminatorOf(node.anyOf);
    if (key !== undefined) {
      if (!isRecord(value)) return fail('Must be an object.');
      const words = node.anyOf.map(
        (variant) => ((variant as PlanSchemaObject).properties[key] as { const: string }).const,
      );
      const at = words.indexOf(value[key] as string);
      if (at < 0) return fail(`Must be one of ${words.join(', ')}.`, join(path, key));
      return checkNode(node.anyOf[at] as PlanSchemaNode, value, path, issues);
    }
    const variant = node.anyOf.find((candidate) => sameJsonType(candidate, value));
    if (variant === undefined) return fail(`Must be ${nounOf(node)}.`);
    return checkNode(variant, value, path, issues);
  }
  switch (node.type) {
    case 'object': {
      if (!isRecord(value)) return fail('Must be an object.');
      let good = true;
      for (const key of Object.keys(value)) {
        if (value[key] !== undefined && !Object.hasOwn(node.properties, key)) {
          fail(`Unknown field "${key}".`, join(path, key));
          good = false;
        }
      }
      const out: Record<string, unknown> = {};
      let set = 0;
      for (const [key, child] of Object.entries(node.properties)) {
        const member = Object.hasOwn(value, key) ? value[key] : undefined;
        if (member === undefined) {
          if (node.required.includes(key)) {
            fail('Missing.', join(path, key));
            good = false;
          }
          continue;
        }
        set += 1;
        const checked = checkNode(child, member, join(path, key), issues);
        if (checked === NOT_SET) good = false;
        else out[key] = checked;
      }
      const names = Object.keys(node.properties);
      if (node.maxProperties !== undefined && set > node.maxProperties) {
        fail(`Give ${names.map((name) => `a ${name}`).join(' or ')}, not both.`);
        good = false;
      } else if (node.minProperties !== undefined && set < node.minProperties) {
        fail(`Give ${names.map((name) => `a ${name}`).join(' or ')}.`);
        good = false;
      }
      return good ? out : NOT_SET;
    }
    case 'integer': {
      if (typeof value !== 'number' || !Number.isInteger(value)) {
        return fail('Must be a whole number.');
      }
      if (node.const !== undefined && value !== node.const) return fail(`Must be ${node.const}.`);
      const low = node.minimum ?? Number.NEGATIVE_INFINITY;
      const high = node.maximum ?? Number.POSITIVE_INFINITY;
      if (value < low || value > high) {
        return fail(`Must be a whole number from ${low} to ${high}.`);
      }
      return value;
    }
    case 'string': {
      if (typeof value !== 'string') return fail('Must be text.');
      if (node.const !== undefined && value !== node.const) return fail(`Must be ${node.const}.`);
      if (node.enum !== undefined && !node.enum.includes(value)) {
        return fail(`Must be one of ${node.enum.join(', ')}.`);
      }
      if (node.minLength !== undefined && value.length < node.minLength) {
        return fail(
          node.minLength === 1
            ? 'Must not be empty.'
            : `Must be at least ${node.minLength} characters.`,
        );
      }
      if (node.maxLength !== undefined && value.length > node.maxLength) {
        return fail(`Must be at most ${node.maxLength} characters.`);
      }
      if (node.pattern !== undefined && !matches(node.pattern, value)) {
        return fail(
          path.endsWith('colour')
            ? 'Must be a colour as #rrggbb in lower case, such as #a2834f.'
            : path.endsWith('block')
              ? 'Must be a block id, such as minecraft:stone_bricks.'
              : `Must match ${node.pattern}.`,
        );
      }
      return value;
    }
    case 'boolean':
      return typeof value === 'boolean' ? value : fail('Must be true or false.');
    case 'array': {
      if (!Array.isArray(value)) return fail('Must be a list.');
      const least = node.minItems ?? 0;
      const most = node.maxItems ?? Number.POSITIVE_INFINITY;
      if (value.length < least || value.length > most) {
        return fail(
          least === most
            ? `Must have ${least} entries.`
            : least === 0
              ? `Must have at most ${most} entries.`
              : `Must have from ${least} to ${most} entries.`,
        );
      }
      const out: unknown[] = [];
      let good = true;
      for (let index = 0; index < value.length; index += 1) {
        const checked = checkNode(node.items, value[index], `${path}[${index}]`, issues);
        if (checked === NOT_SET) good = false;
        else out.push(checked);
      }
      return good ? out : NOT_SET;
    }
  }
}

/** The width and depth of the box an outline lies in, counted from its own corner. */
export function footprintBox(footprint: PlanFootprint): [number, number] {
  switch (footprint.shape) {
    case 'circle':
      return [footprint.diameter, footprint.diameter];
    case 'polygon': {
      let width = 0;
      let depth = 0;
      for (const [x, z] of footprint.corners) {
        width = Math.max(width, x);
        depth = Math.max(depth, z);
      }
      return [width, depth];
    }
    default:
      return [footprint.width, footprint.depth];
  }
}

/** The rules a schema cannot say, on a plan that passed it. */
function checkMass(mass: PlanMass, path: string, issues: PlanIssue[]): void {
  const fail = (at: string, message: string): void => {
    if (issues.length < MAX_PLAN_ISSUES) issues.push({ path: join(path, at), message });
  };
  const f = mass.footprint;
  switch (f.shape) {
    case 'l':
      if (f.cutWidth >= f.width) fail('footprint.cutWidth', 'Must be less than the width.');
      if (f.cutDepth >= f.depth) fail('footprint.cutDepth', 'Must be less than the depth.');
      break;
    case 't':
      if (f.barDepth >= f.depth) fail('footprint.barDepth', 'Must be less than the depth.');
      if (f.stemWidth >= f.width) fail('footprint.stemWidth', 'Must be less than the width.');
      break;
    case 'u':
      if (f.courtWidth > f.width - 2) {
        fail('footprint.courtWidth', 'Must leave a wing of at least 1 block on each side.');
      }
      if (f.courtDepth >= f.depth) fail('footprint.courtDepth', 'Must be less than the depth.');
      break;
    case 'polygon': {
      let twice = 0;
      for (let i = 0; i < f.corners.length; i += 1) {
        const [ax, az] = f.corners[i] as [number, number];
        const [bx, bz] = f.corners[(i + 1) % f.corners.length] as [number, number];
        twice += ax * bz - bx * az;
      }
      if (Math.abs(twice) < 2) fail('footprint.corners', 'The corners enclose no blocks.');
      break;
    }
    default:
      break;
  }
  const [width, depth] = footprintBox(f);
  (mass.extras?.chimneys ?? []).forEach((chimney, index) => {
    if (chimney.x >= width || chimney.z >= depth) {
      fail(
        `extras.chimneys[${index}]`,
        `The chimney is outside the outline, which is ${width} by ${depth} blocks.`,
      );
    }
  });
  const top =
    (mass.at?.y ?? 0) + (mass.extras?.porch?.steps ?? 0) + mass.floors * (mass.floorHeight ?? 4);
  const most = BUILDING_LIMITS.size[1];
  if (top > most) {
    fail(
      'floors',
      `This part's walls end ${top} blocks up. A building can be at most ${most} blocks tall: use fewer floors or a lower floor height.`,
    );
  }
}

function check<T>(
  schema: PlanSchemaObject,
  value: unknown,
  planOf: (checked: T) => BuildingPlan,
  planPath: string,
): PlanCheck<T> {
  const issues: PlanIssue[] = [];
  const checked = checkNode(schema, value, '', issues);
  if (checked === NOT_SET || issues.length > 0) return { ok: false, issues };
  const plan = planOf(checked as T);
  plan.masses.forEach((mass, index) => {
    checkMass(mass, join(planPath, `masses[${index}]`), issues);
  });
  return issues.length > 0 ? { ok: false, issues } : { ok: true, value: checked as T };
}

/**
 * Checks a building plan: the schema (an unknown field, a number out of range and a material with
 * both a colour and a block are refused) and the rules it cannot say (a cut as large as its
 * outline, a chimney outside it, walls past the tallest building).
 *
 * @param value - Anything: the AI helper's tool input, a project's `source.plan`, the editor's.
 * @returns The plan as a clean copy (members in the schema's order), or every issue found, at most
 *   {@link MAX_PLAN_ISSUES}.
 */
export function checkBuildingPlan(value: unknown): PlanCheck<BuildingPlan> {
  return check<BuildingPlan>(BUILDING_PLAN_SCHEMA, value, (plan) => plan, '');
}

/**
 * Checks what `propose_building_plan` was given: `{ plan, note }`.
 *
 * @param value - The tool's input.
 */
export function checkBuildingPlanProposal(value: unknown): PlanCheck<BuildingPlanProposal> {
  return check<BuildingPlanProposal>(
    BUILDING_PLAN_PROPOSAL_SCHEMA,
    value,
    (proposal) => proposal.plan,
    'plan',
  );
}

/** A check's issues as problems (code {@link PLAN_PROBLEM_CODE}). */
export function planProblems(issues: readonly PlanIssue[]): Problem[] {
  return issues.map((issue) => ({
    severity: 'error',
    code: PLAN_PROBLEM_CODE,
    message: issue.path === '' ? issue.message : `${issue.path}: ${issue.message}`,
  }));
}
