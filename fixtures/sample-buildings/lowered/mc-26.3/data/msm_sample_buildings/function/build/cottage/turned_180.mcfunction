# Places the building msm_sample_buildings:cottage turned half way round, its origin block where this function is run.
# Part 1 of 1; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-5 ~-5 ~6 ~6
place template msm_sample_buildings:cottage/piece_0_0_0 ~6 ~ ~6 180
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+cottage+T180+S2"]}
schedule function msm_sample_buildings:build/cottage/turned_180/part_2 1t append
