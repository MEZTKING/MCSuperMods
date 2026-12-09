# The last step of the building example:town/castle: lets the chunks go and removes the marker.
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3] at @s run forceload remove ~12 ~-35 ~19 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3] at @s run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3]
