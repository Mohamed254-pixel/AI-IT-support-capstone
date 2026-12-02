"""Validate synthetic JSONL without recording rejected content in error reports."""

import json
from pathlib import Path

from pydantic import ValidationError

from backend.schemas import (
    EvaluationScenario,
    SyntheticArticle,
    SyntheticLog,
    SyntheticTicket,
    SyntheticUser,
)

RECORD_TYPES = {
    "users": SyntheticUser,
    "tickets": SyntheticTicket,
    "logs": SyntheticLog,
    "knowledge": SyntheticArticle,
    "evaluation": EvaluationScenario,
}
ALIASES = {
    "category": {
        "vpn": "VPN",
        "wifi": "Wi-Fi",
        "wi-fi": "Wi-Fi",
        "wi fi": "Wi-Fi",
        "password": "Password",
        "email": "Email",
        "outlook": "Email",
        "software": "Software",
        "hardware": "Hardware",
    },
    "status": {
        "open": "Open",
        "in progress": "In progress",
        "resolved": "Resolved",
        "escalated": "Escalated",
    },
    "priority": {value.lower(): value for value in ["Low", "Medium", "High", "Urgent"]},
    "severity": {value.lower(): value for value in ["Info", "Warning", "Error"]},
    "role": {"employee": "Employee", "support": "Support"},
}


def normalize(record: dict) -> dict:
    result = dict(record)
    for key, aliases in ALIASES.items():
        value = result.get(key)
        if isinstance(value, str):
            canonical = value.strip().replace("_", " ").lower()
            result[key] = aliases.get(canonical, value.strip())
    return result


def validate_dataset(source: Path, processed: Path | None = None) -> tuple[dict, dict]:
    records = {name: [] for name in RECORD_TYPES}
    report = {"valid": {}, "duplicates": {}, "errors": []}
    for name, schema in RECORD_TYPES.items():
        seen = {}
        report["duplicates"][name] = 0
        path = source / f"{name}.jsonl"
        if not path.is_file():
            report["errors"].append({"file": name, "line": 0, "code": "missing_file"})
            continue
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            try:
                raw = json.loads(line)
                if not isinstance(raw, dict):
                    raise ValueError("Expected a JSON object")
                record = schema.model_validate(normalize(raw))
                canonical = record.model_dump_json()
                key = str(record.id)
                if key in seen:
                    if seen[key] != canonical:
                        report["errors"].append(
                            {"file": name, "line": number, "code": "conflicting_duplicate"}
                        )
                    else:
                        report["duplicates"][name] += 1
                    continue
                seen[key] = canonical
                records[name].append(record)
            except ValidationError as error:
                report["errors"].append(
                    {
                        "file": name,
                        "line": number,
                        "code": "invalid_record",
                        "fields": [".".join(map(str, item["loc"])) for item in error.errors()],
                    }
                )
            except (ValueError, TypeError):
                report["errors"].append({"file": name, "line": number, "code": "invalid_json"})
    users = {record.id for record in records["users"]}
    articles = {record.id for record in records["knowledge"]}
    for name, valid in [
        ("tickets", lambda item: item.user_id in users),
        ("evaluation", lambda item: set(item.relevant_document_ids) <= articles),
    ]:
        kept = []
        for record in records[name]:
            if valid(record):
                kept.append(record)
            else:
                report["errors"].append({"file": name, "line": 0, "code": "missing_reference"})
        records[name] = kept
    report["valid"] = {name: len(rows) for name, rows in records.items()}
    if processed:
        processed.mkdir(parents=True, exist_ok=True)
        for name, rows in records.items():
            (processed / f"{name}.jsonl").write_text(
                "".join(row.model_dump_json(by_alias=True) + "\n" for row in rows),
                encoding="utf-8",
            )
        (processed / "validation_report.json").write_text(
            json.dumps(report, indent=2) + "\n", encoding="utf-8"
        )
    return records, report
