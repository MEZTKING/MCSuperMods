# The last step of the building msm_sample_buildings:plan turned a quarter anticlockwise: lets the chunks go and removes the marker.
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+plan+T270+S2] at @s run forceload remove ~-4 ~-5 ~3 ~5
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+plan+T270+S2] at @s run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+plan+T270+S2]
