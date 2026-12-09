# The last step of the building example:town/castle turned half way round: lets the chunks go and removes the marker.
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3] at @s run forceload remove ~-19 ~4 ~-12 ~35
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3] at @s run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+example+town+castle+T180+S3]
