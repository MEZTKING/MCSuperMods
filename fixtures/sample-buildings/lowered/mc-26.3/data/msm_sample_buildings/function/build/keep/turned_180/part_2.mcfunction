# Part 2 of 2 of the building msm_sample_buildings:keep turned half way round, run at the marker that keeps its spot.
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2] at @s run forceload remove ~-19 ~-11 ~-12 ~20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2] at @s run forceload remove ~-11 ~-19 ~20 ~20
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2] at @s run forceload add ~ ~
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2] at @s run forceload add ~-19 ~-19 ~-12 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2] at @s run place template msm_sample_buildings:keep/piece_1_0_1 ~-12 ~ ~-12 180
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S2] add msm.build+msm_sample_buildings+keep+T180+S3
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T180+S3] remove msm.build+msm_sample_buildings+keep+T180+S2
schedule function msm_sample_buildings:build/keep/turned_180/part_3 1t append
