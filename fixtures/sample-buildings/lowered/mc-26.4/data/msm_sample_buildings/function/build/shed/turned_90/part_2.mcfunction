# The last step of the building msm_sample_buildings:shed turned a quarter clockwise: lets the chunks go and removes the marker.
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+shed+T90+S2] at @s run forceload remove ~-3 ~-4 ~4 ~4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+shed+T90+S2] at @s run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+shed+T90+S2]
