# Places the building example:town/castle turned half way round, its origin block where this function is run.
# Part 1 of 2; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-11 ~-28 ~20 ~35
place template example:town/castle/piece_0_0_0 ~20 ~ ~35 180
place template example:town/castle/piece_0_0_1 ~20 ~ ~3 180
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+example+town+castle+T180+S2"]}
schedule function example:build/town/castle/turned_180/part_2 1t append
