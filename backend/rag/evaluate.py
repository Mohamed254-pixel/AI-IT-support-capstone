"""Document-level Recall@k measured on explicit synthetic relevance judgments."""

from backend.schemas import EvaluationScenario


def evaluate_retrieval(retriever, scenarios: list[EvaluationScenario], k: int = 3) -> dict:
    if not scenarios:
        raise ValueError("At least one evaluation scenario is required")
    details = []
    for scenario in scenarios:
        hits = retriever.search(scenario.query, top_k=k)
        retrieved = list(dict.fromkeys(hit.document_id for hit in hits))
        expected = set(scenario.relevant_document_ids)
        recall = len(expected & set(retrieved)) / len(expected)
        details.append(
            {
                "id": scenario.id,
                "query": scenario.query,
                "expected": sorted(expected),
                "retrieved": retrieved,
                "recall": recall,
            }
        )
    return {
        "metric": f"Recall@{k}",
        "value": sum(row["recall"] for row in details) / len(details),
        "scenarioCount": len(details),
        "unit": "document relevance among top-k chunks",
        "synthetic": True,
        "generationEvaluated": False,
        "details": details,
    }
