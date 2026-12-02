"""Measure retrieval; does not call a language model or report generated-answer quality."""

import argparse
import json
from pathlib import Path

from backend.rag.evaluate import evaluate_retrieval
from backend.rag.retriever import get_retriever
from backend.schemas import EvaluationScenario


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--scenarios", type=Path, default=Path("data/processed/synthetic/evaluation.jsonl")
    )
    parser.add_argument("--output", type=Path, default=Path("data/reports/retrieval.json"))
    args = parser.parse_args()
    scenarios = [
        EvaluationScenario.model_validate_json(line)
        for line in args.scenarios.read_text().splitlines()
    ]
    report = evaluate_retrieval(get_retriever(), scenarios)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps({key: value for key, value in report.items() if key != "details"}, indent=2))


if __name__ == "__main__":
    main()
