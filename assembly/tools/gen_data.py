#!/usr/bin/env python3
"""Generates the game data tables for the assembly version.

Reads the JSON files of the Java version (java/resources/data/) and writes

  src/data.inc   counts and indices as NASM constants (equ)
  src/data.asm   the tables (strings, weapons, enchantments, items, infos,
                 events, locations, mobs, difficulties)

Both files are committed, so building the game needs only nasm and ld.
Run this script again after every change in java/resources/data/:

  python3 tools/gen_data.py            (from the assembly/ folder)

The checks of the Java Catalog (unknown names, duplicates, exactly one boss,
missing Hand or difficulty 3, bad numbers, unknown effects) are done here;
a broken data folder stops the generator with a list of all problems.
Files are read in alphabetical order, like EntityRepository.loadAll in Java.
"""
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DATA = os.path.join(ROOT, "..", "java", "resources", "data")

EFFECTS = ["lose_health", "heal", "gain_item", "gain_info", "gain_weapon", "gain_enchantment"]

FIELDS = {
    "weapons": {"name", "durability", "damage", "coolDown", "lootable"},
    "enchantments": {"name", "description", "change"},
    "items": {"name", "description", "group"},
    "infos": {"name", "description", "group"},
    "events": {"name", "description", "effect"},
    "locations": {"name", "description", "possibleEvents"},
    "mobs": {"name", "health", "regenerationRate", "weapon", "enchantments", "boss"},
    "initialPlayer": {"difficultySlogan", "difficulty", "difficultyCode", "name", "health",
                      "regenerationRate", "enemyDamageMultiplier", "weapon", "enchantments",
                      "items", "infos", "noRespawn", "respawns"},
}

errors = []


def load(folder):
    path = os.path.join(DATA, folder)
    result = []
    for name in sorted(f for f in os.listdir(path) if f.endswith(".json")):
        with open(os.path.join(path, name), encoding="utf-8") as fh:
            value = json.load(fh)
        unknown = set(value) - FIELDS[folder]
        if unknown:
            errors.append("%s/%s: unknown fields %s" % (folder, name, sorted(unknown)))
        result.append(value)
    return result


def lst(value):
    return [] if value is None else list(value)


def asm_string(text):
    """NASM backquote string with escapes, plus terminating zero."""
    out = []
    for byte in text.encode("utf-8"):
        ch = chr(byte)
        if ch in "`\\":
            out.append("\\" + ch)
        elif 32 <= byte < 127:
            out.append(ch)
        else:
            out.append("\\x%02x" % byte)
    return "`" + "".join(out) + "`, 0"


def dbl(value):
    """IEEE double as hex, so no float parsing differences are possible."""
    return "0x%016x" % struct.unpack("<Q", struct.pack("<d", float(value)))[0]


def main():
    weapons = load("weapons")
    enchantments = load("enchantments")
    items = load("items")
    infos = load("infos")
    events = load("events")
    locations = load("locations")
    mobs = load("mobs")
    players = load("initialPlayer")

    def index(kind, table, name):
        for i, entry in enumerate(table):
            if entry.get("name") == name:
                return i
        errors.append("unknown %s '%s'" % (kind, name))
        return 0

    for kind, table in [("weapon", weapons), ("enchantment", enchantments), ("item", items),
                        ("info", infos), ("mob", mobs), ("location", locations), ("event", events)]:
        seen = set()
        for entry in table:
            name = entry.get("name")
            if not name or not str(name).strip():
                errors.append(kind + " without name")
            elif name in seen:
                errors.append("%s '%s' exists twice" % (kind, name))
            seen.add(name)

    # ---- checks of Catalog.validate ----
    names = [w["name"] for w in weapons]
    if "Hand" not in names:
        errors.append("weapon 'Hand' (fallback) is missing")
    for w in weapons:
        if w.get("damage", 0) < 0 or w.get("coolDown", 0) <= 0:
            errors.append("weapon '%s' needs damage >= 0 and coolDown > 0" % w["name"])
        # like Java: negative durability = unbreakable, 0 is an error
        if w.get("durability", 0) == 0:
            errors.append("weapon '%s' needs durability > 0 or -1 (unbreakable)" % w["name"])
    for e in enchantments:
        if e.get("change") is None:
            errors.append("enchantment '%s' has no change" % e["name"])
    bosses = [m for m in mobs if m.get("boss")]
    if len(bosses) != 1:
        errors.append('expected exactly one mob with "boss": true, found %d' % len(bosses))
    if len(mobs) - len(bosses) < 1:
        errors.append("no regular mob in mobs/")
    for m in mobs:
        if m.get("health", 0) <= 0 or m.get("regenerationRate", 0) < 0:
            errors.append("mob '%s' needs health > 0 and regenerationRate >= 0" % m["name"])
    if not locations:
        errors.append("no location in locations/")
    codes = set()
    for p in players:
        code = p["difficultyCode"]
        if code in codes:
            errors.append("difficulty code %d is used twice" % code)
        codes.add(code)
        if p["health"] <= 0:
            errors.append("difficulty %d needs health > 0" % code)
        if p["regenerationRate"] < 0 or p.get("enemyDamageMultiplier", 1.0) < 0:
            errors.append("difficulty %d has a negative regenerationRate or enemyDamageMultiplier" % code)
        if p.get("respawns") is not None and p["respawns"] < 0:
            errors.append("difficulty %d has negative respawns" % code)
    if not players:
        errors.append("no difficulty in initialPlayer/")
    elif 3 not in codes:
        errors.append("default difficulty 3 is missing")

    groups = []

    def group_id(name):
        if name is None:
            return -1
        if name not in groups:
            groups.append(name)
        return groups.index(name)

    for table in (items, infos):
        for entry in table:
            group_id(entry.get("group"))
    for ev in events:
        eff = ev.get("effect")
        if eff is None:
            errors.append("event '%s' has no effect" % ev["name"])
            continue
        if eff["name"] not in EFFECTS:
            errors.append("event '%s' has unknown effect '%s'" % (ev["name"], eff["name"]))
        if eff.get("value", 0) < 0:
            errors.append("event '%s' has a negative effect value" % ev["name"])
        grp = eff.get("group")
        if grp is not None:
            if eff["name"] == "gain_item" and not any(i.get("group") == grp for i in items):
                errors.append("event '%s' uses group '%s', but nothing has this group" % (ev["name"], grp))
            if eff["name"] == "gain_info" and not any(i.get("group") == grp for i in infos):
                errors.append("event '%s' uses group '%s', but nothing has this group" % (ev["name"], grp))
        group_id(grp)
    group_id("treasure")
    group_id("revival_tools")

    out = []
    w = out.append
    w("; GENERATED by tools/gen_data.py from java/resources/data - do not edit.")
    w("; Run `python3 tools/gen_data.py` again after changing the JSON files.")
    w("%define MODULE_DATA")
    w('%include "common.inc"')
    w("")
    w("section .rodata")
    w("")

    strings = {}

    def s(text):
        if text is None:
            return "0"
        if text not in strings:
            strings[text] = "str_%d" % len(strings)
        return strings[text]

    def idx_list(label, values):
        w("%s: dq %s" % (label, ", ".join(str(v) for v in values) if values else "0"))

    # weapons
    w("; ---- weapons: name, durability, damage, coolDown (doubles), lootable ----")
    w("global weapon_table")
    w("weapon_table:")
    for wp in weapons:
        w("    dq %s, %s, %s, %s, %d   ; %s" % (s(wp["name"]), dbl(wp["durability"]), dbl(wp["damage"]),
                                             dbl(wp["coolDown"]), 1 if wp.get("lootable", True) else 0, wp["name"]))
    lootable = [i for i, wp in enumerate(weapons) if wp.get("lootable", True)]
    w("global lootable_weapons")
    idx_list("lootable_weapons", lootable)
    w("")

    # enchantments: factors computed like ItemValues ((x + 100) / 100)
    w("; ---- enchantments: name, description, damage, durability, coolDown factor ----")
    w("global enchantment_table")
    w("enchantment_table:")
    for e in enchantments:
        ch = e.get("change") or {}
        f = lambda key: (float(ch.get(key, 0)) + 100) / 100
        w("    dq %s, %s, %s, %s, %s   ; %s" % (s(e["name"]), s(e.get("description")), dbl(f("damageIncrease")),
                                              dbl(f("durabilityIncrease")), dbl(f("coolDownIncrease")), e["name"]))
    w("")

    for label, table in (("item_table", items), ("info_table", infos)):
        w("; ---- %s: name, description, group id ----" % label)
        w("global " + label)
        w(label + ":")
        for entry in table:
            w("    dq %s, %s, %d" % (s(entry["name"]), s(entry.get("description")), group_id(entry.get("group"))))
        w("")

    w("; ---- events: name, description, effect kind, value, group id (-1 = none) ----")
    w("global event_table")
    w("event_table:")
    for ev in events:
        eff = ev.get("effect") or {"name": "heal", "value": 0}
        kind = EFFECTS.index(eff["name"]) if eff["name"] in EFFECTS else 0
        w("    dq %s, %s, %d, %d, %d" % (s(ev["name"]), s(ev.get("description")), kind,
                                        int(eff.get("value", 0)), group_id(eff.get("group"))))
    w("")

    w("; ---- locations: name, description, event count, event list, is village ----")
    w("global location_table")
    w("location_table:")
    for i, loc in enumerate(locations):
        n = len(lst(loc.get("possibleEvents")))
        w("    dq %s, %s, %d, loc_events_%d, %d" % (s(loc["name"]), s(loc.get("description")), n, i,
                                                   1 if loc["name"] == "village" else 0))
    for i, loc in enumerate(locations):
        idx_list("loc_events_%d" % i, [index("event", events, n) for n in lst(loc.get("possibleEvents"))])
    w("")

    w("; ---- mobs: name, health, regeneration, boss, weapon count, weapons, enchantment count, enchantments ----")
    w("global mob_table, regular_mobs")
    w("mob_table:")
    for i, m in enumerate(mobs):
        w("    dq %s, %d, %d, %d, %d, mob_weapons_%d, %d, mob_enchs_%d" % (
            s(m["name"]), m["health"], m["regenerationRate"], 1 if m.get("boss") else 0,
            len(lst(m.get("weapon"))), i, len(lst(m.get("enchantments"))), i))
    for i, m in enumerate(mobs):
        idx_list("mob_weapons_%d" % i, [index("weapon", weapons, n) for n in lst(m.get("weapon"))])
        idx_list("mob_enchs_%d" % i, [index("enchantment", enchantments, n) for n in lst(m.get("enchantments"))])
    regular = [i for i, m in enumerate(mobs) if not m.get("boss")]
    idx_list("regular_mobs", regular)
    w("")

    w("; ---- difficulties (file order): slogan, difficulty, code, name (0 = none), health, regeneration,")
    w(";      enemy damage multiplier (double), noRespawn, respawns (-1 = unlimited),")
    w(";      then count/list pairs for weapons, enchantments, items, infos ----")
    w("global difficulty_table")
    w("difficulty_table:")
    for i, p in enumerate(players):
        name = p.get("name")
        w("    dq %s, %s, %d, %s, %d, %d, %s, %d, %d" % (
            s(p["difficultySlogan"]), s(p["difficulty"]), p["difficultyCode"], s(name) if name else "0",
            p["health"], p["regenerationRate"], dbl(p.get("enemyDamageMultiplier", 1.0)),
            1 if p.get("noRespawn") else 0, -1 if p.get("respawns") is None else p["respawns"]))
        w("    dq %d, diff_weapons_%d, %d, diff_enchs_%d, %d, diff_items_%d, %d, diff_infos_%d" % (
            len(lst(p.get("weapon"))), i, len(lst(p.get("enchantments"))), i,
            len(lst(p.get("items"))), i, len(lst(p.get("infos"))), i))
    for i, p in enumerate(players):
        idx_list("diff_weapons_%d" % i, [index("weapon", weapons, n) for n in lst(p.get("weapon"))])
        idx_list("diff_enchs_%d" % i, [index("enchantment", enchantments, n) for n in lst(p.get("enchantments"))])
        idx_list("diff_items_%d" % i, [index("item", items, n) for n in lst(p.get("items"))])
        idx_list("diff_infos_%d" % i, [index("info", infos, n) for n in lst(p.get("infos"))])
    w("")

    w("; ---- strings ----")
    for text, label in strings.items():
        w("%s: db %s" % (label, asm_string(text)))
    w("")

    def info_index(name):
        for i, entry in enumerate(infos):
            if entry["name"] == name:
                return i
        return -1

    inc = []
    v = inc.append
    v("; GENERATED by tools/gen_data.py from java/resources/data - do not edit.")
    v("; Counts and indices of the game data in data.asm.")
    v("%%define WEAPON_COUNT %d" % len(weapons))
    v("%%define LOOTABLE_COUNT %d" % len(lootable))
    v("%%define ENCHANTMENT_COUNT %d" % len(enchantments))
    v("%%define ITEM_COUNT %d" % len(items))
    v("%%define INFO_COUNT %d" % len(infos))
    v("%%define EVENT_COUNT %d" % len(events))
    v("%%define LOCATION_COUNT %d" % len(locations))
    v("%%define MOB_COUNT %d" % len(mobs))
    v("%%define REGULAR_MOB_COUNT %d" % len(regular))
    v("%%define DIFFICULTY_COUNT %d" % len(players))
    v("%%define HAND_INDEX %d" % (names.index("Hand") if "Hand" in names else 0))
    v("%%define BOSS_INDEX %d" % (mobs.index(bosses[0]) if bosses else 0))
    v("%%define GROUP_TREASURE %d" % group_id("treasure"))
    v("%%define GROUP_REVIVAL %d" % group_id("revival_tools"))
    v("%%define INFO_HIDDEN_PATH %d" % info_index("Hidden Path"))
    v("%%define INFO_BANDIT_RUMOR %d" % info_index("Bandit Rumor"))
    v("%%define INFO_SAFE_REST %d" % info_index("Safe Rest"))

    if errors:
        sys.stderr.write("Invalid game data:\n  - " + "\n  - ".join(errors) + "\n")
        sys.exit(1)

    with open(os.path.join(ROOT, "src", "data.asm"), "w", encoding="utf-8", newline="\n") as fh:
        fh.write("\n".join(out) + "\n")
    with open(os.path.join(ROOT, "src", "data.inc"), "w", encoding="utf-8", newline="\n") as fh:
        fh.write("\n".join(inc) + "\n")
    print("wrote src/data.asm and src/data.inc (%d weapons, %d mobs, %d events, %d difficulties)"
          % (len(weapons), len(mobs), len(events), len(players)))


if __name__ == "__main__":
    main()
