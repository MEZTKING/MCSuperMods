"""B1110 throwaway: reads a run's events (results/<server>.json) and counts each trigger's
firings against the probe's own sight of the event. python3 check.py results/*.json"""
import json
import sys

PERIODS = {"rule_every_3s": 60, "rule_every_5s": 100}


def check(path):
    run = json.load(open(path))
    events = run["events"]
    out = [f"## {run['server']}"]

    def of(what):
        return [e for e in events if e["what"] == what]

    # Joining: every first tick in the player list has one firing a book, on that tick.
    listed = of("seen_listed")
    for rule in ("rule_joined", "rule_joined_book_two"):
        fired = of(rule)
        same = [(e["who"], e["tick"]) for e in fired] == [(e["who"], e["tick"]) for e in listed]
        out.append(f"{rule}: {len(fired)} firings for {len(listed)} joinings, each on the tick the player is first listed: {same}")
    # Dying: one firing a kill command, on the server tick after it.
    kills, died = of("kill_command"), of("rule_died")
    after = sorted((e["who"], e["tick"] + 1) for e in kills) == sorted((e["who"], e["tick"]) for e in died)
    out.append(f"rule_died: {len(died)} firings for {len(kills)} deaths, each on the server tick after the kill: {after}")
    # Respawning: one firing a death, never before the death's firing, on the probe's tick where it saw one.
    back, alive = of("rule_respawned"), of("seen_alive")
    order = all(
        any(d["who"] == b["who"] and events.index(d) < events.index(b) for d in died) for b in back
    )
    seen = all(any(b["who"] == a["who"] and b["tick"] == a["tick"] for b in back) for a in alive)
    out.append(f"rule_respawned: {len(back)} firings for {len(kills)} deaths, each after its death's firing: {order}; on the tick the probe saw the player alive again ({len(alive)} seen): {seen}")
    # Every few seconds: on every multiple of the period, once a player online, on no other tick.
    for rule, period in PERIODS.items():
        fired = of(rule)
        on_period = all(e["tick"] % period == 0 for e in fired)
        once = len({(e["who"], e["tick"]) for e in fired}) == len(fired)
        ticks = sorted({e["tick"] for e in fired})
        out.append(f"{rule}: {len(fired)} firings on ticks {ticks}; all on a multiple of {period}: {on_period}; at most once a player a tick: {once}")
    reload = [e["tick"] for e in events if e["what"] == "step_reload"]
    if reload:
        near = [e for e in events if e["what"].startswith("rule_joined") and reload[0] <= e["tick"] <= reload[0] + 40]
        out.append(f"firings of a joining in the two seconds after the reload at tick {reload[0]}: {len(near)}")
    out += [f"note: {n}" for n in run["notes"] if n.startswith("scoreboard players get") or n.startswith("problem lines") or n.startswith("  ")]
    return "\n".join(out)


for arg in sys.argv[1:]:
    print(check(arg))
    print()
