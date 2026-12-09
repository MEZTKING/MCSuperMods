# Part 2 of 2 of the building example:town/castle turned a quarter clockwise, run at the marker that keeps its spot.
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2] at @s run forceload remove ~-28 ~-20 ~35 ~11
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2] at @s run forceload add ~ ~
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2] at @s run forceload add ~4 ~12 ~35 ~19
execute as @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2] at @s run place template example:town/castle/piece_1_0_0 ~35 ~ ~12 clockwise_90
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S2] add msm.build+example+town+castle+T90+S3
tag @e[type=minecraft:marker,tag=msm.build+example+town+castle+T90+S3] remove msm.build+example+town+castle+T90+S2
schedule function example:build/town/castle/turned_90/part_3 1t append
