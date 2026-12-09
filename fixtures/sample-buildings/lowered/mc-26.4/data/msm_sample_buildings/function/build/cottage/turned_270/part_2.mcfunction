# The last step of the building msm_sample_buildings:cottage turned a quarter anticlockwise: lets the chunks go and removes the marker.
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+cottage+T270+S2] at @s run forceload remove ~-6 ~-5 ~5 ~6
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+cottage+T270+S2] at @s run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+cottage+T270+S2]
