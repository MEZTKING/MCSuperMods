# The last step of the building msm_sample_buildings:keep turned half way round: lets the chunks go and removes the marker.
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S4,limit=1] add msm.build.now
execute store result score #msm.build.found msm.build if entity @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S4,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 0 run scoreboard players add #msm.build+msm_sample_buildings+keep+T180+S4 msm.build 1
execute if score #msm.build.found msm.build matches 0 if score #msm.build+msm_sample_buildings+keep+T180+S4 msm.build matches ..1200 run schedule function msm_sample_buildings:build/keep/turned_180/part_4 1t append
execute if score #msm.build+msm_sample_buildings+keep+T180+S4 msm.build matches 1201.. run scoreboard players reset #msm.build+msm_sample_buildings+keep+T180+S4.n msm.build
execute if score #msm.build+msm_sample_buildings+keep+T180+S4 msm.build matches 1201.. run scoreboard players reset #msm.build+msm_sample_buildings+keep+T180+S4 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players reset #msm.build+msm_sample_buildings+keep+T180+S4 msm.build
execute if score #msm.build.found msm.build matches 1 run scoreboard players remove #msm.build+msm_sample_buildings+keep+T180+S4.n msm.build 1
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.0] run forceload remove ~-19 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.1] run forceload remove ~-19 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.2] run forceload remove ~-13 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.3] run forceload remove ~-13 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.4] run forceload remove ~-12 ~-19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.5] run forceload remove ~-12 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.6] run forceload remove ~-11 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.7] run forceload remove ~-11 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.8] run forceload remove ~-4 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.kept.3.9] run forceload remove ~-4 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S4,tag=msm.build.now] at @s run execute as @s unless entity @s[tag=msm.build.spot] run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S4,tag=msm.build.now]
execute if score #msm.build.found msm.build matches 1 if score #msm.build+msm_sample_buildings+keep+T180+S4.n msm.build matches 1.. run schedule function msm_sample_buildings:build/keep/turned_180/part_4 1t append
