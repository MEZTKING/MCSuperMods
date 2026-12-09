# The last step of the building msm_sample_buildings:cottage turned half way round: lets the chunks go and removes the marker.
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+cottage+T180+S2] at @s run forceload remove ~-5 ~-5 ~6 ~6
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+cottage+T180+S2] at @s run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+cottage+T180+S2]
