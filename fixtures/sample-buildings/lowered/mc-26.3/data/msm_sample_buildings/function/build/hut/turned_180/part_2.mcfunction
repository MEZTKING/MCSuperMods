# The last step of the building msm_sample_buildings:hut turned half way round: lets the chunks go and removes the marker.
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+hut+T180+S2] at @s run forceload remove ~-5 ~-4 ~6 ~4
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+hut+T180+S2] at @s run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+hut+T180+S2]
