# Places the building msm_sample_buildings:keep turned a quarter anticlockwise, its origin block where this function is run.
# Part 1 of 2; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-20 ~-19 ~11 ~20
forceload add ~12 ~-11 ~19 ~20
place template msm_sample_buildings:keep/piece_0_0_0 ~-20 ~ ~20 counterclockwise_90
place template msm_sample_buildings:keep/piece_0_0_1 ~12 ~ ~20 counterclockwise_90
place template msm_sample_buildings:keep/piece_1_0_0 ~-20 ~ ~-12 counterclockwise_90
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+keep+T270+S2"]}
schedule function msm_sample_buildings:build/keep/turned_270/part_2 1t append
