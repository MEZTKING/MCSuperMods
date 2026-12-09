# Places the building example:town/castle turned a quarter clockwise, its origin block where this function is run.
# Part 1 of 2; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-28 ~-20 ~35 ~11
place template example:town/castle/piece_0_0_0 ~35 ~ ~-20 clockwise_90
place template example:town/castle/piece_0_0_1 ~3 ~ ~-20 clockwise_90
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+example+town+castle+T90+S2"]}
schedule function example:build/town/castle/turned_90/part_2 1t append
