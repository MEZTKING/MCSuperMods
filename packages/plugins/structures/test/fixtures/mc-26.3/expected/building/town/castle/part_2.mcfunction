# Part 1 of 2 of the building example:town/castle, run at the marker that keeps its spot.
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,limit=1] add msm.build.now
execute store result score #msm.build.found msm.build if entity @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 0 run scoreboard players add #msm.build+example+town+castle+T0+S2 msm.build 1
execute if score #msm.build.found msm.build matches 0 if score #msm.build+example+town+castle+T0+S2 msm.build matches ..1200 run schedule function example:build/town/castle/part_2 1t append
execute if score #msm.build+example+town+castle+T0+S2 msm.build matches 1201.. run scoreboard players reset #msm.build+example+town+castle+T0+S2.n msm.build
execute if score #msm.build+example+town+castle+T0+S2 msm.build matches 1201.. run scoreboard players reset #msm.build+example+town+castle+T0+S2 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players reset #msm.build+example+town+castle+T0+S2 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players remove #msm.build+example+town+castle+T0+S2.n msm.build 1
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-20 ~-35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.0
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-20 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.1
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-20 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.2
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-20 ~13
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-20 ~29
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-4 ~-35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.5
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-4 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.6
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-4 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.7
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-4 ~13
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.8
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-4 ~29
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.9
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~12 ~-35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.10
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~12 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.11
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~12 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~12 ~13
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.13
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~12 ~29
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.14
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run forceload add ~-20 ~-35 ~12 ~29
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run place template example:town/castle/piece_0_0_0 ~-20 ~ ~-35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] at @s run place template example:town/castle/piece_0_0_1 ~-20 ~ ~-3
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] add msm.build+example+town+castle+T0+S3
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2,tag=msm.build.now] remove msm.build+example+town+castle+T0+S2
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] remove msm.build.now
execute if score #msm.build.found msm.build matches 1 run scoreboard players add #msm.build+example+town+castle+T0+S3.n msm.build 1
execute if score #msm.build.found msm.build matches 1 run schedule function example:build/town/castle/part_3 1t append
execute if score #msm.build.found msm.build matches 1 if score #msm.build+example+town+castle+T0+S2.n msm.build matches 1.. run schedule function example:build/town/castle/part_2 1t append
