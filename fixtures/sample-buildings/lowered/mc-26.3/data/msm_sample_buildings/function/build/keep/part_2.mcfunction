# Part 2 of 2 of the building msm_sample_buildings:keep, run at the marker that keeps its spot.
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T0+S2] at @s run forceload remove ~-20 ~-20 ~11 ~19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T0+S2] at @s run forceload remove ~12 ~-20 ~19 ~11
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T0+S2] at @s run forceload add ~ ~
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T0+S2] at @s run forceload add ~12 ~12 ~19 ~19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T0+S2] at @s run place template msm_sample_buildings:keep/piece_1_0_1 ~12 ~ ~12
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T0+S2] add msm.build+msm_sample_buildings+keep+T0+S3
tag @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T0+S3] remove msm.build+msm_sample_buildings+keep+T0+S2
schedule function msm_sample_buildings:build/keep/part_3 1t append
