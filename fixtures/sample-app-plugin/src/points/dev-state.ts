/**
 * Dev mode's state handover (`devState`, plugin API 1.32.0; not an app point): while the plugin
 * is loaded with **Load a plugin I am building…**, each save restarts it, and the app hands what
 * `save` returns in the old worker to `restore` in the new one. Here: the ideas fetched so far.
 */
import type { DevStateContribution } from '@msm/plugin-api';
import { ideas } from './commands';

export const devState: DevStateContribution = {
  save: () => [...ideas],
  restore: (value) => {
    if (!Array.isArray(value)) return;
    ideas.splice(
      0,
      ideas.length,
      ...value.filter((idea): idea is string => typeof idea === 'string'),
    );
  },
};
