# msm:building {"id":"msm_sample_buildings:keep","origin":[20,0,20],"parts":2,"size":[40,32,40]}
# Places the building msm_sample_buildings:keep, its origin block where this function is run.
# Part 1 of 2; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-20 ~-20 ~11 ~19
forceload add ~12 ~-20 ~19 ~11
place template msm_sample_buildings:keep/piece_0_0_0 ~-20 ~ ~-20
place template msm_sample_buildings:keep/piece_0_0_1 ~-20 ~ ~12
place template msm_sample_buildings:keep/piece_1_0_0 ~12 ~ ~-20
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+keep+T0+S2"]}
schedule function msm_sample_buildings:build/keep/part_2 1t append
