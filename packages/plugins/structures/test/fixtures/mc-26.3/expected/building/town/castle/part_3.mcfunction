# Part 2 of 2 of the building example:town/castle, run at the marker that keeps its spot.
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,limit=1] add msm.build.now
execute store result score #msm.build.found msm.build if entity @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 0 run scoreboard players add #msm.build+example+town+castle+T0+S3 msm.build 1
execute if score #msm.build.found msm.build matches 0 if score #msm.build+example+town+castle+T0+S3 msm.build matches ..1200 run schedule function example:build/town/castle/part_3 1t append
execute if score #msm.build+example+town+castle+T0+S3 msm.build matches 1201.. run scoreboard players reset #msm.build+example+town+castle+T0+S3.n msm.build
execute if score #msm.build+example+town+castle+T0+S3 msm.build matches 1201.. run scoreboard players reset #msm.build+example+town+castle+T0+S3 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players reset #msm.build+example+town+castle+T0+S3 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players remove #msm.build+example+town+castle+T0+S3.n msm.build 1
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.0] run forceload remove ~-20 ~-35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.1] run forceload remove ~-20 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.2] run forceload remove ~-20 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.3] run forceload remove ~-20 ~13
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.4] run forceload remove ~-20 ~29
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.5] run forceload remove ~-4 ~-35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.6] run forceload remove ~-4 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.7] run forceload remove ~-4 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.8] run forceload remove ~-4 ~13
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.9] run forceload remove ~-4 ~29
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.10] run forceload remove ~12 ~-35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.11] run forceload remove ~12 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.12] run forceload remove ~12 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.13] run forceload remove ~12 ~13
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.14] run forceload remove ~12 ~29
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~12 ~-35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.0
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~12 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.1
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~12 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.2
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~20 ~-35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~20 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~20 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.3.5
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run forceload add ~12 ~-35 ~20 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] at @s run place template example:town/castle/piece_1_0_0 ~12 ~ ~-35
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] add msm.build+example+town+castle+T0+S4
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3,tag=msm.build.now] remove msm.build+example+town+castle+T0+S3
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S4,tag=msm.build.now] remove msm.build.now
execute if score #msm.build.found msm.build matches 1 run scoreboard players add #msm.build+example+town+castle+T0+S4.n msm.build 1
execute if score #msm.build.found msm.build matches 1 run schedule function example:build/town/castle/part_4 1t append
execute if score #msm.build.found msm.build matches 1 if score #msm.build+example+town+castle+T0+S3.n msm.build matches 1.. run schedule function example:build/town/castle/part_3 1t append
