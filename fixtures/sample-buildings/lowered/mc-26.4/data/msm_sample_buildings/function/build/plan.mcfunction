# msm:building {"id":"msm_sample_buildings:plan","origin":[5,0,4],"parts":1,"size":[11,7,8]}
# Places the building msm_sample_buildings:plan, its origin block where this function is run.
# It keeps the spot with a marker; its 1 part follow one a tick from the next tick, and a last step tidies up.
scoreboard objectives add msm.build dummy
execute store result score #msm.build.forced msm.build run forceload query ~ ~
forceload add ~ ~
execute unless score #msm.build.forced msm.build matches 1 run summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+plan+T0+S2"]}
execute if score #msm.build.forced msm.build matches 1 run summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+plan+T0+S2","msm.build.spot"]}
scoreboard players add #msm.build+msm_sample_buildings+plan+T0+S2.n msm.build 1
schedule function msm_sample_buildings:build/plan/part_2 1t append
