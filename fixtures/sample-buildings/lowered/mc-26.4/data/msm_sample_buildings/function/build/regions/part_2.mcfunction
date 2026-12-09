# The last step of the building msm_sample_buildings:regions: lets the chunks go and removes the marker.
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T0+S2] at @s run forceload remove ~-15 ~-13 ~15 ~12
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T0+S2] at @s run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T0+S2]
