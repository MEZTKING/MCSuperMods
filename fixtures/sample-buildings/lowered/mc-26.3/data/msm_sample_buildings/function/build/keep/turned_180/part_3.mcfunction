# Part 2 of 2 of the building msm_sample_buildings:keep turned half way round, run at the marker that keeps its spot.
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,limit=1] add msm.build.now
execute store result score #msm.build.found msm.build if entity @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 0 run scoreboard players add #msm.build+msm_sample_buildings+keep+T180+S3 msm.build 1
execute if score #msm.build.found msm.build matches 0 if score #msm.build+msm_sample_buildings+keep+T180+S3 msm.build matches ..1200 run schedule function msm_sample_buildings:build/keep/turned_180/part_3 1t append
execute if score #msm.build+msm_sample_buildings+keep+T180+S3 msm.build matches 1201.. run scoreboard players reset #msm.build+msm_sample_buildings+keep+T180+S3.n msm.build
execute if score #msm.build+msm_sample_buildings+keep+T180+S3 msm.build matches 1201.. run scoreboard players reset #msm.build+msm_sample_buildings+keep+T180+S3 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players reset #msm.build+msm_sample_buildings+keep+T180+S3 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players remove #msm.build+msm_sample_buildings+keep+T180+S3.n msm.build 1
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.0] run forceload remove ~-19 ~-11
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.1] run forceload remove ~-19 ~5
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.2] run forceload remove ~-19 ~20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.3] run forceload remove ~-13 ~-11
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.4] run forceload remove ~-13 ~5
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.5] run forceload remove ~-13 ~20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.6] run forceload remove ~-12 ~-11
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.7] run forceload remove ~-12 ~5
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.8] run forceload remove ~-12 ~21
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.9] run forceload remove ~-12 ~37
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.10] run forceload remove ~-12 ~52
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.11] run forceload remove ~-11 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.12] run forceload remove ~-11 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.13] run forceload remove ~-11 ~13
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.14] run forceload remove ~-11 ~29
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.15] run forceload remove ~-11 ~45
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.16] run forceload remove ~-11 ~52
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.17] run forceload remove ~-4 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.18] run forceload remove ~-4 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.19] run forceload remove ~-4 ~13
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.20] run forceload remove ~-4 ~29
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.21] run forceload remove ~-4 ~45
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.22] run forceload remove ~-4 ~52
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.23] run forceload remove ~-3 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.24] run forceload remove ~-3 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.25] run forceload remove ~-3 ~13
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.26] run forceload remove ~-3 ~20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.27] run forceload remove ~13 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.28] run forceload remove ~13 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.29] run forceload remove ~13 ~13
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.30] run forceload remove ~13 ~20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.31] run forceload remove ~19 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.32] run forceload remove ~19 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.33] run forceload remove ~19 ~13
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.34] run forceload remove ~19 ~20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.35] run forceload remove ~20 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.36] run forceload remove ~20 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.37] run forceload remove ~20 ~13
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.38] run forceload remove ~20 ~29
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.39] run forceload remove ~20 ~45
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.40] run forceload remove ~20 ~52
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.41] run forceload remove ~21 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.42] run forceload remove ~21 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.43] run forceload remove ~21 ~20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.44] run forceload remove ~21 ~36
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.45] run forceload remove ~21 ~52
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.46] run forceload remove ~37 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.47] run forceload remove ~37 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.48] run forceload remove ~37 ~20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.49] run forceload remove ~37 ~36
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.50] run forceload remove ~37 ~52
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.51] run forceload remove ~52 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.52] run forceload remove ~52 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.53] run forceload remove ~52 ~20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.54] run forceload remove ~52 ~36
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.55] run forceload remove ~52 ~52
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-19 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.0
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-19 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.1
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-13 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.2
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-13 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.3
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-12 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-12 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.5
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-11 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.6
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-11 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.7
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-4 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.8
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-4 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.9
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run forceload add ~-19 ~-19 ~-13 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run forceload add ~-12 ~-19 ~-12 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run forceload add ~-11 ~-12 ~-4 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] at @s run place template msm_sample_buildings:keep/piece_1_0_1 ~-12 ~ ~-12 180
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] add msm.build+msm_sample_buildings+keep+T180+S4
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] remove msm.build+msm_sample_buildings+keep+T180+S3
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S4,tag=msm.build.now] remove msm.build.now
execute if score #msm.build.found msm.build matches 1 run scoreboard players add #msm.build+msm_sample_buildings+keep+T180+S4.n msm.build 1
execute if score #msm.build.found msm.build matches 1 run schedule function msm_sample_buildings:build/keep/turned_180/part_4 1t append
execute if score #msm.build.found msm.build matches 1 if score #msm.build+msm_sample_buildings+keep+T180+S3.n msm.build matches 1.. run schedule function msm_sample_buildings:build/keep/turned_180/part_3 1t append
