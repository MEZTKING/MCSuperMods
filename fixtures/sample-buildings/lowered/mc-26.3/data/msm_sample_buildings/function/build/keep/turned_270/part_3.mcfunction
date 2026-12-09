# The last step of the building msm_sample_buildings:keep turned a quarter anticlockwise: lets the chunks go and removes the marker.
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T270+S3] at @s run forceload remove ~12 ~-19 ~19 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T270+S3] at @s run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+keep+T270+S3]
