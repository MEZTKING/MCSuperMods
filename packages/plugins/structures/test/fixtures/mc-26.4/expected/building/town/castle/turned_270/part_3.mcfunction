# Part 2 of 2 of the building example:town/castle turned a quarter anticlockwise, run at the marker that keeps its spot.
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,limit=1] add msm.build.now
execute store result score #msm.build.found msm.build if entity @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 0 run scoreboard players add #msm.build+example+town+castle+T270+S3 msm.build 1
execute if score #msm.build.found msm.build matches 0 if score #msm.build+example+town+castle+T270+S3 msm.build matches ..1200 run schedule function example:build/town/castle/turned_270/part_3 1t append
execute if score #msm.build+example+town+castle+T270+S3 msm.build matches 1201.. run scoreboard players reset #msm.build+example+town+castle+T270+S3.n msm.build
execute if score #msm.build+example+town+castle+T270+S3 msm.build matches 1201.. run scoreboard players reset #msm.build+example+town+castle+T270+S3 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players reset #msm.build+example+town+castle+T270+S3 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players remove #msm.build+example+town+castle+T270+S3.n msm.build 1
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.0] run forceload remove ~-35 ~-11
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.1] run forceload remove ~-35 ~5
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.2] run forceload remove ~-35 ~21
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.3] run forceload remove ~-35 ~37
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.4] run forceload remove ~-35 ~52
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.5] run forceload remove ~-19 ~-11
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.6] run forceload remove ~-19 ~5
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.7] run forceload remove ~-19 ~21
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.8] run forceload remove ~-19 ~37
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.9] run forceload remove ~-19 ~52
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.10] run forceload remove ~-3 ~-11
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.11] run forceload remove ~-3 ~5
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.12] run forceload remove ~-3 ~21
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.13] run forceload remove ~-3 ~37
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.14] run forceload remove ~-3 ~52
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.15] run forceload remove ~13 ~-11
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.16] run forceload remove ~13 ~5
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.17] run forceload remove ~13 ~21
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.18] run forceload remove ~13 ~37
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.19] run forceload remove ~13 ~52
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.20] run forceload remove ~28 ~-11
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.21] run forceload remove ~28 ~5
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.22] run forceload remove ~28 ~21
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.23] run forceload remove ~28 ~37
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.24] run forceload remove ~28 ~52
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.25] run forceload remove ~29 ~20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.26] run forceload remove ~29 ~36
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.27] run forceload remove ~29 ~52
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-35 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.0
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-35 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.1
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-35 ~13
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.2
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-35 ~20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-27 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-27 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.5
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-27 ~13
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.6
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-27 ~20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.7
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-26 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.8
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-26 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.9
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-10 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.10
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-10 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.11
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-4 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-4 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.13
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run forceload add ~-35 ~-19 ~-27 ~20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run forceload add ~-26 ~-19 ~-4 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] at @s run place template example:town/castle/piece_1_0_0 ~-35 ~ ~-12 counterclockwise_90
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] add msm.build+example+town+castle+T270+S4
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] remove msm.build+example+town+castle+T270+S3
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S4,tag=msm.build.now] remove msm.build.now
execute if score #msm.build.found msm.build matches 1 run scoreboard players add #msm.build+example+town+castle+T270+S4.n msm.build 1
execute if score #msm.build.found msm.build matches 1 run schedule function example:build/town/castle/turned_270/part_4 1t append
execute if score #msm.build.found msm.build matches 1 if score #msm.build+example+town+castle+T270+S3.n msm.build matches 1.. run schedule function example:build/town/castle/turned_270/part_3 1t append
