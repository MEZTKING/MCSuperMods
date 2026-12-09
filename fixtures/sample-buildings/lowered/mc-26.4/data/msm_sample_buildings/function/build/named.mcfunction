# msm:building {"id":"msm_sample_buildings:named","origin":[5,0,5],"parts":1,"size":[11,1,11]}
# Places the building msm_sample_buildings:named, its origin block where this function is run.
# Part 1 of 1; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-5 ~-5 ~5 ~5
place template msm_sample_buildings:named/piece_0_0_0 ~-5 ~ ~-5
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+named+T0+S2"]}
schedule function msm_sample_buildings:build/named/part_2 1t append
