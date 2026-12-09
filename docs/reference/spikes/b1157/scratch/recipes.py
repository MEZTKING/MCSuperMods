import zipfile, json, sys, collections
for label, path in [('mc-26.3','/root/.gradle/caches/fabric-loom/26.3/minecraft-client.jar'),('mc-26.4','/root/.gradle/caches/fabric-loom/26.4-snapshot-7/minecraft-client.jar')]:
    z = zipfile.ZipFile(path)
    names = [n for n in z.namelist() if n.startswith('data/minecraft/recipe/') and n.endswith('.json')]
    types = collections.Counter(); raw = 0; comp = 0
    for n in names:
        info = z.getinfo(n); raw += info.file_size; comp += info.compress_size
        types[json.loads(z.read(n))['type']] += 1
    tags = [n for n in z.namelist() if n.startswith('data/minecraft/tags/item/') and n.endswith('.json')]
    print(json.dumps({'target':label,'files':len(names),'bytes':raw,'storedBytes':comp,'itemTags':len(tags),'types':dict(sorted(types.items()))}))
