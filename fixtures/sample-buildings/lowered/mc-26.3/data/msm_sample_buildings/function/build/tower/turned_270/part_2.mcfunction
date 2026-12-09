# The last step of the building msm_sample_buildings:tower turned a quarter anticlockwise: lets the chunks go and removes the marker.
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+tower+T270+S2] at @s run forceload remove ~-2 ~-2 ~2 ~2
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+tower+T270+S2] at @s run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+tower+T270+S2]
