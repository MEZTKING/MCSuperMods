# B1110 probe: its own clock and its own sight of the events, apart from the rules' scores.
scoreboard objectives add b1110p.var dummy
scoreboard objectives add b1110p.last dummy
scoreboard objectives add b1110p.dead dummy
scoreboard players add #tick b1110p.var 0
function b1110p:log {what:"probe_load"}
