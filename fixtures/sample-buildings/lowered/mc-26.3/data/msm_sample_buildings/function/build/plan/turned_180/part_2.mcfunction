# The last step of the building msm_sample_buildings:plan turned half way round: lets the chunks go and removes the marker.
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+plan+T180+S2] at @s run forceload remove ~-5 ~-3 ~5 ~4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+plan+T180+S2] at @s run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+plan+T180+S2]
