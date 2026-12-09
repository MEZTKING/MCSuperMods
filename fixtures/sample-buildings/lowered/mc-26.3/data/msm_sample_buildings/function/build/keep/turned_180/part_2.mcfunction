# Part 1 of 2 of the building msm_sample_buildings:keep turned half way round, run at the marker that keeps its spot.
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,limit=1] add msm.build.now
execute store result score #msm.build.found msm.build if entity @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 0 run scoreboard players add #msm.build+msm_sample_buildings+keep+T180+S2 msm.build 1
execute if score #msm.build.found msm.build matches 0 if score #msm.build+msm_sample_buildings+keep+T180+S2 msm.build matches ..1200 run schedule function msm_sample_buildings:build/keep/turned_180/part_2 1t append
execute if score #msm.build+msm_sample_buildings+keep+T180+S2 msm.build matches 1201.. run scoreboard players reset #msm.build+msm_sample_buildings+keep+T180+S2.n msm.build
execute if score #msm.build+msm_sample_buildings+keep+T180+S2 msm.build matches 1201.. run scoreboard players reset #msm.build+msm_sample_buildings+keep+T180+S2 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players reset #msm.build+msm_sample_buildings+keep+T180+S2 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players remove #msm.build+msm_sample_buildings+keep+T180+S2.n msm.build 1
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-19 ~-11
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.0
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-19 ~5
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.1
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-19 ~20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.2
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-13 ~-11
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.3
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-13 ~5
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-13 ~20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.5
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-12 ~-11
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.6
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-12 ~5
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.7
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-12 ~21
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.8
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-12 ~37
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.9
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-12 ~52
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.10
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-11 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.11
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-11 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-11 ~13
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.13
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-11 ~29
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.14
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-11 ~45
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.15
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-11 ~52
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.16
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-4 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.17
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-4 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.18
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-4 ~13
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-4 ~29
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-4 ~45
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.21
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-4 ~52
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.22
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-3 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.23
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-3 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.24
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-3 ~13
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.25
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-3 ~20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.26
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~13 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.27
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~13 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.28
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~13 ~13
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.29
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~13 ~20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.30
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~19 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.31
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~19 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.32
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~19 ~13
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.33
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~19 ~20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.34
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~20 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.35
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~20 ~-3
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.36
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~20 ~13
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.37
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~20 ~29
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.38
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~20 ~45
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.39
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~20 ~52
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.40
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~21 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.41
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~21 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.42
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~21 ~20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.43
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~21 ~36
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.44
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~21 ~52
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.45
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~37 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.46
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~37 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.47
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~37 ~20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.48
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~37 ~36
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.49
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~37 ~52
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.50
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~52 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.51
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~52 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.52
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~52 ~20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.53
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~52 ~36
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.54
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~52 ~52
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.55
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run forceload add ~-19 ~-11 ~-13 ~20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run forceload add ~-12 ~-11 ~-12 ~52
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run forceload add ~-11 ~-19 ~-4 ~52
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run forceload add ~-3 ~-19 ~19 ~20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run forceload add ~20 ~-19 ~20 ~52
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run forceload add ~21 ~-12 ~52 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run forceload add ~21 ~20 ~52 ~52
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run place template msm_sample_buildings:keep/piece_0_0_0 ~20 ~ ~20 180
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run place template msm_sample_buildings:keep/piece_0_0_1 ~20 ~ ~-12 180
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] at @s run place template msm_sample_buildings:keep/piece_1_0_0 ~-12 ~ ~20 180
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] add msm.build+msm_sample_buildings+keep+T180+S3
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2,tag=msm.build.now] remove msm.build+msm_sample_buildings+keep+T180+S2
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3,tag=msm.build.now] remove msm.build.now
execute if score #msm.build.found msm.build matches 1 run scoreboard players add #msm.build+msm_sample_buildings+keep+T180+S3.n msm.build 1
execute if score #msm.build.found msm.build matches 1 run schedule function msm_sample_buildings:build/keep/turned_180/part_3 1t append
execute if score #msm.build.found msm.build matches 1 if score #msm.build+msm_sample_buildings+keep+T180+S2.n msm.build matches 1.. run schedule function msm_sample_buildings:build/keep/turned_180/part_2 1t append
