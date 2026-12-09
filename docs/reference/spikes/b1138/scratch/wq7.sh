#!/bin/bash
# Throwaway (B1138): the project world (fabric-world.ts) through Chunker with and without mappings.
#   B=<scratch folder> S=<this folder> CHUNKER_JAR=<jar> NODE=<node 24> wq7.sh
set -u
cd "$B"
N="$NODE --import $S/register.mjs"
W=fab/world
$N $S/count-java.ts $W res/fab-java.json --detail res/fab-java-detail.json | tail -1
run() { name=$1; in=$2; format=$3; shift 3; $S/run-chunker.sh "$in" out/$name "$format" "$@"; }
run fab-bedrock $W BEDROCK_R26_60
run fab-bedrock-java out/fab-bedrock JAVA_26_3
run fab-java263 $W JAVA_26_3
run fab-nocustom $W BEDROCK_R26_60 -c '{"customIdentifiers":false}'
run fab-nocustom-java $W JAVA_26_3 -c '{"customIdentifiers":false}'
run fab-named $W BEDROCK_R26_60 -m maps/named.json
run fab-named-java $W JAVA_26_3 -m maps/named.json
run fab-catchall $W BEDROCK_R26_60 -m maps/catchall.json
run fab-catchall-java $W JAVA_26_3 -m maps/catchall.json
for n in fab-bedrock fab-nocustom fab-named fab-catchall; do $S/bedrock-count.sh out/$n res/$n.json res/$n-detail.json > /dev/null 2>&1; done
for n in fab-bedrock-java fab-java263 fab-nocustom-java fab-named-java fab-catchall-java; do $N $S/count-java.ts out/$n res/$n.json --detail res/$n-detail.json > /dev/null; done
$NODE -e '
const fs=require("fs");
const interesting=/msm_sample_mod|^minecraft:(bricks|redstone_ore|oak_stairs|oak_log|brick_slab|glass|gold_block|info_update|info_update2|unknown|farmland|chest)$/;
const blocks=(n)=>{const j=require("./res/"+n+".json");const o={};for(const [name,c] of Object.entries(j.dimensions.overworld.blocks))if(interesting.test(name))o[name]=c;return o};
const items=(n)=>{const d=require("./res/"+n+"-detail.json");const chest=d.blockEntities.find(b=>/chest/i.test(b.id)&&b.x===2&&b.z===30);return (chest?.Items??[]).map(i=>(i.id??i.Name)+" x"+(i.count??i.Count)+(JSON.stringify(i).includes("ruby_apple")?" (holds ruby_apple)":""))};
const frames=(n)=>{const d=require("./res/"+n+"-detail.json");return [...d.blockEntities.filter(b=>/ItemFrame/.test(b.id)).map(b=>JSON.stringify(b.Item??null).slice(0,120)),...(d.entities??[]).filter(e=>/item_frame/.test(e.id??"")).map(e=>JSON.stringify(e.Item??null).slice(0,120))]};
const log=(n)=>fs.readFileSync("out/"+n+".log","utf8").replace(/\r/g,"\n").split("\n").filter(l=>l&&!/%$/.test(l)&&!/^Missing entity/.test(l)).map(l=>l.slice(0,200));
const out={source:{blocks:blocks("fab-java"),chest:items("fab-java"),frames:frames("fab-java")},runs:{}};
for(const n of ["fab-bedrock","fab-bedrock-java","fab-java263","fab-nocustom","fab-nocustom-java","fab-named","fab-named-java","fab-catchall","fab-catchall-java"])out.runs[n]={blocks:blocks(n),chest:items(n),frames:frames(n),log:log(n)};
fs.writeFileSync("res/wq7-project-world.json",JSON.stringify(out,null,1)+"\n");
for(const [n,r] of Object.entries(out.runs))console.log(n,JSON.stringify(r.blocks).slice(0,700),"| chest:",r.chest.join(", ").slice(0,300),"| log:",r.log.filter(l=>/Missing|msm/.test(l)).length,"missing lines");'
