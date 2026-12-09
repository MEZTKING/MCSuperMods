# msm:building {"id":"msm_sample_buildings:cottage","origin":[6,0,6],"parts":1,"size":[12,9,12]}
# Places the building msm_sample_buildings:cottage, its origin block where this function is run.
# Part 1 of 1; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-6 ~-6 ~5 ~5
place template msm_sample_buildings:cottage/piece_0_0_0 ~-6 ~ ~-6
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+cottage+T0+S2"]}
schedule function msm_sample_buildings:build/cottage/part_2 1t append
