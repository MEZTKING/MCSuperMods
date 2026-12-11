/**
 * The facts main sends with each job (B1145): a target's conversion facts as plain data, its
 * measured Bedrock block tables and its save layout, read once a target and kept. The jobs
 * process never loads the targets itself (see `./protocol.ts`).
 *
 * @packageDocumentation
 */

import type { JobFacts } from './protocol';
import type { RouteTarget } from './routes';

/** Reads a target's {@link JobFacts}; the tables or save layout are `null` when unreadable. */
export async function readJobFacts(target: RouteTarget): Promise<JobFacts> {
  const { loadBlockTables, loadItemTables: _items, ...bedrock } = target.facts.bedrock;
  const [tables, save] = await Promise.all([
    loadBlockTables().catch(() => null),
    target.save === undefined ? Promise.resolve(null) : target.save().catch(() => null),
  ]);
  return {
    targetId: target.id,
    conversion: { ...target.facts, bedrock },
    tables,
    save,
  };
}

/** {@link readJobFacts}, once a target. */
export function jobFactsCache(): (target: RouteTarget) => Promise<JobFacts> {
  const known = new Map<string, Promise<JobFacts>>();
  return (target) => {
    let facts = known.get(target.id);
    if (facts === undefined) {
      facts = readJobFacts(target);
      known.set(target.id, facts);
    }
    return facts;
  };
}
