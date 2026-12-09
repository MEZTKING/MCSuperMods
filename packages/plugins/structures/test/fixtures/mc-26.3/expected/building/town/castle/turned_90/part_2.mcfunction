# Part 1 of 2 of the building example:town/castle turned a quarter clockwise, run at the marker that keeps its spot.
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,limit=1] add msm.build.now
execute store result score #msm.build.found msm.build if entity @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 0 run scoreboard players add #msm.build+example+town+castle+T90+S2 msm.build 1
execute if score #msm.build.found msm.build matches 0 if score #msm.build+example+town+castle+T90+S2 msm.build matches ..1200 run schedule function example:build/town/castle/turned_90/part_2 1t append
execute if score #msm.build+example+town+castle+T90+S2 msm.build matches 1201.. run scoreboard players reset #msm.build+example+town+castle+T90+S2.n msm.build
execute if score #msm.build+example+town+castle+T90+S2 msm.build matches 1201.. run scoreboard players reset #msm.build+example+town+castle+T90+S2 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players reset #msm.build+example+town+castle+T90+S2 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players remove #msm.build+example+town+castle+T90+S2.n msm.build 1
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-28 ~-20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.0
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-28 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.1
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-28 ~11
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.2
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-12 ~-20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-12 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-12 ~11
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.5
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~2 ~-20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.6
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~2 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.7
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~2 ~11
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.8
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~3 ~-20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.9
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~3 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.10
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~3 ~12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.11
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~19 ~-20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~19 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.13
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~19 ~12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.14
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~35 ~-20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.15
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~35 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.16
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~35 ~12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.17
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~51 ~-20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.18
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~51 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~51 ~12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~67 ~-20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.21
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~67 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.22
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~67 ~12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.23
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run forceload add ~-28 ~-20 ~2 ~11
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run forceload add ~3 ~-20 ~67 ~12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run place template example:town/castle/piece_0_0_0 ~35 ~ ~-20 clockwise_90
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] at @s run place template example:town/castle/piece_0_0_1 ~3 ~ ~-20 clockwise_90
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] add msm.build+example+town+castle+T90+S3
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2,tag=msm.build.now] remove msm.build+example+town+castle+T90+S2
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S3,tag=msm.build.now] remove msm.build.now
execute if score #msm.build.found msm.build matches 1 run scoreboard players add #msm.build+example+town+castle+T90+S3.n msm.build 1
execute if score #msm.build.found msm.build matches 1 run schedule function example:build/town/castle/turned_90/part_3 1t append
execute if score #msm.build.found msm.build matches 1 if score #msm.build+example+town+castle+T90+S2.n msm.build matches 1.. run schedule function example:build/town/castle/turned_90/part_2 1t append
