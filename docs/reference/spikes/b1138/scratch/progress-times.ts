// Throwaway (B1138): one Chunker run with every piece of its output stamped with the seconds since
// the start, to see how the progress figure moves over time (WQ11), and with the peak resident
// memory polled as run-chunker.sh does. With --kill-at <percent> the process is stopped (SIGTERM)
// when the figure first reaches that value, to see what a cancelled run leaves behind.
//
//   CHUNKER_JAR=<jar> node progress-times.ts <in> <out> <format> [--kill-at <percent>] [--xmx <size>]
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const [input, out, format, ...rest] = process.argv.slice(2) as [string, string, string, ...string[]];
const killAt = rest.includes('--kill-at') ? Number(rest[rest.indexOf('--kill-at') + 1]) : undefined;
const xmx = rest.includes('--xmx') ? rest[rest.indexOf('--xmx') + 1] : undefined;
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const env = { ...process.env };
delete env.JAVA_TOOL_OPTIONS;
delete env._JAVA_OPTIONS;
const began = Date.now();
const child = spawn(process.env.JAVA ?? 'java', [...(xmx ? [`-Xmx${xmx}`] : []), '-jar', process.env.CHUNKER_JAR as string, '-i', input, '-o', out, '-f', format], { env });
const stamps: [number, string][] = [];
let peak = 0;
let killedAt: number | undefined;
const poll = setInterval(() => {
  try {
    const m = /VmHWM:\s+(\d+)/.exec(readFileSync(`/proc/${child.pid}/status`, 'utf8'));
    if (m) peak = Math.max(peak, Number(m[1]));
  } catch {}
}, 200);
let carry = '';
const onData = (data: Buffer) => {
  const t = (Date.now() - began) / 1000;
  const pieces = (carry + data.toString()).split(/[\r\n]/);
  carry = pieces.pop() ?? '';
  for (const piece of pieces.filter((p) => p.length > 0)) {
    stamps.push([t, piece]);
    const percent = /^(\d+\.\d+)%$/.exec(piece);
    if (killAt !== undefined && killedAt === undefined && percent && Number(percent[1]) >= killAt) {
      killedAt = t;
      child.kill('SIGTERM');
    }
  }
};
child.stdout.on('data', onData);
child.stderr.on('data', onData);
child.on('close', (code, signal) => {
  clearInterval(poll);
  const wall = (Date.now() - began) / 1000;
  const progress = stamps.filter(([, p]) => /^\d+\.\d+%$/.test(p)).map(([t, p]) => [t, Number(p.slice(0, -1))] as [number, number]);
  // The seconds at which the figure first reached each tenth.
  const tenths: Record<string, number> = {};
  for (let k = 10; k <= 100; k += 10) {
    const hit = progress.find(([, v]) => v >= k);
    if (hit) tenths[`${k}%`] = hit[0];
  }
  const gaps = progress.slice(1).map(([t], i) => t - (progress[i] as [number, number])[0]);
  const result = {
    format,
    exit: code,
    signal,
    wallSeconds: wall,
    peakRssMb: Math.round(peak / 1024),
    killedAtSeconds: killedAt,
    leftBehind: existsSync(out),
    progressLines: progress.length,
    firstProgressAt: progress[0]?.[0],
    longestGapSeconds: gaps.length ? Math.max(...gaps) : undefined,
    secondsAtEachTenth: tenths,
    otherLines: stamps.filter(([, p]) => !/^\d+\.\d+%$/.test(p)).map(([t, p]) => `${t.toFixed(1)} ${p.slice(0, 160)}`).slice(0, 80),
  };
  writeFileSync(`${out}.stamps.json`, `${JSON.stringify(result, null, 1)}\n`);
  console.log(JSON.stringify({ ...result, otherLines: result.otherLines.length }));
});
