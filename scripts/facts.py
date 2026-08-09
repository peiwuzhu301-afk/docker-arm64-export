"""facts.py — 把 profile.yaml + resume.md 预处理成结构化 facts.json。

LLM 不再读取整份 resume/profile 做字段判断；普通字段由本脚本一次性解析，
填表时适配器直接从 facts.json 取值。运行：
    python scripts/facts.py
输出：facts.json（项目根目录）
"""
from __future__ import annotations

import json
import re
from datetime import datetime
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
PROFILE = ROOT / "profile.yaml"
RESUME = ROOT / "resume.md"
OUT = ROOT / "facts.json"


def load_profile() -> dict:
    return yaml.safe_load(PROFILE.read_text(encoding="utf-8")) or {}


# ---------------- resume.md ----------------
def split_sections(md: str) -> dict[str, str]:
    """按 ## 二级标题切分。"""
    sections: dict[str, str] = {}
    cur: str | None = None
    buf: list[str] = []
    for line in md.splitlines():
        if line.startswith("## "):
            if cur is not None:
                sections[cur] = "\n".join(buf)
            cur = line[3:].strip()
            buf = []
        else:
            buf.append(line)
    if cur is not None:
        sections[cur] = "\n".join(buf)
    return sections


def parse_entries(body: str) -> list[dict]:
    """按 ### 标题切分一个二级章节为条目。"""
    entries: list[dict] = []
    cur_title: str | None = None
    buf: list[str] = []
    for line in body.splitlines():
        if line.startswith("### "):
            if cur_title is not None:
                entries.append({"name": cur_title, "text": "\n".join(buf)})
            cur_title = line[4:].strip()
            buf = []
        else:
            buf.append(line)
    if cur_title is not None:
        entries.append({"name": cur_title, "text": "\n".join(buf)})
    return entries


def field(entry: dict, key: str) -> str:
    m = re.search(rf"^-\s*{re.escape(key)}:\s*(.*)$", entry.get("text", ""), re.M)
    return m.group(1).strip() if m else ""


def highlights(entry: dict) -> list[str]:
    out: list[str] = []
    text = entry.get("text", "")
    in_hl = False
    for line in text.splitlines():
        if line.strip().startswith("- Highlights:"):
            in_hl = True
            continue
        if in_hl:
            if line.strip().startswith("- ") and not line.strip().startswith("- Title"):
                out.append(line.strip()[2:].strip())
            elif line.strip() and not line.strip().startswith("-"):
                out[-1] = out[-1] + " " + line.strip()
    return [h for h in out if h]


def jsonable(o):
    """递归把 date/datetime 等转为字符串，保证可 JSON 序列化。"""
    if isinstance(o, (datetime,)):
        return o.strftime("%Y-%m-%d")
    if hasattr(o, "isoformat"):
        return o.isoformat()
    if isinstance(o, dict):
        return {k: jsonable(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [jsonable(v) for v in o]
    return o


def trunc(s: str, n: int) -> str:
    s = s.strip()
    return s if len(s) <= n else s[: n - 1] + "…"


def month_or_present(end: str, today: datetime) -> str:
    e = end.strip()
    if e in ("至今", "Present", "present", ""):
        return today.strftime("%Y-%m")
    return e


def build_education(profile: dict, resume_sections: dict) -> list[dict]:
    depts = {e["school"]: e.get("department") for e in profile.get("education", []) or []}
    cult = {e["school"]: e.get("cultivation_method") for e in profile.get("education", []) or []}
    degree_map = {"硕士": "硕士研究生", "硕士研究生": "硕士研究生", "本科": "本科", "学士": "本科", "博士": "博士研究生"}
    out = []
    for ent in parse_entries(resume_sections.get("Education", "")):
        school = ent["name"].strip()
        degree_raw = field(ent, "Degree")
        end = field(ent, "End") or field(ent, "End/Graduation") or field(ent, "Graduation")
        out.append(
            {
                "degree": degree_map.get(degree_raw, degree_raw),
                "school": school,
                "major": field(ent, "Major"),
                "department": depts.get(school),
                "cultivation": cult.get(school),
                "start": field(ent, "Start"),
                "end": end,
            }
        )
    # 按入学时间升序，保证"本科在前、硕士在后"（联想表单强制本科优先）
    out.sort(key=lambda e: e["start"] or "")
    return out


def build_internships(resume_sections: dict, today: datetime) -> list[dict]:
    out = []
    for ent in parse_entries(resume_sections.get("Experience", "")):
        start = field(ent, "Start")
        end_raw = field(ent, "End")
        hl = highlights(ent)
        out.append(
            {
                "company": ent["name"].strip(),
                "position": field(ent, "Title"),
                "industry": "IT/互联网",  # 本简历经历均为互联网/软硬件公司
                "start": start,
                "end": month_or_present(end_raw, today),
                "present": end_raw in ("至今", "Present", "present", ""),
                "description": trunc("；".join(hl), 600) if hl else "",
            }
        )
    return out


def build_projects(resume_sections: dict) -> list[dict]:
    out = []
    for ent in parse_entries(resume_sections.get("Projects", "")):
        dates = field(ent, "Dates")
        m = re.search(r"(\d{4}-\d{2})\s*(?:—|-|~)\s*(\d{4}-\d{2}|\S*)", dates)
        start = m.group(1) if m else ""
        end_raw = m.group(2) if m else ""
        end = "至今" if end_raw in ("至今", "Present") else end_raw
        hl = highlights(ent)
        role = trunc(hl[0], 300) if hl else trunc(field(ent, "Description"), 300)
        rest = trunc("；".join(hl[1:]), 600) if len(hl) > 1 else ""
        out.append(
            {
                "name": ent["name"].strip(),
                "start": start,
                "end": end,
                "role": role,
                "description": rest or trunc(field(ent, "Description"), 600),
            }
        )
    return out


def main() -> None:
    profile = load_profile()
    sections = split_sections(RESUME.read_text(encoding="utf-8"))
    today = datetime.now()

    personal = profile["personal"]
    prefs = profile["preferences"]
    defaults = profile["application_defaults"]
    eng = profile.get("english_skills", {})
    skills = profile.get("skills", {})

    facts = {
        "personal": {
            "preferred_name": personal.get("preferred_name"),
            "last_name": (personal.get("preferred_name") or "")[:1],
            "first_name": (personal.get("preferred_name") or "")[1:],
            "gender": personal.get("gender"),
            "birth_date": personal.get("birth_date"),
            "country_form": profile.get("address", {}).get("country_for_form", "中国大陆"),
        "id_card_type": (personal.get("id_card") or {}).get("type"),
        "id_card_number": str((personal.get("id_card") or {}).get("number") or ""),
        "work_locations": prefs.get("desired_work_locations") or [],
        "email": personal.get("email"),
        "phone": str(personal.get("phone") or ""),
            "wechat": None,
            "accept_adjustment": bool(prefs.get("accept_job_adjustment")),
            "job_type_1": prefs.get("acceptable_job_type_1"),
            "job_type_2": prefs.get("acceptable_job_type_2"),
            "campus_ambassador": "无" if defaults.get("campus_ambassador") is False else None,
            "lenovo_internship": bool(defaults.get("previously_interned_at_company")),
            "relative_at_lenovo": bool(defaults.get("relatives_at_company")),
        },
        "english": {"level": eng.get("level"), "score": eng.get("score")},
        "programming": skills.get("programming_languages") or [],
        "it_skills": skills.get("it_skills") or [],
        "info_source": profile.get("info_source"),
        "self_evaluation": profile.get("self_evaluation", "").strip(),
        "education": build_education(profile, sections),
        "internships": build_internships(sections, today),
        "projects": build_projects(sections),
        "resume_upload": str((profile.get("documents") or {}).get("resume", "resume.pdf")),
    }

    OUT.write_text(json.dumps(jsonable(facts), ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"facts.json written: {OUT} ({len(OUT.read_text(encoding='utf-8'))} bytes)")
    print("education:", len(facts["education"]), "internships:", len(facts["internships"]), "projects:", len(facts["projects"]))


if __name__ == "__main__":
    main()
