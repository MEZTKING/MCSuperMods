# Places the building msm_sample_buildings:hut turned a quarter clockwise, its origin block where this function is run.
# Part 1 of 1; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-4 ~-6 ~4 ~5
place template msm_sample_buildings:hut/piece_0_0_0 ~4 ~ ~-6 clockwise_90
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+hut+T90+S2"]}
schedule function msm_sample_buildings:build/hut/turned_90/part_2 1t append
