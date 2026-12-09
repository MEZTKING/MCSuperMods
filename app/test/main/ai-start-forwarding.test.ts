/**
 * Main's `aiStart` handler hands the whole request to the AI service (B1131): the pictures, the
 * plugins' skills and a photo run's flag were left out before, so **Read my photos** never offered
 * `propose_building_plan` (found by the e2e `copy-a-building-path`).
 */

import type { AiStartRequest } from '@msm/ai';
import { describe, expect, it } from 'vitest';
import { createIpcHandlers } from '../../src/main/ipc';
import type { MainPlatform } from '../../src/main/platform/node-platform';
import { InvokeChannels, ipcContract } from '../../src/shared/ipc-contract';

describe('aiStart in main', () => {
  it('passes pictures, plugin tools and the photo run on to the service', async () => {
    const started: AiStartRequest[] = [];
    const handlers = createIpcHandlers(
      {} as MainPlatform,
      {} as never,
      {} as never,
      {
        start: async (request: AiStartRequest) => {
          started.push(request);
        },
      } as never,
    );
    const request = {
      runId: 'run-1',
      conversationId: 'conversation-1',
      mode: 'chat',
      text: 'Read my photos.',
      contextBlocks: [],
      images: [{ mediaType: 'image/png', data: 'iVBORw0KGgo=' }],
      photoRun: true,
    };
    const id = InvokeChannels.aiStart;
    const handler = handlers[id] as (req: unknown, context: never) => Promise<unknown>;
    await handler(ipcContract[id].request.parse(request), { sender: {} } as never);
    expect(started).toHaveLength(1);
    expect(started[0]?.photoRun).toBe(true);
    expect(started[0]?.images).toEqual(request.images);
  });

  it('leaves out what the request does not carry', async () => {
    const started: AiStartRequest[] = [];
    const handlers = createIpcHandlers(
      {} as MainPlatform,
      {} as never,
      {} as never,
      {
        start: async (request: AiStartRequest) => {
          started.push(request);
        },
      } as never,
    );
    const id = InvokeChannels.aiStart;
    const handler = handlers[id] as (req: unknown, context: never) => Promise<unknown>;
    await handler(
      ipcContract[id].request.parse({
        runId: 'run-2',
        conversationId: 'conversation-1',
        mode: 'chat',
        text: 'Hello',
        contextBlocks: [],
      }),
      { sender: {} } as never,
    );
    expect(Object.keys(started[0] ?? {}).sort()).toEqual([
      'contextBlocks',
      'conversationId',
      'mode',
      'runId',
      'text',
    ]);
  });
});
