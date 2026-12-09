# Part 1 of 2 of the building example:town/castle turned a quarter anticlockwise, run at the marker that keeps its spot.
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,limit=1] add msm.build.now
execute store result score #msm.build.found msm.build if entity @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 0 run scoreboard players add #msm.build+example+town+castle+T270+S2 msm.build 1
execute if score #msm.build.found msm.build matches 0 if score #msm.build+example+town+castle+T270+S2 msm.build matches ..1200 run schedule function example:build/town/castle/turned_270/part_2 1t append
execute if score #msm.build+example+town+castle+T270+S2 msm.build matches 1201.. run scoreboard players reset #msm.build+example+town+castle+T270+S2.n msm.build
execute if score #msm.build+example+town+castle+T270+S2 msm.build matches 1201.. run scoreboard players reset #msm.build+example+town+castle+T270+S2 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players reset #msm.build+example+town+castle+T270+S2 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players remove #msm.build+example+town+castle+T270+S2.n msm.build 1
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-35 ~-11
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.0
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-35 ~5
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.1
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-35 ~21
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.2
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-35 ~37
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-35 ~52
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-19 ~-11
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.5
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-19 ~5
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.6
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-19 ~21
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.7
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-19 ~37
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.8
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-19 ~52
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.9
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-3 ~-11
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.10
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-3 ~5
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.11
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-3 ~21
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-3 ~37
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.13
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-3 ~52
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.14
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~13 ~-11
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.15
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~13 ~5
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.16
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~13 ~21
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.17
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~13 ~37
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.18
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~13 ~52
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~28 ~-11
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~28 ~5
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.21
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~28 ~21
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.22
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~28 ~37
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.23
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~28 ~52
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.24
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~29 ~20
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.25
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~29 ~36
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.26
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~29 ~52
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.27
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run forceload add ~-35 ~-11 ~28 ~52
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run forceload add ~29 ~20 ~29 ~52
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run place template example:town/castle/piece_0_0_0 ~-35 ~ ~20 counterclockwise_90
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] at @s run place template example:town/castle/piece_0_0_1 ~-3 ~ ~20 counterclockwise_90
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] add msm.build+example+town+castle+T270+S3
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S2,tag=msm.build.now] remove msm.build+example+town+castle+T270+S2
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3,tag=msm.build.now] remove msm.build.now
execute if score #msm.build.found msm.build matches 1 run scoreboard players add #msm.build+example+town+castle+T270+S3.n msm.build 1
execute if score #msm.build.found msm.build matches 1 run schedule function example:build/town/castle/turned_270/part_3 1t append
execute if score #msm.build.found msm.build matches 1 if score #msm.build+example+town+castle+T270+S2.n msm.build matches 1.. run schedule function example:build/town/castle/turned_270/part_2 1t append
