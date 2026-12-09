import json, os, shutil, sys
repo = sys.argv[1]; out = sys.argv[2]
parts = ['sample-mod','sample-vanilla-blocks','sample-mobs-and-commands','sample-plants-and-storage','sample-machines','sample-rules','sample-mob']
if os.path.exists(out): shutil.rmtree(out)
os.makedirs(out)
plugins=set(); namespaces=set()
for p in parts:
    src=os.path.join(repo,'fixtures',p)
    meta=json.load(open(os.path.join(src,'msm.project.json')))
    plugins.update(meta['plugins']); namespaces.update(meta['namespaces'])
    for sub in ['assets','content']:
        shutil.copytree(os.path.join(src,sub), os.path.join(out,sub), dirs_exist_ok=True)
meta={'formatVersion':1,'name':'B1157 large','namespaces':sorted(namespaces),'plugins':sorted(plugins),'settings':{},'targets':['mc-26.3']}
json.dump(meta, open(os.path.join(out,'msm.project.json'),'w'), indent=2, sort_keys=True)
n=sum(len([f for f in fs if f.endswith('.json')]) for _,_,fs in os.walk(os.path.join(out,'content')))
print('elements', n, 'plugins', sorted(plugins))
