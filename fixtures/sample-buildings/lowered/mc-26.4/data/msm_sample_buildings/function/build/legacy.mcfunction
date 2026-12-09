# msm:building {"id":"msm_sample_buildings:legacy","origin":[8,0,8],"parts":1,"size":[16,3,16]}
# Places the building msm_sample_buildings:legacy, its origin block where this function is run.
# Part 1 of 1; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-8 ~-8 ~7 ~7
place template msm_sample_buildings:legacy/piece_0_0_0 ~-8 ~ ~-8
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+legacy+T0+S2"]}
schedule function msm_sample_buildings:build/legacy/part_2 1t append
