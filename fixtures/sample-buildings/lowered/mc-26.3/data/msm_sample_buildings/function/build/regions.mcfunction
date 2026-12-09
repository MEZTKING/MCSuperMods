# msm:building {"id":"msm_sample_buildings:regions","origin":[15,0,13],"parts":1,"size":[31,19,26]}
# Places the building msm_sample_buildings:regions, its origin block where this function is run.
# It keeps the spot with a marker; its 1 part follow one a tick from the next tick, and a last step tidies up.
scoreboard objectives add msm.build dummy
execute store result score #msm.build.forced msm.build run forceload query ~ ~
forceload add ~ ~
execute unless score #msm.build.forced msm.build matches 1 run summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+regions+T0+S2"]}
execute if score #msm.build.forced msm.build matches 1 run summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+regions+T0+S2","msm.build.spot"]}
scoreboard players add #msm.build+msm_sample_buildings+regions+T0+S2.n msm.build 1
schedule function msm_sample_buildings:build/regions/part_2 1t append
