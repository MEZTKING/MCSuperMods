# Part 2 of 2 of the building msm_sample_buildings:keep turned a quarter clockwise, run at the marker that keeps its spot.
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2] at @s run forceload remove ~-19 ~-20 ~-12 ~11
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2] at @s run forceload remove ~-11 ~-20 ~20 ~19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2] at @s run forceload add ~ ~
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2] at @s run forceload add ~-19 ~12 ~-12 ~19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2] at @s run place template msm_sample_buildings:keep/piece_1_0_1 ~-12 ~ ~12 clockwise_90
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S2] add msm.build+msm_sample_buildings+keep+T90+S3
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T90+S3] remove msm.build+msm_sample_buildings+keep+T90+S2
schedule function msm_sample_buildings:build/keep/turned_90/part_3 1t append
