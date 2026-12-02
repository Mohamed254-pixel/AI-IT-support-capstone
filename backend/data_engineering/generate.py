"""Generate deterministic original synthetic JSONL datasets; no live data access."""

import hashlib
import json
import random
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

from backend.data_engineering.knowledge import EVALUATION_QUERIES, GUIDES
from backend.domain import Category, Priority, Role, Severity, TicketStatus, assigned_team
from backend.schemas import (
    EvaluationScenario,
    SyntheticArticle,
    SyntheticLog,
    SyntheticTicket,
    SyntheticUser,
)

SEED = 254
BASE_TIME = datetime(2026, 11, 1, 9, tzinfo=UTC)


def generate_records(seed: int = SEED) -> dict[str, list[dict]]:
    rng = random.Random(seed)
    users = [
        SyntheticUser(
            id=uuid.UUID(int=i + 1),
            display_name=f"Synthetic Employee {i + 1:02d}",
            email=f"employee{i + 1:02d}@example.com",
            role=Role.EMPLOYEE,
            created_at=BASE_TIME - timedelta(days=30),
            synthetic=True,
        )
        for i in range(20)
    ]
    articles = [
        SyntheticArticle(
            id=f"kb-{slug}",
            title=title,
            category=category,
            summary=summary,
            content=f"Synthetic knowledge guide: {title}.\n\n{summary}\n\n"
            + "\n\n".join(steps)
            + "\n\nThis original synthetic guide provides general troubleshooting guidance, "
            "not company policy. Use approved support channels if the issue continues. "
            "Never share passwords, MFA codes, "
            "or private company documents in a support request.",
            steps=steps,
            source_reference=f"synthetic://knowledge/kb-{slug}",
            read_minutes=3,
            updated_at=BASE_TIME,
            approved=True,
            synthetic=True,
        )
        for slug, category, title, summary, steps in GUIDES
    ]
    tickets = []
    for i in range(200):
        article = articles[i % len(articles)]
        created = BASE_TIME + timedelta(minutes=rng.randrange(20 * 24 * 60))
        tickets.append(
            SyntheticTicket(
                id=f"IT-SYN-{i + 1:04d}",
                user_id=rng.choice(users).id,
                title=article.title,
                description=f"Synthetic support scenario {i + 1:03d}. {article.summary} "
                "The fictional employee reports this issue on a managed work device.",
                category=article.category,
                priority=rng.choice(list(Priority)),
                status=rng.choice(list(TicketStatus)),
                team=assigned_team(article.category),
                created_at=created,
                updated_at=created + timedelta(minutes=rng.randrange(1, 180)),
                synthetic=True,
            )
        )
    logs = [
        SyntheticLog(
            id=f"LOG-SYN-{i + 1:04d}",
            service=rng.choice(["Network", "VPN", "Email", "Authentication", "Support"]),
            severity=rng.choice(list(Severity)),
            error_code=f"SYN-{100 + i % 8}",
            description=f"Synthetic diagnostic event {i + 1:03d}: simulated service check; "
            "no live device accessed.",
            timestamp=BASE_TIME + timedelta(minutes=rng.randrange(20 * 24 * 60)),
            synthetic=True,
        )
        for i in range(150)
    ]
    evaluations = [
        EvaluationScenario(
            id=f"EVAL-{i + 1:03d}",
            query=query,
            relevant_document_ids=ids,
            synthetic=True,
        )
        for i, (query, ids) in enumerate(EVALUATION_QUERIES)
    ]
    records = {
        "users": users,
        "tickets": tickets,
        "logs": logs,
        "knowledge": articles,
        "evaluation": evaluations,
    }
    result = {
        name: [row.model_dump(mode="json", by_alias=True) for row in rows]
        for name, rows in records.items()
    }
    for name, rows in result.items():
        assert len({row["id"] for row in rows}) == len(rows), f"Duplicate IDs in {name}"
    assert {article.category for article in articles} == set(Category)
    return result


def write_dataset(output: Path, seed: int = SEED) -> dict:
    output.mkdir(parents=True, exist_ok=True)
    records = generate_records(seed)
    manifest = {"synthetic": True, "seed": seed, "generatorVersion": "1", "files": {}}
    for name, rows in records.items():
        payload = "".join(
            json.dumps(row, sort_keys=True, ensure_ascii=False) + "\n" for row in rows
        )
        (output / f"{name}.jsonl").write_text(payload, encoding="utf-8")
        manifest["files"][name] = {
            "count": len(rows),
            "sha256": hashlib.sha256(payload.encode()).hexdigest(),
        }
    (output / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest
