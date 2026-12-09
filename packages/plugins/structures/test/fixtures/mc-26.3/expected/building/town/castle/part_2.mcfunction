# Part 2 of 2 of the building example:town/castle, run at the marker that keeps its spot.
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2] at @s run forceload remove ~-20 ~-35 ~11 ~28
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2] at @s run forceload add ~ ~
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2] at @s run forceload add ~12 ~-35 ~19 ~-4
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2] at @s run place template example:town/castle/piece_1_0_0 ~12 ~ ~-35
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S2] add msm.build+example+town+castle+T0+S3
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T0+S3] remove msm.build+example+town+castle+T0+S2
schedule function example:build/town/castle/part_3 1t append
