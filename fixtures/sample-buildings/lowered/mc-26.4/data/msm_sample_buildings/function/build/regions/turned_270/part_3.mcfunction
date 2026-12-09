# The last step of the building msm_sample_buildings:regions turned a quarter anticlockwise: lets the chunks go and removes the marker.
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,limit=1] add msm.build.now
execute store result score #msm.build.found msm.build if entity @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 0 run scoreboard players add #msm.build+msm_sample_buildings+regions+T270+S3 msm.build 1
execute if score #msm.build.found msm.build matches 0 if score #msm.build+msm_sample_buildings+regions+T270+S3 msm.build matches ..1200 run schedule function msm_sample_buildings:build/regions/turned_270/part_3 1t append
execute if score #msm.build+msm_sample_buildings+regions+T270+S3 msm.build matches 1201.. run scoreboard players reset #msm.build+msm_sample_buildings+regions+T270+S3.n msm.build
execute if score #msm.build+msm_sample_buildings+regions+T270+S3 msm.build matches 1201.. run scoreboard players reset #msm.build+msm_sample_buildings+regions+T270+S3 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players reset #msm.build+msm_sample_buildings+regions+T270+S3 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players remove #msm.build+msm_sample_buildings+regions+T270+S3.n msm.build 1
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.0] run forceload remove ~-13 ~-15
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.1] run forceload remove ~-13 ~1
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.2] run forceload remove ~-13 ~17
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.3] run forceload remove ~-13 ~33
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.4] run forceload remove ~-13 ~41
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.5] run forceload remove ~3 ~-15
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.6] run forceload remove ~3 ~1
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.7] run forceload remove ~3 ~17
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.8] run forceload remove ~3 ~33
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.9] run forceload remove ~3 ~41
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.10] run forceload remove ~12 ~-15
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.11] run forceload remove ~12 ~1
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.12] run forceload remove ~12 ~17
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.13] run forceload remove ~12 ~33
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.14] run forceload remove ~12 ~41
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.15] run forceload remove ~13 ~15
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.16] run forceload remove ~13 ~31
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.17] run forceload remove ~13 ~41
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.18] run forceload remove ~18 ~15
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.19] run forceload remove ~18 ~31
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.20] run forceload remove ~18 ~41
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.spot] run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T270+S3,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 1 if score #msm.build+msm_sample_buildings+regions+T270+S3.n msm.build matches 1.. run schedule function msm_sample_buildings:build/regions/turned_270/part_3 1t append
