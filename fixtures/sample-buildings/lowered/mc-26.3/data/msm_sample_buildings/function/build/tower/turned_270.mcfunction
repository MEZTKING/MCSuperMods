# Places the building msm_sample_buildings:tower turned a quarter anticlockwise, its origin block where this function is run.
# Part 1 of 1; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-2 ~-2 ~2 ~2
place template msm_sample_buildings:tower/piece_0_0_0 ~-2 ~ ~2 counterclockwise_90
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+tower+T270+S2"]}
schedule function msm_sample_buildings:build/tower/turned_270/part_2 1t append
