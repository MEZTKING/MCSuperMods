export type {
  Asset,
  Element,
  ElementCreatorMeta,
  ElementMeta,
  Json,
  JsonObject,
  Namespace,
  Problem,
  Project,
  ResourceLocation,
} from '@msm/plugin-api';
export type { ElementRef, IdSpacesLookup } from './element-ref';
export {
  AmbiguousElementError,
  clashes,
  compareElements,
  elementKey,
  idSpacesOf,
  refsClash,
  sharedIds,
  spacesMeet,
  WHOLE_PROJECT_SPACE,
} from './element-ref';
export {
  createElement,
  createEmptyProject,
  ELEMENT_FORMAT_VERSION,
  findElement,
  PROJECT_FORMAT_VERSION,
} from './project';
export {
  InvalidResourceLocationError,
  isResourceLocation,
  isValidNamespace,
  parseResourceLocation,
} from './resource-location';
