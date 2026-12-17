/**
 * Every sentence the template model says (ADR 0161 D3, D4; B1458), in one place for the screens
 * of B1459 to B1461 and for search's words (B1463). Plain British English, no ids where a name
 * will do.
 *
 * @packageDocumentation
 */

import type { TemplateEdition } from '@msm/core/template';

/** Fixed words. */
export const TEMPLATE_WORDS = Object.freeze({
  java: 'Java',
  javaAndBedrock: 'Java and Bedrock',
  noMod: 'Open a mod first.',
  noNamespace: 'Your mod has no namespace of its own to add the template to.',
});

/** **Works on**: "Java" or "Java and Bedrock". */
export const editionsWords = (editions: readonly TemplateEdition[]): string =>
  editions.includes('bedrock') ? TEMPLATE_WORDS.javaAndBedrock : TEMPLATE_WORDS.java;

/** The card's line for a template Bedrock leaves things out of. */
export const bedrockLeftOutWords = (leftOut: number, total: number): string =>
  `On Bedrock, ${leftOut} of its ${total} things are left out.`;

/** The Save dialog's tick for a project thing a chosen one needs. */
export const neededWords = (userKind: string, neededName: string): string =>
  `The ${userKind} uses ${neededName}, which is not in the template: include it?`;

/** The Save dialog's tick for a project thing that uses a chosen one. */
export const usesWords = (kind: string, name: string, usedName: string): string =>
  `The ${kind} ${name} uses ${usedName}, which is in the template: include it too?`;

/** A save refused because a name the template uses would not be found in another mod. */
export const brokenReferenceWords = (name: string, id: string): string =>
  `${name} refers to ${id}, which would not be found once the template is added to another mod.`;

/** A save refused because a thing does not work on one of the mod's versions. */
export const doesNotWorkWords = (name: string, mcVersion: string, why: string): string =>
  `${name} does not work on Minecraft ${mcVersion}: ${why}`;

/** A template that cannot be made or read, with core's reason. */
export const formatWords = (message: string): string => `The template cannot be used: ${message}`;

/** Why a thing of a template is not added to the mod (the four fit steps, ADR 0161 D4). */
export const LEFT_OUT_WORDS = Object.freeze({
  kind: (name: string): string =>
    `${name} is not added: it needs a plugin this copy of MCSuperMods does not have.`,
  target: (name: string, mcVersion: string): string =>
    `${name} is not added: it was not made for Minecraft ${mcVersion}.`,
  folder: (name: string, mcVersion: string): string =>
    `${name} is not added: Minecraft ${mcVersion} does not have it; it is new in a later version.`,
  lowering: (name: string, mcVersion: string): string =>
    `${name} is not added: it does not work on Minecraft ${mcVersion}.`,
});

/** A thing of the template renamed because the mod already has one of its name. */
export const renamedWords = (name: string, to: string): string =>
  `${name} is called ${to} in your mod, which already had a thing of its name.`;

/** The undo label of adding a template. */
export const addTemplateLabel = (title: string): string => `Add ${title}`;

/** The label of the point made before it (ADR 0153 D3). */
export const addTemplatePointLabel = (title: string): string => `Before adding ${title}`;
