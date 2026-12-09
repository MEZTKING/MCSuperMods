# The last step of the building msm_sample_buildings:tower turned half way round: lets the chunks go and removes the marker.
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+tower+T180+S3,limit=1] add msm.build.now
execute store result score #msm.build.found msm.build if entity @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+tower+T180+S3,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 0 run scoreboard players add #msm.build+msm_sample_buildings+tower+T180+S3 msm.build 1
execute if score #msm.build.found msm.build matches 0 if score #msm.build+msm_sample_buildings+tower+T180+S3 msm.build matches ..1200 run schedule function msm_sample_buildings:build/tower/turned_180/part_3 1t append
execute if score #msm.build+msm_sample_buildings+tower+T180+S3 msm.build matches 1201.. run scoreboard players reset #msm.build+msm_sample_buildings+tower+T180+S3.n msm.build
execute if score #msm.build+msm_sample_buildings+tower+T180+S3 msm.build matches 1201.. run scoreboard players reset #msm.build+msm_sample_buildings+tower+T180+S3 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players reset #msm.build+msm_sample_buildings+tower+T180+S3 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players remove #msm.build+msm_sample_buildings+tower+T180+S3.n msm.build 1
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+tower+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.0] run forceload remove ~-2 ~-2
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+tower+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.1] run forceload remove ~-2 ~2
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+tower+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.2] run forceload remove ~1 ~-2
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+tower+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.3] run forceload remove ~1 ~2
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+tower+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.4] run forceload remove ~2 ~-2
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+tower+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.5] run forceload remove ~2 ~7
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+tower+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.6] run forceload remove ~3 ~2
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+tower+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.7] run forceload remove ~3 ~7
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+tower+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.8] run forceload remove ~7 ~2
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+tower+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.2.9] run forceload remove ~7 ~7
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+tower+T180+S3,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.spot] run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+tower+T180+S3,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 1 if score #msm.build+msm_sample_buildings+tower+T180+S3.n msm.build matches 1.. run schedule function msm_sample_buildings:build/tower/turned_180/part_3 1t append
