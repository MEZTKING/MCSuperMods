# Part 2 of 2 of the building example:town/castle turned half way round, run at the marker that keeps its spot.
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,limit=1] add msm.build.now
execute store result score #msm.build.found msm.build if entity @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 0 run scoreboard players add #msm.build+example+town+castle+T180+S3 msm.build 1
execute if score #msm.build.found msm.build matches 0 if score #msm.build+example+town+castle+T180+S3 msm.build matches ..1200 run schedule function example:build/town/castle/turned_180/part_3 1t append
execute if score #msm.build+example+town+castle+T180+S3 msm.build matches 1201.. run scoreboard players reset #msm.build+example+town+castle+T180+S3.n msm.build
execute if score #msm.build+example+town+castle+T180+S3 msm.build matches 1201.. run scoreboard players reset #msm.build+example+town+castle+T180+S3 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players reset #msm.build+example+town+castle+T180+S3 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players remove #msm.build+example+town+castle+T180+S3.n msm.build 1
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.0] run forceload remove ~-11 ~-28
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.1] run forceload remove ~-11 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.2] run forceload remove ~-11 ~4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.3] run forceload remove ~-11 ~20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.4] run forceload remove ~-11 ~35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.5] run forceload remove ~5 ~-28
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.6] run forceload remove ~5 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.7] run forceload remove ~5 ~4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.8] run forceload remove ~5 ~20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.9] run forceload remove ~5 ~35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.10] run forceload remove ~19 ~-28
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.11] run forceload remove ~19 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.12] run forceload remove ~19 ~4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.13] run forceload remove ~19 ~20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.14] run forceload remove ~19 ~35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.15] run forceload remove ~20 ~-28
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.16] run forceload remove ~20 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.17] run forceload remove ~20 ~4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.18] run forceload remove ~20 ~20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.19] run forceload remove ~20 ~36
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.20] run forceload remove ~20 ~52
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.21] run forceload remove ~20 ~67
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.22] run forceload remove ~21 ~3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.23] run forceload remove ~21 ~19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.24] run forceload remove ~21 ~35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.25] run forceload remove ~21 ~51
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.26] run forceload remove ~21 ~67
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.27] run forceload remove ~37 ~3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.28] run forceload remove ~37 ~19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.29] run forceload remove ~37 ~35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.30] run forceload remove ~37 ~51
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.31] run forceload remove ~37 ~67
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.32] run forceload remove ~52 ~3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.33] run forceload remove ~52 ~19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.34] run forceload remove ~52 ~35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.35] run forceload remove ~52 ~51
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.36] run forceload remove ~52 ~67
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-19 ~4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.0
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-19 ~20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.1
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-19 ~35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.2
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-13 ~4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-13 ~20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-13 ~35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.5
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-12 ~4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.6
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-12 ~20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.7
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-12 ~36
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.8
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-12 ~52
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.9
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-12 ~67
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.10
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-11 ~35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.11
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-11 ~51
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-11 ~67
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.13
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-4 ~35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.14
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-4 ~51
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.15
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-4 ~67
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.16
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run forceload add ~-19 ~4 ~-13 ~35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run forceload add ~-12 ~4 ~-12 ~67
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run forceload add ~-11 ~35 ~-4 ~67
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] at @s run place template example:town/castle/piece_1_0_0 ~-12 ~ ~35 180
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] add msm.build+example+town+castle+T180+S4
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3,tag=msm.build.now] remove msm.build+example+town+castle+T180+S3
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S4,tag=msm.build.now] remove msm.build.now
execute if score #msm.build.found msm.build matches 1 run scoreboard players add #msm.build+example+town+castle+T180+S4.n msm.build 1
execute if score #msm.build.found msm.build matches 1 run schedule function example:build/town/castle/turned_180/part_4 1t append
execute if score #msm.build.found msm.build matches 1 if score #msm.build+example+town+castle+T180+S3.n msm.build matches 1.. run schedule function example:build/town/castle/turned_180/part_3 1t append
