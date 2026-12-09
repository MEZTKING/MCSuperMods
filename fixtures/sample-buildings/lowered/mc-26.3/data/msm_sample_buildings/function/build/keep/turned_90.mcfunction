# Places the building msm_sample_buildings:keep turned a quarter clockwise, its origin block where this function is run.
# Part 1 of 2; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-19 ~-20 ~-12 ~11
forceload add ~-11 ~-20 ~20 ~19
place template msm_sample_buildings:keep/piece_0_0_0 ~20 ~ ~-20 clockwise_90
place template msm_sample_buildings:keep/piece_0_0_1 ~-12 ~ ~-20 clockwise_90
place template msm_sample_buildings:keep/piece_1_0_0 ~20 ~ ~12 clockwise_90
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+keep+T90+S2"]}
schedule function msm_sample_buildings:build/keep/turned_90/part_2 1t append
