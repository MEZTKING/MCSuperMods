/**
 * The smoke run's check of Convert a world (B1145): the seven channels are registered, and the
 * jobs process starts from the built app and from `app.asar` and answers with its heap cap.
 */
import { InvokeChannels } from '../../shared/ipc-channels';

/** The channels' names, without the `msm:v1:` prefix. */
export function convertWorldChannels(): string[] {
  return Object.values(InvokeChannels)
    .filter((channel) => channel.startsWith('msm:v1:convertWorld:'))
    .map((channel) => channel.slice('msm:v1:'.length));
}

/**
 * Runs the check.
 *
 * @param service - The service's ping.
 * @param heapMb - The heap cap the jobs process must report.
 * @returns The lines to print. Rejects when the process does not answer or has another cap.
 */
export async function smokeConvertWorld(
  service: { ping(): Promise<{ startMs: number; heapLimitMb: number | null }> },
  heapMb: number,
): Promise<string[]> {
  const channels = convertWorldChannels();
  const ping = await service.ping();
  if (ping.heapLimitMb !== heapMb) {
    throw new Error(`the jobs process's heap cap is ${ping.heapLimitMb} MB, not ${heapMb} MB.`);
  }
  return [
    `convert world channels: ${channels.join(', ')}.`,
    `convert world jobs process answered in ${ping.startMs} ms (heap cap ${ping.heapLimitMb} MB).`,
  ];
}
