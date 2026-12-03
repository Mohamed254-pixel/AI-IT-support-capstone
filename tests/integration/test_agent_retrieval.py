"""Opt-in real PostgreSQL/pgvector graph test."""

import pytest

from backend.rag.retriever import KnowledgeRetriever


@pytest.mark.postgres
@pytest.mark.rag
def test_real_agent_retrieval(seeded_engine):
    pytest.importorskip("langgraph")
    from agents.graph import build_graph

    result = build_graph(KnowledgeRetriever(seeded_engine).search).invoke(
        {"message": "Why does my VPN keep disconnecting?"}
    )
    assert result["trace"] == ["Intake", "Knowledge"]
    assert result["outcome"] == "guidance"
    assert any(hit.document_id == "kb-vpn-disconnect" for hit in result["sources"])
