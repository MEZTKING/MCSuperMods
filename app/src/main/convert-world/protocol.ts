/**
 * The messages between main and Convert a world's jobs process (B1145): one job at a time,
 * each with a number, and every answer names its job. The jobs are the heavy reads (a world's
 * counts, the report over the measured tables, the block rows of a property the format lacks)
 * and the `.mcworld` unpacking and packing. Plain data only: what crosses is structured-cloned.
 * The facts a job reads come with it from main ({@link JobFacts}): the process never loads the
 * targets, so its bundle holds only the readers (the targets' facts and the Java project
 * generator would otherwise be bundled a second time for it).
 *
 * @packageDocumentation
 */

import type {
  BlockMappingRow,
  ChunkPosition,
  ConversionReportInput,
  ReportSummary,
  WorldCounts,
} from '@msm/interop';
import type { BedrockBlockTables, BuildingSaveFacts, ConversionFacts } from '@msm/plugin-api';

/** A target's conversion facts as plain data: the measured tables travel beside them. */
export type PlainConversionFacts = Omit<ConversionFacts, 'bedrock'> & {
  bedrock: Omit<ConversionFacts['bedrock'], 'loadBlockTables' | 'loadItemTables'>;
};

/** What a job knows of one target, sent from main with the job. */
export interface JobFacts {
  targetId: string;
  conversion: PlainConversionFacts;
  /** The target's measured Bedrock block tables, or `null` when they could not be read. */
  tables: BedrockBlockTables | null;
  /** The save layout (the building facts' `save`); needed to count a Java world. */
  save: BuildingSaveFacts | null;
}

/** A job the process does. */
export type ConvertJobRequest =
  | { type: 'ping' }
  | {
      /** Counts a world (A6). */
      type: 'count';
      /** The world folder: one that holds `level.dat`. */
      world: string;
      edition: 'java' | 'bedrock';
      /** The target whose facts read it. */
      facts: JobFacts;
      /** Count blocks, biomes and block entities at these chunks only (the other side's sample). */
      positions?: ChunkPosition[];
      /** Sample a world past the facts' every-chunk limit by itself. */
      sample?: boolean;
    }
  | {
      /**
       * The mapping rows that drop the properties the converter's Java format lacks from the
       * blocks the world holds (a newer target's jukebox), from both targets' measured tables.
       */
      type: 'droppedProperties';
      facts: JobFacts;
      /** The target whose Java the converter writes. */
      format: JobFacts;
      blocks: string[];
    }
  | {
      /** The report (D6) over the target's facts and tables. */
      type: 'report';
      facts: JobFacts;
      input: Omit<ConversionReportInput, 'facts'>;
    }
  | {
      /** Unpacks a `.mcworld` file into a new, empty folder. */
      type: 'unpack';
      file: string;
      into: string;
    }
  | {
      /** Packs a world folder as a new `.mcworld` file. */
      type: 'pack';
      folder: string;
      out: string;
      levelName: string;
    };

/** What each job answers. */
export interface ConvertJobResults {
  ping: { pid: number; heapLimitMb: number | null };
  count: { counts: WorldCounts; positions: ChunkPosition[] | null };
  droppedProperties: { rows: BlockMappingRow[] };
  report: { text: string; summary: ReportSummary };
  unpack: { totalBytes: number; files: number };
  pack: { bytes: number };
}

/** A job's answer type. */
export type ConvertJobResult<T extends ConvertJobRequest['type']> = ConvertJobResults[T];

/** How far a job is: `done` of `total` (bytes, chunks or files), `total` `null` when unknown. */
export interface ConvertJobProgress {
  done: number;
  total: number | null;
}

/** Main to the process. */
export type ToJobs =
  | { kind: 'job'; job: number; request: ConvertJobRequest }
  | { kind: 'cancel'; job: number };

/** The process to main. */
export type FromJobs =
  | { kind: 'progress'; job: number; progress: ConvertJobProgress }
  | { kind: 'done'; job: number; result: unknown }
  | { kind: 'failed'; job: number; message: string; cancelled: boolean };
