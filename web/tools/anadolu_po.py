#!/usr/bin/env python3
"""Turkish translation patch for the Anatolian game (browser build).

Usage: anadolu_po.py IN.po OUT.po
Run by web/ci/package.sh on each shipped tr.po before msgfmt. Renames the game
(Vesnot / Wesnoth -> Anadolu, with Turkish suffixes) and renames races to the
peoples of the Anadolu era. The repository's .po files stay untouched.
"""
import re, sys

# race names, matched on the msgid
MSGID = {
    "race^Elf": "Peri", "race+female^Elf": "Peri", "race^Elves": "Periler",
    "race^Drake": "Evren", "race+female^Drake": "Evren", "race^Drakes": "Evrenler",
    "race^Dwarf": "Dağ Halkı", "race+female^Dwarf": "Dağ Halkı", "race^Dwarves": "Dağ Halkı",
    "race^Dunefolk Human": "Türkmen", "race+female^Dunefolk Human": "Türkmen", "race+plural^Dunefolk": "Türkmenler",
    "race^Orc": "Dev", "race+female^Orc": "Dev", "race^Orcs": "Devler",
    "race^Troll": "Tepegöz", "race+female^Troll": "Tepegöz", "race^Trolls": "Tepegözler",
    "race^Undead": "Albız", "race+female^Undead": "Albız", "race+plural^Undead": "Albızlar",
    "race^Naga": "Yılan Soylu", "race+female^Naga": "Yılan Soylu", "race^Nagas": "Yılan Soylular",
    "race^Ogre": "Dev Ana", "race+female^Ogre": "Dev Ana", "race^Ogres": "Dev Analar",
    "race^Merman": "Su İyesi", "race^Mermaid": "Su İyesi", "race^Merfolk": "Su İyeleri",
    "race^Wose": "Ulu Ağaç", "race^Woses": "Ulu Ağaçlar",
    # the version line on the title screen
    "Version $version": "Erken sürüm",
}

# Vesnot/Wesnoth + apostrophe + Turkish suffix -> Anadolu + apostrophe + suffix (vowel harmony of "Anadolu")
SUFFIX = {"un": "nun", "ın": "nun", "nun": "nun", "u": "yu", "ı": "yu", "yu": "yu", "ta": "da", "da": "da",
          "tan": "dan", "dan": "dan", "a": "ya", "e": "ya", "ya": "ya", "la": "yla", "yla": "yla",
          "taki": "daki", "daki": "daki", "tır": "dur", "tir": "dur", "dur": "dur", "dir": "dur"}

def rename(s):
    s = s.replace("The Battle for Wesnoth", "Anadolu").replace("Battle for Wesnoth", "Anadolu")
    s = re.sub(r"Vesnot Savaşı(['’])(n[ıi]n|nda|na|nı|ndan)", lambda m: "Anadolu" + m.group(1) + {"nın": "nun", "nin": "nun", "nda": "da", "na": "ya", "nı": "yu", "ndan": "dan"}[m.group(2)], s)
    s = s.replace("Vesnot Savaşı", "Anadolu")
    s = re.sub(r"(?:Vesnot|Wesnoth)(['’])(\w+)", lambda m: "Anadolu" + m.group(1) + SUFFIX.get(m.group(2), m.group(2)), s)
    s = re.sub(r"Vesnotlu", "Anadolulu", s)
    s = re.sub(r"\b(?:Vesnot|Wesnoth)\b", "Anadolu", s)
    return s

def unq(block):
    return "".join(re.findall(r'"((?:[^"\\]|\\.)*)"', block))

def main(src, dst):
    text = open(src, encoding="utf-8").read()
    out = []
    # entries are separated by blank lines
    for entry in text.split("\n\n"):
        m = re.search(r'^msgid ((?:".*"\n?)+)', entry, re.M)
        msgid = unq(m.group(1)) if m else None
        if msgid in MSGID and "msgid_plural" not in entry:
            entry = re.sub(r'^msgstr (?:".*"\n?)+', 'msgstr "%s"\n' % MSGID[msgid], entry + "\n", flags=re.M).rstrip("\n")
            entry = entry.replace("#, fuzzy\n", "")
        elif msgid:
            def fix(mm):
                lines = re.findall(r'"(?:[^"\\]|\\.)*"', mm.group(2))
                return mm.group(1) + "\n".join(rename(l) for l in lines)
            entry = re.sub(r'^(msgstr(?:\[\d+\])? )((?:".*"\n?)+)', lambda mm: fix(mm) + "\n", entry + "\n", flags=re.M).rstrip("\n")
        out.append(entry)
    open(dst, "w", encoding="utf-8").write("\n\n".join(out))

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
