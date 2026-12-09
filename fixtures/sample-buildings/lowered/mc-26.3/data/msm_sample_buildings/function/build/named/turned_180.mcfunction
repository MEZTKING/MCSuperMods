# Places the building msm_sample_buildings:named turned half way round, its origin block where this function is run.
# Part 1 of 1; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-5 ~-5 ~5 ~5
place template msm_sample_buildings:named/piece_0_0_0 ~5 ~ ~5 180
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+named+T180+S2"]}
schedule function msm_sample_buildings:build/named/turned_180/part_2 1t append
