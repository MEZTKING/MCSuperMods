# Part 1 of 1 of the building msm_sample_buildings:regions turned a quarter anticlockwise, run at the marker that keeps its spot.
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,limit=1] add msm.build.now
execute store result score #msm.build.found msm.build if entity @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 0 run scoreboard players add #msm.build+msm_sample_buildings+regions+T270+S2 msm.build 1
execute if score #msm.build.found msm.build matches 0 if score #msm.build+msm_sample_buildings+regions+T270+S2 msm.build matches ..1200 run schedule function msm_sample_buildings:build/regions/turned_270/part_2 1t append
execute if score #msm.build+msm_sample_buildings+regions+T270+S2 msm.build matches 1201.. run scoreboard players reset #msm.build+msm_sample_buildings+regions+T270+S2.n msm.build
execute if score #msm.build+msm_sample_buildings+regions+T270+S2 msm.build matches 1201.. run scoreboard players reset #msm.build+msm_sample_buildings+regions+T270+S2 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players reset #msm.build+msm_sample_buildings+regions+T270+S2 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players remove #msm.build+msm_sample_buildings+regions+T270+S2.n msm.build 1
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-13 ~-15
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.0
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-13 ~1
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.1
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-13 ~17
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.2
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-13 ~33
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.3
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~-13 ~41
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~3 ~-15
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.5
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~3 ~1
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.6
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~3 ~17
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.7
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~3 ~33
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.8
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~3 ~41
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.9
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~12 ~-15
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.10
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~12 ~1
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.11
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~12 ~17
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~12 ~33
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.13
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~12 ~41
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.14
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~13 ~15
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.15
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~13 ~31
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.16
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~13 ~41
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.17
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~18 ~15
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.18
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~18 ~31
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute store result score #msm.build.forced msm.build run forceload query ~18 ~41
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run execute if score #msm.build.forced msm.build matches 1 run tag @s add msm.build.kept.2.20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run forceload add ~-13 ~-15 ~12 ~41
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run forceload add ~13 ~15 ~18 ~41
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] at @s run place template msm_sample_buildings:regions/piece_0_0_0 ~-13 ~ ~15 counterclockwise_90
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] add msm.build+msm_sample_buildings+regions+T270+S3
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S2,tag=msm.build.now] remove msm.build+msm_sample_buildings+regions+T270+S2
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] remove msm.build.now
execute if score #msm.build.found msm.build matches 1 run scoreboard players add #msm.build+msm_sample_buildings+regions+T270+S3.n msm.build 1
execute if score #msm.build.found msm.build matches 1 run schedule function msm_sample_buildings:build/regions/turned_270/part_3 1t append
execute if score #msm.build.found msm.build matches 1 if score #msm.build+msm_sample_buildings+regions+T270+S2.n msm.build matches 1.. run schedule function msm_sample_buildings:build/regions/turned_270/part_2 1t append
