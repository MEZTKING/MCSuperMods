# Places the building msm_sample_buildings:regions turned a quarter anticlockwise, its origin block where this function is run.
# Part 1 of 1; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-13 ~-15 ~12 ~15
place template msm_sample_buildings:regions/piece_0_0_0 ~-13 ~ ~15 counterclockwise_90
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+regions+T270+S2"]}
schedule function msm_sample_buildings:build/regions/turned_270/part_2 1t append
