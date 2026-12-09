# The last step of the building msm_sample_buildings:regions turned half way round: lets the chunks go and removes the marker.
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,limit=1] add msm.build.now
execute store result score #msm.build.found msm.build if entity @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 0 run scoreboard players add #msm.build+msm_sample_buildings+regions+T180+S3 msm.build 1
execute if score #msm.build.found msm.build matches 0 if score #msm.build+msm_sample_buildings+regions+T180+S3 msm.build matches ..1200 run schedule function msm_sample_buildings:build/regions/turned_180/part_3 1t append
execute if score #msm.build+msm_sample_buildings+regions+T180+S3 msm.build matches 1201.. run scoreboard players reset #msm.build+msm_sample_buildings+regions+T180+S3.n msm.build
execute if score #msm.build+msm_sample_buildings+regions+T180+S3 msm.build matches 1201.. run scoreboard players reset #msm.build+msm_sample_buildings+regions+T180+S3 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players reset #msm.build+msm_sample_buildings+regions+T180+S3 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players remove #msm.build+msm_sample_buildings+regions+T180+S3.n msm.build 1
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.0] run forceload remove ~-15 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.1] run forceload remove ~-15 ~4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.2] run forceload remove ~-15 ~13
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.3] run forceload remove ~1 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.4] run forceload remove ~1 ~4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.5] run forceload remove ~1 ~13
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.6] run forceload remove ~14 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.7] run forceload remove ~14 ~4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.8] run forceload remove ~14 ~13
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.9] run forceload remove ~15 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.10] run forceload remove ~15 ~4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.11] run forceload remove ~15 ~20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.12] run forceload remove ~15 ~36
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.13] run forceload remove ~15 ~39
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.14] run forceload remove ~16 ~13
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.15] run forceload remove ~16 ~29
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.16] run forceload remove ~16 ~39
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.17] run forceload remove ~32 ~13
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.18] run forceload remove ~32 ~29
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.19] run forceload remove ~32 ~39
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.20] run forceload remove ~46 ~13
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.21] run forceload remove ~46 ~29
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.22] run forceload remove ~46 ~39
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.spot] run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S3,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 1 if score #msm.build+msm_sample_buildings+regions+T180+S3.n msm.build matches 1.. run schedule function msm_sample_buildings:build/regions/turned_180/part_3 1t append
