// Throwaway (B1112): make a flat world on each target, note its folders and the lock while running.
import { execFileSync } from 'node:child_process';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { DONE, prepare, start, stop } from './server.ts';

const version = process.argv[2] ?? '26.3';
const dir = `${process.argv[3] ?? '/tmp/claude-0/s/250447040010/scratchpad/b1112-runs'}/baseline-${version}`;

async function walk(d: string, prefix = ''): Promise<string[]> {
  const out: string[] = [];
  for (const e of await readdir(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) out.push(...(await walk(p, `${prefix}${e.name}/`)));
    else out.push(`${prefix}${e.name} ${(await stat(p)).size}`);
  }
  return out;
}

await prepare(dir, version);
const t0 = Date.now();
const server = start(dir);
console.log('done:', await server.waitFor(DONE, 0, 300), `${Date.now() - t0} ms`);
console.log(await server.run('execute in minecraft:the_nether run forceload add 0 0', /System chat|Chunk|chunk/));
console.log(await server.run('execute in minecraft:the_end run forceload add 0 0', /System chat|Chunk|chunk/));
console.log(await server.run('save-all flush', /Saved the game|System chat/, 60));
// The lock while the server runs.
const lock = join(dir, 'world', 'session.lock');
console.log('lock size', (await stat(lock)).size);
try { console.log('lslocks:\n' + execFileSync('lslocks', ['-o', 'COMMAND,PID,TYPE,MODE,M,PATH'], { encoding: 'utf8' }).split('\n').filter((l) => l.includes('session.lock') || l.startsWith('COMMAND')).join('\n')); } catch (e) { console.log('lslocks failed', String(e)); }
try { console.log('/proc/locks:\n' + execFileSync('cat', ['/proc/locks'], { encoding: 'utf8' })); } catch {}
try { execFileSync('flock', ['-n', '-x', lock, 'true']); console.log('flock -n -x: got the lock (not held?)'); } catch { console.log('flock -n -x: refused (held)'); }
try { execFileSync('flock', ['-n', '-s', lock, 'true']); console.log('flock -n -s: got shared'); } catch { console.log('flock -n -s: refused'); }
try { execFileSync('python3', ['-c', `import fcntl,os\nf=os.open('${lock}',os.O_RDWR)\ntry:\n  fcntl.lockf(f,fcntl.LOCK_EX|fcntl.LOCK_NB);print('lockf: got it')\nexcept OSError as e: print('lockf refused', e)`], { stdio: 'inherit' }); } catch {}
console.log('exit', await stop(server));
try { execFileSync('python3', ['-c', `import fcntl,os\nf=os.open('${lock}',os.O_RDWR)\ntry:\n  fcntl.lockf(f,fcntl.LOCK_EX|fcntl.LOCK_NB);print('after stop lockf: got it')\nexcept OSError as e: print('after stop lockf refused', e)`], { stdio: 'inherit' }); } catch {}
console.log((await walk(join(dir, 'world'))).join('\n'));
