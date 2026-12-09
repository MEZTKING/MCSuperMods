# The last step of the building msm_sample_buildings:cottage turned a quarter clockwise: lets the chunks go and removes the marker.
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+cottage+T90+S2] at @s run forceload remove ~-5 ~-6 ~6 ~5
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+cottage+T90+S2] at @s run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+cottage+T90+S2]
