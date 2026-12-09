# Places the building msm_sample_buildings:named turned a quarter anticlockwise, its origin block where this function is run.
# Part 1 of 1; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-5 ~-5 ~5 ~5
place template msm_sample_buildings:named/piece_0_0_0 ~-5 ~ ~5 counterclockwise_90
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+named+T270+S2"]}
schedule function msm_sample_buildings:build/named/turned_270/part_2 1t append
