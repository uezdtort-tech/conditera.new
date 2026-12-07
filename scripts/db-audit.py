#!/usr/bin/env python3
"""
Аудит БД Conditera: полная карта фактических таблиц, колонок, индексов, FK,
триггеров и обращений приложения.

Источники:
  1. prisma/schema.prisma  — каноническая схема (модели, поля, индексы, FK, onDelete)
  2. db/custom.db (SQLite) — фактическая база (таблицы, индексы, триггеры, представления)
  3. src/**                — обращения приложения (prisma.<model>., @@unique-зависимости)

Выход: docs/domain/db-map.md (полная карта) + docs/domain/db-map.json (машиночитаемо).
"""
import re
import json
import sqlite3
import subprocess
from pathlib import Path
from collections import defaultdict

ROOT = Path(__file__).resolve().parent.parent
SCHEMA = (ROOT / "prisma" / "schema.prisma").read_text(encoding="utf-8")
OUT_MD = ROOT / "docs" / "domain" / "db-map.md"
OUT_JSON = ROOT / "docs" / "domain" / "db-map.json"
DB_PATH = ROOT / "db" / "custom.db"

# ---------------------------------------------------------------- prisma parse
SCALAR_TYPES = {"String", "Int", "Float", "Boolean", "DateTime", "Json", "Bytes", "Decimal", "BigInt"}

def parse_prisma(text: str) -> dict:
    models = {}
    enums = {}
    for m in re.finditer(r"enum\s+(\w+)\s*\{([^}]*)\}", text):
        enums[m.group(1)] = [v.strip().split("//")[0].strip() for v in m.group(2).strip().splitlines() if v.strip() and not v.strip().startswith("//")]
    for m in re.finditer(r"model\s+(\w+)\s*\{([^}]*)\}", text):
        name, body = m.group(1), m.group(2)
        fields = []
        indexes = []
        for line in body.splitlines():
            line = line.strip()
            if not line or line.startswith("//"):
                continue
            idx = re.match(r"@@(index|unique)\(\[([^\]]+)\]\)", line)
            if idx:
                indexes.append({"type": idx.group(1), "fields": [f.strip() for f in idx.group(2).split(",")]})
                continue
            if line.startswith("@@"):
                continue
            f = re.match(r"(\w+)\s+(\??[\w\[\]]+)\s*(.*)", line)
            if not f:
                continue
            fname, ftype, attrs = f.group(1), f.group(2), f.group(3)
            is_rel = ftype[0].isupper() and ftype not in SCALAR_TYPES
            f_default = (re.search(r"@default\(([^)]*\)?[^)]*)\)", attrs) or [None, None])[1] if "@default(" in attrs else None
            field = {
                "name": fname,
                "type": None if is_rel else ftype,
                "relation": {"model": ftype, "fields": None, "references": None, "onDelete": None} if is_rel else None,
                "id": "@id" in attrs,
                "unique": "@unique" in attrs,
                "default": f_default if not (f_default or "").endswith("(") else f_default + ")",
                "nullable": "?" in ftype,
                "updatedAt": "@updatedAt" in attrs,
            }
            rel = re.search(r"@relation\(([^)]*)\)", attrs)
            if is_rel and rel:
                rattrs = rel.group(1)
                fields_pair = re.search(r"fields:\s*\[([^\]]+)\]", rattrs)
                refs_pair = re.search(r"references:\s*\[([^\]]+)\]", rattrs)
                field["relation"] = {
                    "model": ftype,
                    "name": (re.search(r'"([^"]+)"', rattrs) or [None, None])[1],
                    "fields": [x.strip() for x in fields_pair.group(1).split(",")] if fields_pair else [],
                    "references": [x.strip() for x in refs_pair.group(1).split(",")] if refs_pair else [],
                    "onDelete": (re.search(r"onDelete:\s*(\w+)", rattrs) or [None, None])[1],
                }
            fields.append(field)
        models[name] = {"fields": fields, "indexes": indexes}
    return {"models": models, "enums": enums}

# ---------------------------------------------------------------- sqlite facts
def sqlite_facts(path: Path) -> dict:
    if not path.exists():
        return {"tables": {}, "views": [], "triggers": [], "error": "БД отсутствует"}
    con = sqlite3.connect(str(path))
    cur = con.cursor()
    meta = con.cursor()
    tables = {}
    table_rows = meta.execute("SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_migrations'").fetchall()
    for name, sql in table_rows:
        cols = []
        for cid, cname, ctype, notnull, dflt, pk in cur.execute(f'PRAGMA table_info("{name}")'):
            cols.append({"name": cname, "type": ctype, "notnull": bool(notnull), "default": dflt, "pk": bool(pk)})
        fks = []
        for fk in cur.execute(f'PRAGMA foreign_key_list("{name}")').fetchall():
            # (id, seq, table, from, to, on_update, on_delete, match)
            fks.append({"from": fk[3], "table": fk[2], "to": fk[4], "onDelete": fk[6]})
        idxs = []
        for ilist in cur.execute(f'PRAGMA index_list("{name}")').fetchall():
            iname = ilist[1]
            iunique = ilist[2]
            if iname.startswith("sqlite_"):
                continue
            icols = [r[2] for r in cur.execute(f'PRAGMA index_info("{iname}")')]
            idxs.append({"name": iname, "unique": bool(iunique), "columns": icols})
        try:
            count = cur.execute(f'SELECT COUNT(*) FROM "{name}"').fetchone()[0]
        except Exception:
            count = None
        tables[name] = {"columns": cols, "foreignKeys": fks, "indexes": idxs, "rows": count, "ddl": sql}
    views = [r[0] for r in cur.execute("SELECT name FROM sqlite_master WHERE type='view'")]
    triggers = []
    for (tname, tsql,) in cur.execute("SELECT name, sql FROM sqlite_master WHERE type='trigger'"):
        triggers.append({"name": tname, "sql": tsql})
    con.close()
    return {"tables": tables, "views": views, "triggers": triggers}

# ---------------------------------------------------------------- app usage
def app_usage(model_names):
    usage = {m: defaultdict(int) for m in model_names}
    files = [str(p) for p in (ROOT / "src").rglob("*") if p.suffix in {".ts", ".tsx"}]
    per_model_files = {m: set() for m in model_names}
    camel = {m: m[0].lower() + m[1:] for m in model_names}
    for fpath in files:
        try:
            content = (ROOT / fpath).read_text(encoding="utf-8")
        except Exception:
            continue
        for m in model_names:
            hits = re.findall(rf"\.{camel[m]}\.(\w+)\(", content)
            if hits:
                usage[m]["total"] += len(hits)
                per_model_files[m].add(fpath)
                for h in hits:
                    usage[m][f"call:{h}"] += 1
    return usage, per_model_files

def main():
    prisma = parse_prisma(SCHEMA)
    sq = sqlite_facts(DB_PATH)
    usage, files = app_usage(list(prisma["models"].keys()))

    out_json = {
        "generatedAt": "2026-12-07",
        "prismaModels": prisma["models"],
        "prismaEnums": prisma["enums"],
        "sqlite": {"tables": {k: {kk: vv for kk, vv in v.items() if kk != "ddl"} for k, v in sq["tables"].items()}, "views": sq["views"], "triggers": sq["triggers"]},
        "appUsage": {m: dict(u) for m, u in usage.items()},
    }
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(out_json, ensure_ascii=False, indent=1), encoding="utf-8")

    lines = []
    lines.append("# Карта БД Conditera (фактическая)\n")
    lines.append(f"Дата: 2026-12-07 · моделей в схеме: {len(prisma['models'])} · таблиц в БД: {len(sq['tables'])} · триггеров: {len(sq['triggers'])} · представлений: {len(sq['views'])}\n")
    lines.append("Сгенерировано scripts/db-audit.py из prisma/schema.prisma, db/custom.db и обращений src/**. Машиночитаемая версия: db-map.json.\n")

    lines.append("## Сводка расхождений схема ↔ фактическая БД\n")
    model_tables = {}
    for name in prisma["models"]:
        tbl = re.search(rf"model\s+{name}\s+\w*\s*\{{", SCHEMA)
        model_tables[name] = name  # Prisma mapping (@@map) не используется — имена совпадают
    missing = [n for n in prisma["models"] if n not in sq["tables"]]
    extra = [t for t in sq["tables"] if t not in prisma["models"]]
    lines.append(f"- Модели без таблицы в БД: **{missing or 'нет'}**")
    lines.append(f"- Таблицы без модели (legacy): **{extra or 'нет'}**")
    trig_txt = f"{len(sq['triggers'])} шт.: {', '.join(t['name'] for t in sq['triggers'])}" if sq["triggers"] else "нет (инварианты держит приложение и транзакции)"
    lines.append(f"- Триггеры: {trig_txt}")
    lines.append(f"- Представления: {sq['views'] or 'нет'}\n")

    lines.append("## Модели\n")
    for name, model in prisma["models"].items():
        tbl = sq["tables"].get(name, {})
        nfields = len([f for f in model["fields"] if f["type"]])
        rels = [f for f in model["fields"] if f["relation"] and f["relation"]["fields"]]
        lines.append(f"### {name} · полей {nfields} · связей {len(rels)} · строк в БД {tbl.get('rows', '—')}\n")
        for f in model["fields"]:
            if f["type"] is None:
                continue
            flags = []
            if f["id"]: flags.append("PK")
            if f["unique"]: flags.append("UNIQUE")
            if f["nullable"]: flags.append("NULL")
            if f["updatedAt"]: flags.append("@upd")
            if f["default"]: flags.append(f"default={f['default']}")
            lines.append(f"- `{f['name']}` {f['type']} {' · '.join(flags)}".rstrip())
        for r in rels:
            rel = r["relation"]
            lines.append(f"- `{r['name']}` → **{rel['model']}** ({','.join(rel['fields'])} ↔ {','.join(rel['references'])}) onDelete={rel['onDelete'] or 'restrict'}")
        for ix in model["indexes"]:
            fields_txt = ", ".join(ix["fields"])
            kind = "UNIQUE" if ix["type"] == "unique" else "INDEX"
            lines.append(f"- @@{kind} ({fields_txt})")
        tbl_indexes = [i for i in tbl.get("indexes", []) if not i["name"].startswith("sqlite_")]
        if tbl_indexes:
            unique_db = [i for i in tbl_indexes if i["unique"]]
            if unique_db:
                lines.append(f"- Уникальные индексы в БД: {', '.join(i['name'] for i in unique_db)}")
        u = usage.get(name, {})
        total = u.pop("total", 0)
        lines.append(f"- Обращения приложения: **{total}** вызовов в {len(files.get(name, set()))} файлах")
        top = sorted(((k.replace('call:', ''), v) for k, v in u.items()), key=lambda kv: -kv[1])[:8]
        if top:
            lines.append(f"- Ключевые операции: {', '.join(f'{op}×{n}' for op, n in top)}")
        lines.append("")

    lines.append("## Перечисления (enum)\n")
    for ename, vals in prisma["enums"].items():
        lines.append(f"- **{ename}**: {', '.join(vals)}")
    lines.append("")

    lines.append("## Триггеры (фактическая БД)\n")
    if sq["triggers"]:
        for t in sq["triggers"]:
            lines.append(f"### {t['name']}\n```sql\n{t['sql']}\n```\n")
    else:
        lines.append("Триггеров нет: инварианты (CAS-переходы статусов, идемпотентность проводок, дедуп событий) удерживают транзакции приложения и уникальные индексы. На PostgreSQL-проде рекомендуется часть из них перенести в EXCLUSION-констрейнты и триггеры (см. db-canonical-model.md).\n")

    OUT_MD.parent.mkdir(parents=True, exist_ok=True)
    OUT_MD.write_text("\n".join(lines), encoding="utf-8")
    print(f"OK: {OUT_MD}")
    print(f"OK: {OUT_JSON}")
    print(f"модели: {len(prisma['models'])}, таблицы: {len(sq['tables'])}, расхождения: модели без таблицы {missing}, таблицы без модели {extra}")

if __name__ == "__main__":
    main()
