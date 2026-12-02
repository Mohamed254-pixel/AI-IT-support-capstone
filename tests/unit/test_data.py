import json

import pytest
from pydantic import ValidationError

from backend.data_engineering.generate import generate_records, write_dataset
from backend.data_engineering.validation import validate_dataset
from backend.domain import Category
from backend.rag.chunking import chunk_document
from backend.rag.embeddings import validate_vectors
from backend.schemas import FeedbackCreate, SyntheticArticle, SyntheticTicket, TicketUpdate


def test_reproducible_dataset_and_fixed_counts(tmp_path):
    records = generate_records()
    assert {key: len(value) for key, value in records.items()} == {
        "users": 20,
        "tickets": 200,
        "logs": 150,
        "knowledge": 18,
        "evaluation": 25,
    }
    assert records == generate_records()
    assert records["tickets"] != generate_records(99)["tickets"]
    first = write_dataset(tmp_path / "one")
    assert first == write_dataset(tmp_path / "two")
    assert all(row["synthetic"] for rows in records.values() for row in rows)
    assert {row["category"] for row in records["tickets"]} == {item.value for item in Category}
    assert len({row["id"] for row in records["tickets"]}) == 200


def test_validation_normalization_and_identical_duplicates(tmp_path):
    write_dataset(tmp_path / "raw")
    path = tmp_path / "raw/tickets.jsonl"
    rows = path.read_text().splitlines()
    row = json.loads(rows[0])
    row["category"] = " vpn "
    row["status"] = row["status"].lower().replace(" ", "_")
    rows[0] = json.dumps(row)
    path.write_text("\n".join(rows + [rows[0]]) + "\n")
    records, report = validate_dataset(tmp_path / "raw", tmp_path / "processed")
    assert len(records["tickets"]) == 200
    assert report["duplicates"]["tickets"] == 1
    assert report["errors"] == []
    assert records["tickets"][0].category == Category.VPN
    assert (tmp_path / "processed/validation_report.json").exists()


@pytest.mark.parametrize(
    "field,value",
    [
        ("category", "Invalid"),
        ("createdAt", "2039-01-01T00:00:00Z"),
        ("createdAt", "2026-11-01T10:00:00"),
        ("title", " "),
        ("synthetic", False),
        ("updatedAt", "2020-01-01T00:00:00Z"),
    ],
)
def test_reject_invalid_records(field, value):
    row = generate_records()["tickets"][0]
    row[field] = value
    with pytest.raises(ValidationError):
        SyntheticTicket.model_validate(row)


def test_conflicting_duplicates_and_errors_are_sanitized(tmp_path):
    write_dataset(tmp_path)
    path = tmp_path / "tickets.jsonl"
    record = json.loads(path.read_text().splitlines()[0])
    record["description"] = "conflicting-content-must-not-appear-in-report"
    with path.open("a") as stream:
        stream.write(json.dumps(record) + "\nnot-json-private-content\n")
    _, report = validate_dataset(tmp_path)
    assert {row["code"] for row in report["errors"]} == {"conflicting_duplicate", "invalid_json"}
    assert "private-content" not in json.dumps(report)
    assert "conflicting-content" not in json.dumps(report)


def test_missing_user_reference_and_missing_file(tmp_path):
    write_dataset(tmp_path)
    (tmp_path / "users.jsonl").unlink()
    records, report = validate_dataset(tmp_path)
    assert records["tickets"] == []
    assert any(error["code"] == "missing_file" for error in report["errors"])
    assert any(error["code"] == "missing_reference" for error in report["errors"])


def test_chunk_overlap_stable_ids_and_approval():
    article = SyntheticArticle.model_validate(generate_records()["knowledge"][0])
    chunks = chunk_document(article, size=40, overlap=8)
    assert chunks == chunk_document(article, size=40, overlap=8)
    bodies = [chunk.text.split("\n\n", 1)[1].split() for chunk in chunks]
    assert bodies[0][-8:] == bodies[1][:8]
    assert len({chunk.id for chunk in chunks}) == len(chunks)
    with pytest.raises(ValueError):
        chunk_document(article, size=10, overlap=10)
    article.approved = False
    with pytest.raises(ValueError):
        chunk_document(article)


def test_vector_shape_and_finite_values():
    import numpy as np

    assert validate_vectors(np.ones((2, 384)), 2).shape == (2, 384)
    with pytest.raises(ValueError):
        validate_vectors(np.ones((1, 768)), 1)
    with pytest.raises(ValueError):
        validate_vectors(np.full((1, 384), float("nan")), 1)
    with pytest.raises(ValueError):
        validate_vectors(np.zeros((1, 384)), 1)


def test_updates_and_feedback_validation():
    for payload in [{}, {"status": None}, {"userId": "untrusted"}]:
        with pytest.raises(ValidationError):
            TicketUpdate.model_validate(payload)
    for payload in [
        {"rating": 6, "resolutionOutcome": "Resolved", "interactionRef": "abc"},
        {"rating": 3, "resolutionOutcome": "Resolved"},
    ]:
        with pytest.raises(ValidationError):
            FeedbackCreate.model_validate(payload)
