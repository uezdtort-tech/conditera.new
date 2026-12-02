# -*- coding: utf-8 -*-
"""Парсер «Начинки.xlsx» -> prisma/fillings-cards.json

Лист «упрощенный»: Состав + Технология для каждой из 46 позиций.
Лист «Полный вариант»: полные производственные карты (компоненты с
граммовками + шаги технологического процесса) для детальных позиций;
позиции 26+ идут в компактном формате (Состав/Технология одной строкой).
"""
import json
import re

import openpyxl

FILE = "/home/z/my-project/upload/Начинки.xlsx"

wb = openpyxl.load_workbook(FILE, data_only=True)


def sheet_lines(name):
    ws = wb[name]
    out = []
    for row in ws.iter_rows(values_only=True):
        v = row[0]
        if v is not None and str(v).strip():
            out.append(str(v).strip())
    return out


# ---------- Лист «упрощенный» ----------
simple_cards = {}
cur = None
for line in sheet_lines("упрощенный"):
    if line.startswith("Рекомендации"):
        break  # хвостовые пункты «1. Стабилизация…» не являются картами
    m = re.match(r"^(\d+)\.\s*(.+)$", line)
    if m:
        num = int(m.group(1))
        name = re.sub(r"^Начинка:\s*", "", m.group(2).strip())
        cur = {"num": num, "name": name, "composition": "", "technology": ""}
        simple_cards[num] = cur
        continue
    if cur is None:
        continue
    if line.startswith("Состав:"):
        cur["composition"] = line[len("Состав:"):].strip()
    elif line.startswith("Технология:"):
        cur["technology"] = line[len("Технология:"):].strip()
    elif cur["composition"] and not cur["technology"]:
        cur["composition"] += " " + line

# ---------- Лист «Полный вариант» ----------
full_cards = []
cur = None
section = "intro"  # intro | components | steps
RECOMMEND = re.compile(r"^Рекомендации")
HEADER = re.compile(r"^(\d+)\.\s*(?:Начинка:\s*)?(.+)$")

for line in sheet_lines("Полный вариант"):
    if RECOMMEND.match(line):
        if cur:
            full_cards.append(cur)
        cur = None
        continue

    # Заголовок новой позиции: явный префикс «Начинка:» либо номер,
    # следующий за текущей картой, пока карта ещё «пустая» (section=intro).
    # Шаги детальных карт идут нумерацией 1..4 после «Технологического
    # процесса» (section=steps), поэтому ложных срабатываний нет.
    m = HEADER.match(line)
    is_header = bool(
        m
        and not line.startswith("Состав:")
        and not line.startswith("Технология:")
        and (
            "Начинка:" in line
            # карта ещё «пустая» (только что началась)
            or (cur is not None and section == "intro" and int(m.group(1)) == cur["num"] + 1)
            # предыдущая карта была компактной (состав+технология, без
            # производственной карты) и полностью завершена
            or (
                cur is not None
                and cur["cardTitle"] == ""
                and cur["composition"]
                and cur["technology"]
                and int(m.group(1)) == cur["num"] + 1
            )
        )
    )
    if is_header:
        if cur:
            full_cards.append(cur)
        cur = {
            "num": int(m.group(1)),
            "name": m.group(2).strip(),
            "intro": "",
            "cardTitle": "",
            "composition": "",
            "technology": "",
            "components": [],
            "steps": [],
            "notes": [],
        }
        section = "intro"
        continue

    if cur is None:
        continue

    # Компактный формат позиций 26+: «Состав: …» / «Технология: …» одной строкой
    if line.startswith("Производственная карта"):
        cur["cardTitle"] = line
        continue
    if line in ("Состав:", "Состав"):
        section = "components"
        continue
    if line.startswith("Состав:"):
        cur["composition"] = line[len("Состав:"):].strip()
        section = "compact_composition"
        continue
    if line.startswith("Технология:"):
        cur["technology"] = line[len("Технология:"):].strip()
        section = "steps"  # продолжение технологии дописываем как шаги-текст
        continue
    if line.startswith("Технологический процесс"):
        section = "steps"
        continue

    if section == "intro":
        cur["intro"] = (cur["intro"] + " " + line).strip()
    elif section == "components":
        if "—" in line:
            if cur["components"] and cur["components"][-1]["title"]:
                cur["components"][-1]["lines"].append(line)
            else:
                cur["components"].append({"title": "", "lines": [line]})
        else:
            cur["components"].append({"title": line.rstrip(":"), "lines": []})
    elif section == "compact_composition":
        cur["composition"] += " " + line
    elif section == "steps":
        if line.startswith(("Важно", "Примечание", "Рекомендация")):
            cur["notes"].append(line)
        else:
            cur["steps"].append(line)

if cur:
    full_cards.append(cur)

# ---------- Связка по номеру позиции ----------
result = []
for f in full_cards:
    s = simple_cards.get(f["num"], {})
    composition = f["composition"] or s.get("composition", "")
    technology = f["technology"] or s.get("technology", "")
    result.append({
        "num": f["num"],
        "name": f["name"],
        "intro": f["intro"],
        "composition": composition,
        "technology": technology,
        "cardTitle": f["cardTitle"],
        "components": [c for c in f["components"] if c["title"] or c["lines"]],
        "steps": f["steps"],
        "notes": f["notes"],
    })

missing_s = [f["num"] for f in full_cards if f["num"] not in simple_cards]
missing_c = [r["num"] for r in result if not r["composition"]]
missing_t = [r["num"] for r in result if not r["technology"]]
missing_steps = [r["num"] for r in result if not r["steps"] and not r["technology"]]
print("Полных карт:", len(full_cards), "| упрощённых:", len(simple_cards))
if missing_s:
    print("Нет упрощённых карт:", missing_s)
if missing_c:
    print("Нет состава:", missing_c)
if missing_t:
    print("Нет технологии:", missing_t)
if missing_steps:
    print("Ни шагов, ни технологии:", missing_steps)

with open("/home/z/my-project/prisma/fillings-cards.json", "w", encoding="utf-8") as fh:
    json.dump(result, fh, ensure_ascii=False, indent=1)
print("Записано prisma/fillings-cards.json, позиций:", len(result))
