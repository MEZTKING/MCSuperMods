# B1156 spike driver: a Fabric dedicated server (Loom-cached jars) with Fabric API, the throwaway spike mod and, for run B,
# the sample content jars (msm_runtime nested); a flat world; the stand-in player "Pat"; runs the named tasks one after
# another, each writing <out>/<task>.json, and waits for "B1156 DONE <task>".
# Usage: python3 -I run.py <26.3|26.4> <out-dir> <tasks,comma,separated> [extra mod jars...]
import json
import os, queue, random, shutil, subprocess, sys, threading, time

S = os.environ['B1156_SCRATCH']
JAVA = os.environ['B1156_JAVA']
CACHE = os.environ['B880_CACHE']
FULL = {'26.3': '26.3', '26.4': '26.4-snapshot-7'}
FAPI = {'26.3': 'fabric-api-0.165.2+26.3.jar', '26.4': 'fabric-api-0.165.4+26.4.jar'}

FORCELOADS = [(990, 990, 1010, 1010), (0, 1990, 999, 2010), (1000, 1990, 1999, 2010), (2000, 1990, 2999, 2010),
              (2980, 2980, 3020, 3020), (3990, 3990, 4130, 4010)]
for z in range(4980, 5760, 160):
    FORCELOADS.append((4980, z, 5130, min(z + 159, 5760)))
FORCELOADS.append((5990, 5990, 6010, 6010))


def main():
    version, out, tasks = sys.argv[1], os.path.abspath(sys.argv[2]), sys.argv[3].split(',')
    extra = sys.argv[4:]
    full = FULL[version]
    run = f'{S}/srv/{version}-{os.path.basename(out)}'
    os.makedirs(out, exist_ok=True)
    shutil.rmtree(run, ignore_errors=True)
    os.makedirs(run)
    open(f'{run}/eula.txt', 'w').write('eula=true\n')
    p = {'level-name': 'world', 'online-mode': 'false', 'server-port': str(random.randint(30000, 40000)), 'max-tick-time': '-1',
         'spawn-protection': '0', 'view-distance': '3', 'simulation-distance': '3', 'sync-chunk-writes': 'false', 'level-seed': '1156',
         'level-type': 'minecraft:flat',
         'generator-settings': '{"layers":[{"block":"minecraft:bedrock","height":1},{"block":"minecraft:dirt","height":2},{"block":"minecraft:grass_block","height":1}],"biome":"minecraft:plains"}',
         'spawn-monsters': 'false', 'allow-flight': 'true', 'spawn-animals': 'false', 'generate-structures': 'false',
         'difficulty': os.environ.get('B1156_DIFFICULTY', 'peaceful')}
    # TQ8: extra server.properties as JSON, e.g. {"region-file-compression": "lz4", "level-type": "minecraft:normal"}
    p.update(json.loads(os.environ.get('B1156_PROPS', '{}')))
    open(f'{run}/server.properties', 'w').write(''.join(f'{k}={v}\n' for k, v in p.items()))
    os.makedirs(f'{run}/mods')
    shutil.copy(f'{CACHE}/{FAPI[version]}', f'{run}/mods/')
    shutil.copy(f'{S}/build/{full}/b1156spike.jar', f'{run}/mods/')
    for m in extra:
        shutil.copy(m, f'{run}/mods/')
    shutil.copy(f'{CACHE}/minecraft-server-{full}.jar', f'{run}/server.jar')
    launcher = f'{CACHE}/fabric-server-mc.{full}-loader.0.20.1-launcher.1.1.2.jar'
    proc = subprocess.Popen([JAVA, '-Xmx3G', '-jar', launcher, 'nogui'], cwd=run, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                            stderr=subprocess.STDOUT, text=True, bufsize=1)
    q = queue.Queue()
    log = open(f'{out}/server.log', 'w')

    def reader():
        for line in proc.stdout:
            log.write(line)
            log.flush()
            q.put(line.rstrip('\n'))
        q.put(None)

    threading.Thread(target=reader, daemon=True).start()

    def wait(pred, timeout):
        end = time.time() + timeout
        while time.time() < end:
            try:
                line = q.get(timeout=1)
            except queue.Empty:
                continue
            if line is None:
                raise RuntimeError('server exited')
            if pred(line):
                return line
        raise TimeoutError('timeout')

    def send(c):
        proc.stdin.write(c + '\n')
        proc.stdin.flush()

    try:
        wait(lambda l: 'Done (' in l, 600)
        for (x0, z0, x1, z1) in FORCELOADS:
            send(f'forceload add {x0} {z0} {x1} {z1}')
        for c in ['gamerule random_tick_speed 0', 'gamerule advance_time false', 'gamerule advance_weather false', 'weather clear',
                  'time set 6000', 'gamerule spawn_mobs false', 'gamerule send_command_feedback false', 'b1156 join Pat']:
            send(c)
        time.sleep(5)
        send('tick sprint 100000000')
        for t in tasks:
            t0 = time.time()
            send(f'b1156 {t} {out}/{t}.json')
            wait(lambda l, t=t: f'B1156 DONE {t}' in l, 3600)
            print(f'{version} {t}: {time.time() - t0:.1f} s', flush=True)
        send('tick sprint stop')
        send('stop')
        proc.wait(timeout=180)
    except Exception as e:
        print('FAILED', e, flush=True)
        proc.kill()
        raise


if __name__ == '__main__':
    main()
