# The last step of the building msm_sample_buildings:keep: lets the chunks go and removes the marker.
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T0+S3] at @s run forceload remove ~12 ~12 ~19 ~19
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T0+S3] at @s run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T0+S3]
