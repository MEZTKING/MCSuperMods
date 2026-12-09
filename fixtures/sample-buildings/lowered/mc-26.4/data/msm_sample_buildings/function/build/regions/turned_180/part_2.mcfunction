# The last step of the building msm_sample_buildings:regions turned half way round: lets the chunks go and removes the marker.
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S2] at @s run forceload remove ~-15 ~-12 ~15 ~13
execute as @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S2] at @s run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+msm_sample_buildings+regions+T180+S2]
