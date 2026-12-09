# msm:building {"id":"example:town/castle","origin":[20,0,35],"parts":2,"size":[40,10,70]}
# Places the building example:town/castle, its origin block where this function is run.
# Part 1 of 2; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-20 ~-35 ~11 ~28
place template example:town/castle/piece_0_0_0 ~-20 ~ ~-35
place template example:town/castle/piece_0_0_1 ~-20 ~ ~-3
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+example+town+castle+T0+S2"]}
schedule function example:build/town/castle/part_2 1t append
