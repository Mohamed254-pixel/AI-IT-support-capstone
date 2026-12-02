"""Store pinned 384-dimensional knowledge vectors in PostgreSQL.

Revision ID: 0002_pgvector
Revises: 0001_resolve
"""

import sqlalchemy as sa
from alembic import op
from pgvector.sqlalchemy import Vector

revision = "0002_pgvector"
down_revision = "0001_resolve"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public")
    op.create_table(
        "embedding_profiles",
        sa.Column("id", sa.String(40), primary_key=True),
        sa.Column("model_name", sa.String(120), nullable=False),
        sa.Column("revision", sa.String(64), nullable=False),
        sa.Column("dimensions", sa.Integer(), nullable=False),
        sa.Column("chunk_version", sa.String(60), nullable=False),
        sa.CheckConstraint("id = 'resolve-minilm-v1'", name="single_embedding_profile"),
        sa.CheckConstraint(
            "model_name = 'sentence-transformers/all-MiniLM-L6-v2'",
            name="embedding_model_pinned",
        ),
        sa.CheckConstraint(
            "revision = '1110a243fdf4706b3f48f1d95db1a4f5529b4d41'",
            name="embedding_revision_pinned",
        ),
        sa.CheckConstraint("dimensions = 384", name="embedding_dimensions_pinned"),
    )
    op.create_table(
        "document_chunks",
        sa.Column("id", sa.String(128), primary_key=True),
        sa.Column(
            "document_id",
            sa.String(60),
            sa.ForeignKey("knowledge_articles.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "profile_id",
            sa.String(40),
            sa.ForeignKey("embedding_profiles.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("chunk_index", sa.Integer(), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("embedding", Vector(384), nullable=False),
        sa.CheckConstraint("chunk_index >= 0", name="chunk_index_nonnegative"),
        sa.CheckConstraint("length(trim(text)) > 0", name="chunk_text_not_empty"),
        sa.CheckConstraint("vector_norm(embedding) > 0", name="chunk_vector_nonzero"),
    )
    op.create_index("ix_document_chunks_document_id", "document_chunks", ["document_id"])
    op.create_index(
        "uq_document_chunk_index", "document_chunks", ["document_id", "chunk_index"], unique=True
    )


def downgrade():
    op.drop_index("uq_document_chunk_index", table_name="document_chunks")
    op.drop_index("ix_document_chunks_document_id", table_name="document_chunks")
    op.drop_table("document_chunks")
    op.drop_table("embedding_profiles")
    # The extension may be shared with other schemas; never drop it automatically.
