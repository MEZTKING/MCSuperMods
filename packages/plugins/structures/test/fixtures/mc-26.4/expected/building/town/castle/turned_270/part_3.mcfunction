# The last step of the building example:town/castle turned a quarter anticlockwise: lets the chunks go and removes the marker.
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3] at @s run forceload remove ~-35 ~-19 ~-4 ~-12
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3] at @s run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+example+town+castle+T270+S3]
