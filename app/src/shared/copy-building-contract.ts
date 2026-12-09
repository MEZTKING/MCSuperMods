/**
 * The zod half of Copy a building's IPC contract (ADR 0145 D10; B1123): what main checks of a
 * `copyBuilding:*` request before its handler sees it, and the shape of every answer. The types
 * are `./copy-building.ts`'s; each schema here is checked against them when it is put into
 * `ipcContract`.
 *
 * Every request is bounded: a file the window hands over, a model with its other files, the
 * pieces of a project building and a data pack each have a largest size, and every list a
 * longest length. A typed array is checked by its class and its length only, never walked.
 *
 * @packageDocumentation
 */

import { z } from 'zod';
import {
  COPY_BUILDING_GIVEN_FILE_MAX_BYTES,
  COPY_BUILDING_HEIGHTS_MAX_RADIUS,
  COPY_BUILDING_LIST_MAX,
  COPY_BUILDING_MESSAGE_MAX_BYTES,
  COPY_BUILDING_MODEL_FILES_MAX,
  COPY_BUILDING_PACK_MAX_BYTES,
  COPY_BUILDING_PIECES_MAX,
  COPY_BUILDING_WORLDS_MAX,
  type CopyBuildingBlockColoursAnswer,
  type CopyBuildingBlockColoursRequest,
  type CopyBuildingBuildPlanRequest,
  type CopyBuildingCancelRequest,
  type CopyBuildingExportMcstructureAnswer,
  type CopyBuildingExportMcstructureRequest,
  type CopyBuildingInstallAnswer,
  type CopyBuildingInstallRequest,
  type CopyBuildingListWorldsAnswer,
  type CopyBuildingListWorldsRequest,
  type CopyBuildingMakePiecesAnswer,
  type CopyBuildingMakePiecesRequest,
  type CopyBuildingMeshAnswer,
  type CopyBuildingMeshRequest,
  type CopyBuildingPlaceAnswer,
  type CopyBuildingPlaceRequest,
  type CopyBuildingReadFileRequest,
  type CopyBuildingReadHeightsAnswer,
  type CopyBuildingReadHeightsRequest,
  type CopyBuildingReadWorldBoxAnswer,
  type CopyBuildingReadWorldBoxRequest,
  type CopyBuildingSourceAnswer,
  type CopyBuildingTakeBackOutAnswer,
  type CopyBuildingTakeBackOutRequest,
  type CopyBuildingVoxeliseAnswer,
  type CopyBuildingVoxeliseRequest,
} from './copy-building';

/** The most bytes of piece contents one `mesh` or `placeInSave` call carries. */
export const COPY_BUILDING_PIECES_DATA_MAX_BYTES = 64 * 1024 * 1024;
/** The most characters a plan, a source or a project's block list is as JSON. */
export const COPY_BUILDING_JSON_MAX_LENGTH = 4 * 1024 * 1024;
/** Block X and Z a spot or a corner may name (the world border's reach). */
const COORDINATE_MAX = 30_000_000;

/**
 * A schema whose outward type is the hand-written interface `T`: the value is checked by
 * `inner` and handed on as it came. `inner` is strict where the shape is the window's to send,
 * so nothing unknown passes.
 */
function typed<T>(inner: z.ZodType): z.ZodType<T, T> {
  return z.custom<T>().superRefine((value, context) => {
    const result = inner.safeParse(value);
    if (result.success) return;
    for (const issue of result.error.issues) {
      context.addIssue({ code: 'custom', message: issue.message, path: [...issue.path] });
    }
  }) as z.ZodType<T, T>;
}

const u8 = z.custom<Uint8Array>((value) => value instanceof Uint8Array, {
  message: 'Expected a Uint8Array',
});
const i16 = z.custom<Int16Array>((value) => value instanceof Int16Array, {
  message: 'Expected an Int16Array',
});
const bytesUpTo = (max: number) =>
  u8.refine((value) => value.byteLength <= max, { message: `At most ${max} bytes` });

/** Whether a value is at most `max` characters as JSON (a bound on what main will walk). */
const jsonUpTo = (max: number) => (value: unknown) => {
  try {
    return (JSON.stringify(value)?.length ?? 0) <= max;
  } catch {
    return false;
  }
};

const session = z.string().regex(/^[A-Za-z0-9_.:-]{1,64}$/);
const targetId = z.string().min(1).max(128);
const whole = z.number().int().min(-COORDINATE_MAX).max(COORDINATE_MAX);
const count = z.number().int().min(0);
const vec3 = z.tuple([whole, whole, whole]);
/** A world id: `<game folder id>/<world folder>` or `folder:<n>/<world folder>`. */
const worldId = z
  .string()
  .min(3)
  .max(600)
  .regex(/^[A-Za-z0-9_.:-]+\/[^/\\\0:]+$/)
  .refine((value) => !value.endsWith('/.') && !value.endsWith('/..'), {
    message: 'Not a world id',
  });
const dimension = z
  .string()
  .max(256)
  .regex(/^[a-z0-9_.-]+:[a-z0-9_./-]+$/);
const resourceId = z
  .string()
  .max(256)
  .regex(/^[a-z0-9_.-]+:[a-z0-9_./-]+$/);
/** A file's own name: one path segment. */
const fileName = z
  .string()
  .min(1)
  .max(255)
  .regex(/^[^/\\\0]+$/)
  .refine((value) => value !== '.' && value !== '..', { message: 'Not a file name' });
/** A file a model names beside it: a relative path, never upwards. */
const besideName = z
  .string()
  .min(1)
  .max(1024)
  .refine((value) => !value.includes('\0'), { message: 'Not a file name' });
const quarterTurns = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]);

const context = z
  .object({
    blockStates: z
      .record(
        z.string().min(1).max(256),
        z.tuple([
          z.record(z.string().max(64), z.array(z.string().max(64)).max(64)),
          z.record(z.string().max(64), z.string().max(64)),
        ]),
      )
      .optional(),
    fullBlocks: z.array(z.string().min(1).max(256)).max(100_000).optional(),
  })
  .strict()
  .refine(jsonUpTo(COPY_BUILDING_JSON_MAX_LENGTH), { message: 'Too many blocks' });

const review = z
  .object({
    choices: z
      .record(z.string().min(1).max(512), z.string().min(1).max(512))
      .refine((value) => Object.keys(value).length <= COPY_BUILDING_LIST_MAX, {
        message: 'Too many choices',
      })
      .optional(),
    turns: quarterTurns.optional(),
    mirror: z.enum(['left_right', 'front_back']).optional(),
    trim: z.boolean().optional(),
  })
  .strict();

const problem = z.looseObject({
  severity: z.enum(['error', 'warning', 'info']),
  code: z.string().min(1).max(256),
  message: z.string().max(8192),
});
const problems = z.array(problem).max(10_000);

const source = z
  .looseObject({ type: z.enum(['file', 'world', 'model', 'plan']) })
  .refine(jsonUpTo(COPY_BUILDING_JSON_MAX_LENGTH), { message: 'Too large' });

const voxelSettings = z
  .object({
    size: z.number().int().min(1).max(1024).optional(),
    up: z.string().max(16).optional(),
    fill: z.enum(['hollow', 'solid']).optional(),
    blocks: z
      .union([z.string().max(64), z.array(z.string().min(1).max(256)).max(COPY_BUILDING_LIST_MAX)])
      .optional(),
  })
  .strict();

const pieceInput = z
  .object({
    key: z.string().min(1).max(256),
    offset: vec3,
    data: u8.optional(),
  })
  .strict();
const piecesSubject = z
  .object({
    type: z.literal('pieces'),
    size: vec3,
    pieces: z
      .array(pieceInput)
      .min(1)
      .max(COPY_BUILDING_PIECES_MAX)
      .refine(
        (list) =>
          list.reduce((total, piece) => total + (piece.data?.byteLength ?? 0), 0) <=
          COPY_BUILDING_PIECES_DATA_MAX_BYTES,
        { message: 'Too many bytes of pieces in one call' },
      ),
  })
  .strict();
const copySubject = z
  .object({ type: z.literal('copy'), copy: z.string().min(1).max(64), review: review.optional() })
  .strict();
const subject = z.union([copySubject, piecesSubject]);

const copyInfo = z
  .object({
    id: z.string().min(1).max(64),
    name: z.string().max(4096),
    source,
    size: vec3,
    origin: vec3,
    stats: z
      .object({
        size: vec3,
        blocks: count,
        pieces: count,
        states: count,
        blockEntities: count,
        entities: count,
        byBlock: z
          .array(z.object({ block: z.string(), count }).strict())
          .max(COPY_BUILDING_LIST_MAX),
      })
      .strict(),
    replaced: z
      .array(
        z.object({ from: z.string(), to: z.string(), count, why: z.string().max(64) }).strict(),
      )
      .max(COPY_BUILDING_LIST_MAX),
    droppedBlockEntities: count,
    dataVersion: z.number().int().nullable(),
    problems,
  })
  .strict();

const refusedSource = z
  .object({ ok: z.literal(false), cancelled: z.literal(true).optional(), problems })
  .strict();
const refusedPlain = z.object({ ok: z.literal(false), problems }).strict();
const sourceAnswer = z.union([
  z.object({ ok: z.literal(true), copy: copyInfo }).strict(),
  refusedSource,
]);

const world = z
  .object({
    id: worldId,
    name: z.string().max(1024),
    folder: fileName,
    gameFolder: z
      .object({ id: z.string().min(1).max(300), name: z.string().max(1024) })
      .strict()
      .nullable(),
    lastPlayed: z.string().max(64).nullable(),
    versionName: z.string().max(256).nullable(),
    dataVersion: z.number().int().nullable(),
    readable: z.boolean(),
  })
  .strict();
const placedName = z.string().regex(/^placed-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}(?:-\d{1,4})?$/);
const where = z.object({ dimension, pos: vec3 }).strict().nullable();
const worldDetail = world
  .extend({
    dimensions: z.array(dimension).max(256),
    player: where,
    spawn: where,
    open: z.enum(['open', 'closed', 'unknown']),
    placed: z
      .array(
        z
          .object({
            name: placedName,
            building: z.string().max(1024),
            dimension,
            at: vec3,
            size: vec3,
            placedAt: z.string().max(64),
            backup: fileName,
          })
          .strict(),
      )
      .max(100),
  })
  .strict();

const worldReport = z
  .object({
    origin: vec3,
    chunks: z.object({ read: count, missing: count, notFull: count }).strict(),
    entitiesLeft: count,
    dataVersions: z
      .object({ oldest: z.number().int(), newest: z.number().int() })
      .strict()
      .nullable(),
  })
  .strict();

const chunkState = z.enum([
  'ok',
  'missing',
  'not_full',
  'old_version',
  'newer_version',
  'unreadable',
]);

const backupRef = z
  .object({
    path: z.string().min(1).max(4096),
    fileName,
    location: fileName,
    worldDir: fileName,
  })
  .strict();

const placeRefusal = z
  .object({
    ok: z.literal(false),
    reason: z.enum([
      'open',
      'cannot_tell',
      'chunks',
      'other_data_version',
      'too_large',
      'unknown_world',
      'backup_failed',
      'failed',
    ]),
    message: z.string().max(8192),
    chunks: z
      .array(
        z
          .object({
            x: z.number().int(),
            z: z.number().int(),
            reason: z.enum([
              'missing',
              'not_full',
              'old_version',
              'newer_version',
              'unreadable',
              'outside_height',
            ]),
          })
          .strict(),
      )
      .max(1024)
      .optional(),
  })
  .strict();

const meshPiece = z
  .object({
    index: count,
    offset: vec3,
    size: vec3,
    quads: count,
    positions: i16,
    colours: u8,
  })
  .strict()
  .refine(
    (piece) =>
      piece.positions.length === piece.quads * 12 && piece.colours.length === piece.quads * 16,
    { message: 'A quad is four corners' },
  );

/** The schemas of the `copyBuilding:*` channels, by the method of `CopyBuildingPlatform`. */
export const copyBuildingContract = {
  readFile: {
    request: typed<CopyBuildingReadFileRequest>(
      z
        .object({
          session,
          targetId,
          context: context.optional(),
          file: z
            .object({ name: fileName, data: bytesUpTo(COPY_BUILDING_GIVEN_FILE_MAX_BYTES) })
            .strict()
            .optional(),
        })
        .strict(),
    ),
    response: typed<CopyBuildingSourceAnswer>(sourceAnswer),
  },
  listWorldBox: {
    request: typed<CopyBuildingListWorldsRequest>(
      z
        .object({ targetId, chooseFolder: z.boolean().optional(), world: worldId.optional() })
        .strict(),
    ),
    response: typed<CopyBuildingListWorldsAnswer>(
      z
        .object({
          worlds: z.array(world).max(COPY_BUILDING_WORLDS_MAX),
          chosen: worldId.nullable().optional(),
          refused: z.string().max(8192).optional(),
          detail: worldDetail.optional(),
        })
        .strict(),
    ),
  },
  readWorldBox: {
    request: typed<CopyBuildingReadWorldBoxRequest>(
      z
        .object({
          session,
          targetId,
          context: context.optional(),
          world: worldId,
          dimension,
          from: vec3,
          to: vec3,
          as: z.enum(['copy', 'ground']).optional(),
        })
        .strict(),
    ),
    response: typed<CopyBuildingReadWorldBoxAnswer>(
      z.union([
        z.object({ ok: z.literal(true), copy: copyInfo, report: worldReport }).strict(),
        z
          .object({
            ok: z.literal(true),
            ground: z.object({ id: z.string().min(1).max(64), size: vec3, blocks: count }).strict(),
            report: worldReport,
          })
          .strict(),
        refusedPlain,
      ]),
    ),
  },
  readHeights: {
    request: typed<CopyBuildingReadHeightsRequest>(
      z
        .object({
          session,
          targetId,
          world: worldId,
          dimension,
          centre: z.object({ x: whole, z: whole }).strict(),
          radius: z.number().int().min(1).max(COPY_BUILDING_HEIGHTS_MAX_RADIUS),
        })
        .strict(),
    ),
    response: typed<CopyBuildingReadHeightsAnswer>(
      z.union([
        z
          .object({
            ok: z.literal(true),
            origin: z.object({ x: whole, z: whole }).strict(),
            size: z.object({ x: count, z: count }).strict(),
            heights: i16,
            colours: u8,
            coloured: z.boolean(),
            chunks: z
              .object({
                x: z.number().int(),
                z: z.number().int(),
                countX: count,
                countZ: count,
                states: z.array(chunkState).max(4096),
              })
              .strict(),
          })
          .strict()
          .refine(
            (map) =>
              map.heights.length === map.size.x * map.size.z &&
              map.colours.length === map.heights.length * 3,
            { message: 'One height and one colour a column' },
          ),
        refusedPlain,
      ]),
    ),
  },
  voxelise: {
    request: typed<CopyBuildingVoxeliseRequest>(
      z
        .object({
          session,
          targetId,
          context: context.optional(),
          model: z.union([
            z.literal('pick'),
            z.literal('current'),
            z
              .object({
                name: fileName,
                data: u8,
                files: z
                  .array(z.object({ name: besideName, data: u8 }).strict())
                  .max(COPY_BUILDING_MODEL_FILES_MAX)
                  .optional(),
              })
              .strict()
              .refine(
                (model) =>
                  (model.files ?? []).reduce(
                    (total, file) => total + file.data.byteLength,
                    model.data.byteLength,
                  ) <= COPY_BUILDING_GIVEN_FILE_MAX_BYTES,
                { message: `At most ${COPY_BUILDING_GIVEN_FILE_MAX_BYTES} bytes of model` },
              ),
          ]),
          settings: voxelSettings.optional(),
          keep: z.boolean().optional(),
        })
        .strict(),
    ),
    response: typed<CopyBuildingVoxeliseAnswer>(
      z.union([
        z
          .object({
            ok: z.literal(true),
            copy: copyInfo,
            model: z
              .object({
                name: fileName,
                bytes: count,
                triangles: count,
                file: bytesUpTo(COPY_BUILDING_MESSAGE_MAX_BYTES).nullable(),
              })
              .strict(),
          })
          .strict(),
        refusedSource,
      ]),
    ),
  },
  buildPlan: {
    request: typed<CopyBuildingBuildPlanRequest>(
      z
        .object({
          session,
          targetId,
          context: context.optional(),
          plan: z
            .unknown()
            .refine((value) => typeof value === 'object' && value !== null, {
              message: 'A plan is an object',
            })
            .refine(jsonUpTo(COPY_BUILDING_JSON_MAX_LENGTH), { message: 'The plan is too large' }),
        })
        .strict(),
    ),
    response: typed<CopyBuildingSourceAnswer>(sourceAnswer),
  },
  blockColours: {
    request: typed<CopyBuildingBlockColoursRequest>(z.object({ targetId }).strict()),
    response: typed<CopyBuildingBlockColoursAnswer>(
      z.union([
        z
          .object({
            available: z.literal(true),
            blocks: z.array(z.string().min(1).max(256)).max(100_000),
            side: u8,
            top: u8,
          })
          .strict()
          .refine(
            (table) =>
              table.side.length === table.blocks.length * 3 &&
              table.top.length === table.blocks.length * 3,
            { message: 'Three bytes a block' },
          ),
        z
          .object({
            available: z.literal(false),
            reason: z.enum(['no-minecraft-files', 'unknown-target']),
            message: z.string().max(8192),
          })
          .strict(),
      ]),
    ),
  },
  mesh: {
    request: typed<CopyBuildingMeshRequest>(
      z
        .object({
          session,
          targetId,
          context: context.optional(),
          what: z.union([
            copySubject,
            piecesSubject,
            z.object({ type: z.literal('ground'), ground: z.string().min(1).max(64) }).strict(),
          ]),
          only: z.array(count).max(COPY_BUILDING_PIECES_MAX).optional(),
          from: count.optional(),
        })
        .strict(),
    ),
    response: typed<CopyBuildingMeshAnswer>(
      z.union([
        z
          .object({
            ok: z.literal(true),
            size: vec3,
            pieces: z.array(meshPiece).max(COPY_BUILDING_PIECES_MAX * 8),
            next: count.nullable(),
            total: z.object({ pieces: count, quads: count, blocks: count }).strict(),
            coloured: z.boolean(),
            copy: copyInfo.optional(),
          })
          .strict()
          .refine(
            (answer) =>
              answer.pieces.reduce(
                (total, piece) => total + piece.positions.byteLength + piece.colours.byteLength,
                0,
              ) <= COPY_BUILDING_MESSAGE_MAX_BYTES,
            { message: 'One answer is at most 16 MB' },
          ),
        z
          .object({
            ok: z.literal(false),
            missing: z.array(z.string().min(1).max(256)).max(COPY_BUILDING_PIECES_MAX).optional(),
            problems,
          })
          .strict(),
      ]),
    ),
  },
  makePieces: {
    request: typed<CopyBuildingMakePiecesRequest>(
      z
        .object({
          session,
          targetId,
          copy: z.string().min(1).max(64),
          review: review.optional(),
          id: resourceId,
          origin: vec3.optional(),
          source: source.optional(),
          from: count.optional(),
        })
        .strict(),
    ),
    response: typed<CopyBuildingMakePiecesAnswer>(
      z.union([
        z
          .object({
            ok: z.literal(true),
            building: u8.nullable(),
            pieces: z.array(u8).max(COPY_BUILDING_PIECES_MAX),
            next: count.nullable(),
            total: count,
            problems,
          })
          .strict(),
        refusedPlain,
      ]),
    ),
  },
  placeInSave: {
    request: typed<CopyBuildingPlaceRequest>(
      z
        .object({
          session,
          targetId,
          context: context.optional(),
          world: worldId,
          dimension,
          spot: vec3,
          what: subject,
          origin: vec3.optional(),
          turns: quarterTurns.optional(),
          building: z.string().min(1).max(512).optional(),
          check: z.boolean().optional(),
        })
        .strict(),
    ),
    response: typed<CopyBuildingPlaceAnswer>(
      z.union([
        z
          .object({
            ok: z.literal(true),
            checked: z.literal(true),
            at: vec3,
            size: vec3,
            replaces: z
              .object({
                blocks: count,
                blockEntities: count,
                containersWithItems: count,
                byBlock: z.array(z.object({ block: z.string(), count }).strict()).max(50),
              })
              .strict(),
          })
          .strict(),
        z
          .object({
            ok: z.literal(true),
            checked: z.literal(false),
            at: vec3,
            size: vec3,
            blocks: count,
            backup: backupRef,
            placed: placedName,
          })
          .strict(),
        placeRefusal,
      ]),
    ),
  },
  takeBackOut: {
    request: typed<CopyBuildingTakeBackOutRequest>(
      z.object({ session, targetId, world: worldId, placed: placedName }).strict(),
    ),
    response: typed<CopyBuildingTakeBackOutAnswer>(
      z.union([
        z.object({ ok: z.literal(true), backup: backupRef, blocks: count }).strict(),
        placeRefusal,
      ]),
    ),
  },
  installForGame: {
    request: typed<CopyBuildingInstallRequest>(
      z
        .object({
          targetId,
          world: worldId,
          pack: z
            .object({
              fileName: z
                .string()
                .max(255)
                .regex(/^[A-Za-z0-9._ -]+\.zip$/),
              data: bytesUpTo(COPY_BUILDING_PACK_MAX_BYTES),
            })
            .strict(),
          run: z.object({ function: resourceId, dimension, spot: vec3 }).strict().optional(),
        })
        .strict(),
    ),
    response: typed<CopyBuildingInstallAnswer>(
      z.union([
        z
          .object({
            ok: z.literal(true),
            path: z.string().min(1).max(4096),
            backup: backupRef.nullable(),
            line: z.string().max(1024).nullable(),
          })
          .strict(),
        z.object({ ok: z.literal(false), message: z.string().max(8192) }).strict(),
      ]),
    ),
  },
  exportMcstructure: {
    request: typed<CopyBuildingExportMcstructureRequest>(
      z
        .object({
          session,
          targetId,
          context: context.optional(),
          what: piecesSubject,
          name: z.string().min(1).max(255),
        })
        .strict(),
    ),
    response: typed<CopyBuildingExportMcstructureAnswer>(
      z.union([
        z.object({ ok: z.literal(true), path: z.string().min(1).max(4096), problems }).strict(),
        z
          .object({
            ok: z.literal(false),
            cancelled: z.literal(true).optional(),
            missing: z.array(z.string().min(1).max(256)).max(COPY_BUILDING_PIECES_MAX).optional(),
            problems,
          })
          .strict(),
      ]),
    ),
  },
  cancel: {
    request: typed<CopyBuildingCancelRequest>(
      z.object({ session, forget: z.boolean().optional() }).strict(),
    ),
    response: z.void(),
  },
} as const;
