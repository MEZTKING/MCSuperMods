# Places the building msm_sample_buildings:legacy turned a quarter anticlockwise, its origin block where this function is run.
# Part 1 of 1; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-8 ~-7 ~7 ~8
place template msm_sample_buildings:legacy/piece_0_0_0 ~-8 ~ ~8 counterclockwise_90
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+legacy+T270+S2"]}
schedule function msm_sample_buildings:build/legacy/turned_270/part_2 1t append
