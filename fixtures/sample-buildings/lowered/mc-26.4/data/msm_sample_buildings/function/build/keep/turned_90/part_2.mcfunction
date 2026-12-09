# Part 1 of 2 of the building msm_sample_buildings:keep turned a quarter clockwise, run at the marker that keeps its spot.
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,limit=1] add msm.build.now
execute store result score #msm.build.found msm.build if entity @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 0 run scoreboard players add #msm.build+msm_sample_buildings+keep+T90+S2 msm.build 1
execute if score #msm.build.found msm.build matches 0 if score #msm.build+msm_sample_buildings+keep+T90+S2 msm.build matches ..1200 run schedule function msm_sample_buildings:build/keep/turned_90/part_2 1t append
execute if score #msm.build+msm_sample_buildings+keep+T90+S2 msm.build matches 1201.. run scoreboard players reset #msm.build+msm_sample_buildings+keep+T90+S2.n msm.build
execute if score #msm.build+msm_sample_buildings+keep+T90+S2 msm.build matches 1201.. run scoreboard players reset #msm.build+msm_sample_buildings+keep+T90+S2 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players reset #msm.build+msm_sample_buildings+keep+T90+S2 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players remove #msm.build+msm_sample_buildings+keep+T90+S2.n msm.build 1
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-19 ~-20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.0
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-19 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.1
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-19 ~11
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.2
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-12 ~-20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.3
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-12 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-12 ~11
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.5
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-11 ~-20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.6
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-11 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.7
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-11 ~12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.8
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-11 ~19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.9
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~5 ~-20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.10
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~5 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.11
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~5 ~12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~5 ~19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.13
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~19 ~-20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.14
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~19 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.15
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~19 ~12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.16
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~19 ~19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.17
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~20 ~-20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.18
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~20 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~20 ~12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~20 ~28
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.21
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~20 ~44
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.22
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~28 ~-20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.23
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~28 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.24
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~28 ~12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.25
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~28 ~28
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.26
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~28 ~44
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.27
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~29 ~-20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.28
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~29 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.29
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~29 ~12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.30
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~45 ~-20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.31
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~45 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.32
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~45 ~12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.33
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~52 ~-20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.34
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~52 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.35
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~52 ~12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.36
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run forceload add ~-19 ~-20 ~-12 ~11
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run forceload add ~-11 ~-20 ~19 ~19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run forceload add ~20 ~-20 ~28 ~44
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run forceload add ~29 ~-20 ~52 ~12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run place template msm_sample_buildings:keep/piece_0_0_0 ~20 ~ ~-20 clockwise_90
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run place template msm_sample_buildings:keep/piece_0_0_1 ~-12 ~ ~-20 clockwise_90
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] at @s run place template msm_sample_buildings:keep/piece_1_0_0 ~20 ~ ~12 clockwise_90
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] add msm.build+msm_sample_buildings+keep+T90+S3
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2,tag=msm.build.now] remove msm.build+msm_sample_buildings+keep+T90+S2
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S3,tag=msm.build.now] remove msm.build.now
execute if score #msm.build.found msm.build matches 1 run scoreboard players add #msm.build+msm_sample_buildings+keep+T90+S3.n msm.build 1
execute if score #msm.build.found msm.build matches 1 run schedule function msm_sample_buildings:build/keep/turned_90/part_3 1t append
execute if score #msm.build.found msm.build matches 1 if score #msm.build+msm_sample_buildings+keep+T90+S2.n msm.build matches 1.. run schedule function msm_sample_buildings:build/keep/turned_90/part_2 1t append
