/**
 * The plugin's search data (ADR 0124 D5, D13; ADR 0160 D9): plain words for its two kinds and
 * two templates, loaded lazily through `searchData()`. Every line is data; `test/search.test.ts`
 * checks it with `validateSearchContributions`.
 */

import type { PluginSearchData } from '@msm/plugin-api';

export const SEARCH: PluginSearchData = {
  vocabulary: {
    words: [
      {
        idea: 'bedrock only',
        same: ['only on bedrock', 'bedrock extras', 'bedrock components'],
        near: ['pocket edition', 'phone version', 'console version'],
      },
      {
        idea: 'behaviour pack file',
        same: ['behavior pack file', 'bedrock file', 'add-on file'],
        near: ['trade table', 'trading', 'feature rules', 'animation controller'],
      },
    ],
  },
  keywords: {
    'msm:bedrock_extras': [
      'bedrock only',
      'bedrock components',
      'extra components',
      'bedrock settings',
    ],
    'msm:bedrock_file': [
      'bedrock file',
      'behaviour pack file',
      'resource pack file',
      'add-on file',
    ],
    msm_bedrock_extras: ['bedrock only settings', 'components for bedrock', 'bedrock extras'],
    msm_bedrock_file: ['trade table', 'bedrock file of my own', 'behaviour pack file'],
  },
};
