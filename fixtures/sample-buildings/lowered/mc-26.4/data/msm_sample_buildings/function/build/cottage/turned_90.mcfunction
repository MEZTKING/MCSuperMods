# Places the building msm_sample_buildings:cottage turned a quarter clockwise, its origin block where this function is run.
# Part 1 of 1; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-5 ~-6 ~6 ~5
place template msm_sample_buildings:cottage/piece_0_0_0 ~6 ~ ~-6 clockwise_90
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+cottage+T90+S2"]}
schedule function msm_sample_buildings:build/cottage/turned_90/part_2 1t append
