/**
 * The 26.3 Java project generator: the shared generator (`@msm/target-java-project`, ADR 0157 D1)
 * with this target's seams. Loaded only by `target.ts`'s `loadJavaProject` (ADR 0126 D2).
 *
 * @packageDocumentation
 */

import { makeJavaProjectGenerator } from '@msm/target-java-project';
import { seams } from './seams';

export const javaProjectGenerator = makeJavaProjectGenerator(seams);
