/**
 * `@msm/target-mc-1.21.11`: Minecraft Java 1.21.11 version facts and vendored data locations.
 */

import { target } from './target';

// The pack history (ADR 0151 D15, plugin API 1.50.0): the same way, in every bundle, as the
// window maps a brought-in pack.
Object.defineProperty(target, 'loadPackHistory', {
  value: () => import('./pack-history').then((module) => module.loadPackHistory()),
});

// The NeoForge facts (ADR 0159 D1, plugin API 1.55.0; B1417): the same way, in every bundle, as the
// window's NeoForge instances read them; `target.neoforge` holds only their channel.
Object.defineProperty(target, 'loadNeoForgeFacts', {
  value: () => import('./neoforge-facts').then((module) => module.loadNeoForgeFacts()),
});

export { identity } from './identity';
export { target } from './target';
export { vendored } from './vendored';
export default target;
