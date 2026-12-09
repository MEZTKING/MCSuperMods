# The last step of the building example:town/castle turned a quarter clockwise: lets the chunks go and removes the marker.
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S3] at @s run forceload remove ~4 ~12 ~35 ~19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S3] at @s run forceload remove ~ ~
kill @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S3]
