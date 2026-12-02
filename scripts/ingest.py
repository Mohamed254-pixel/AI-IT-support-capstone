"""Validate and atomically load PostgreSQL records and pgvector embeddings."""

import argparse
import json
from pathlib import Path

from backend.data_engineering.pipeline import run_pipeline
from backend.db.session import get_engine
from backend.rag.retriever import get_retriever


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=Path("data/raw/synthetic"))
    parser.add_argument("--processed", type=Path, default=Path("data/processed/synthetic"))
    args = parser.parse_args()
    report = run_pipeline(get_engine(), get_retriever(), args.source, args.processed)
    print(json.dumps(report, indent=2))
    if report["status"] != "completed":
        raise SystemExit(2)


if __name__ == "__main__":
    main()
