# Part 1 of 1 of the building msm_sample_buildings:named turned half way round, run at the marker that keeps its spot.
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,limit=1] add msm.build.now
execute store result score #msm.build.found msm.build if entity @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 0 run scoreboard players add #msm.build+msm_sample_buildings+named+T180+S2 msm.build 1
execute if score #msm.build.found msm.build matches 0 if score #msm.build+msm_sample_buildings+named+T180+S2 msm.build matches ..1200 run schedule function msm_sample_buildings:build/named/turned_180/part_2 1t append
execute if score #msm.build+msm_sample_buildings+named+T180+S2 msm.build matches 1201.. run scoreboard players reset #msm.build+msm_sample_buildings+named+T180+S2.n msm.build
execute if score #msm.build+msm_sample_buildings+named+T180+S2 msm.build matches 1201.. run scoreboard players reset #msm.build+msm_sample_buildings+named+T180+S2 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players reset #msm.build+msm_sample_buildings+named+T180+S2 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players remove #msm.build+msm_sample_buildings+named+T180+S2.n msm.build 1
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-5 ~-5
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.0
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-5 ~5
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.1
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~4 ~-5
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.2
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~4 ~5
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.3
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~5 ~-5
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~5 ~11
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.5
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~5 ~16
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.6
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~6 ~5
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.7
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~6 ~16
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.8
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~16 ~5
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.9
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~16 ~16
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.10
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run forceload add ~-5 ~-5 ~4 ~5
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run forceload add ~5 ~-5 ~5 ~16
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run forceload add ~6 ~5 ~16 ~16
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] at @s run place template msm_sample_buildings:named/piece_0_0_0 ~5 ~ ~5 180
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] add msm.build+msm_sample_buildings+named+T180+S3
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S2,tag=msm.build.now] remove msm.build+msm_sample_buildings+named+T180+S2
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+named+T180+S3,tag=msm.build.now] remove msm.build.now
execute if score #msm.build.found msm.build matches 1 run scoreboard players add #msm.build+msm_sample_buildings+named+T180+S3.n msm.build 1
execute if score #msm.build.found msm.build matches 1 run schedule function msm_sample_buildings:build/named/turned_180/part_3 1t append
execute if score #msm.build.found msm.build matches 1 if score #msm.build+msm_sample_buildings+named+T180+S2.n msm.build matches 1.. run schedule function msm_sample_buildings:build/named/turned_180/part_2 1t append
