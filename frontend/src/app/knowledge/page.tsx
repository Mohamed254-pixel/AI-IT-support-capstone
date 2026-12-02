"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  BookOpen,
  Clock3,
  ShieldCheck,
  Wifi,
  KeyRound,
  Mail,
  Package,
  Laptop,
  Search,
  Check,
} from "lucide-react";
import {
  useResource,
  DataState,
  DatabaseNote,
  Pagination,
} from "@/components/backend-provider";
import { request, queryString } from "@/lib/api/client";
import type { Page, KnowledgeRecord, SearchResult } from "@/lib/api/types";
import { categories, type Article } from "@/lib/types";
import {
  Badge,
  Dialog,
  EmptyState,
  PageHeading,
  SearchField,
  shortDate,
} from "@/components/ui";
import { useDemo } from "@/components/demo-provider";

const icons = {
  VPN: ShieldCheck,
  "Wi-Fi": Wifi,
  Password: KeyRound,
  Email: Mail,
  Software: Package,
  Hardware: Laptop,
};
function KnowledgeContent() {
  const params = useSearchParams();
  const { notify } = useDemo();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [category, setCategory] = useState("All articles");
  const [selected, setSelected] = useState<Article | null>(null);
  const [offset, setOffset] = useState(0);
  const [semantic, setSemantic] = useState<SearchResult | null>(null);
  const [semanticError, setSemanticError] = useState("");
  const [searching, setSearching] = useState(false);
  const resource = useResource<Page<KnowledgeRecord>>(
    `knowledge?${queryString({ q: query, category: category === "All articles" ? undefined : category, limit: 12, offset })}`,
  );
  const [dismissed, setDismissed] = useState(false);
  const [helpful, setHelpful] = useState<string[]>([]);
  const detail = useResource<KnowledgeRecord>(
    !dismissed && params.get("article")
      ? `knowledge/${encodeURIComponent(params.get("article")!)}`
      : null,
  );
  const article = selected ?? detail.data;
  const visible = resource.data?.items ?? [];
  async function semanticSearch() {
    setSearching(true);
    setSemanticError("");
    setSemantic(null);
    try {
      setSemantic(
        await request<SearchResult>("knowledge/search", {
          method: "POST",
          body: JSON.stringify({
            query,
            topK: 3,
            ...(category !== "All articles" ? { category } : {}),
          }),
        }),
      );
    } catch (cause) {
      setSemanticError((cause as Error).message);
    } finally {
      setSearching(false);
    }
  }
  return (
    <>
      <PageHeading
        eyebrow="ANSWERS, WITHOUT THE WAIT"
        title="A little knowledge. A lot less friction."
        description="Practical guides to help you solve everyday IT problems with confidence."
      />
      <DatabaseNote />
      <DataState {...detail} retry={detail.reload} />
      <section className="knowledge-search-hero">
        <div className="knowledge-hero-icon">
          <BookOpen size={26} />
        </div>
        <h2>What can we help you find?</h2>
        <p>Search for a topic, app, or the issue you’re running into.</p>
        <SearchField
          label="Search articles"
          value={query}
          onChange={(value) => {
            setQuery(value);
            setOffset(0);
            setSemantic(null);
            setSemanticError("");
          }}
          placeholder="Try “VPN”, “Outlook”, or “password”…"
        />
        <button
          className="button primary"
          disabled={searching || query.trim().length < 3}
          onClick={semanticSearch}
        >
          {searching ? "Searching vectors…" : "Semantic search"}
        </button>
        <p className="muted text-sm">
          Text filtering updates as you type. Semantic search retrieves source
          passages with pgvector; it does not generate an AI answer.
        </p>
      </section>
      {semanticError && (
        <p role="alert" className="callout">
          {semanticError}
        </p>
      )}
      {semantic && (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Semantic matches</h2>
              <p>
                {semantic.embeddingModel} · cosine distance (lower is closer)
              </p>
            </div>
          </div>
          {!semantic.results.length && (
            <p className="callout">No matching source passages.</p>
          )}
          {semantic.results.map((hit) => (
            <div className="callout" key={hit.chunkId}>
              <button
                className="text-button"
                onClick={async () => {
                  try {
                    setSelected(
                      await request<KnowledgeRecord>(
                        `knowledge/${encodeURIComponent(hit.documentId)}`,
                      ),
                    );
                  } catch (cause) {
                    setSemanticError((cause as Error).message);
                  }
                }}
              >
                {hit.title}
              </button>
              <p>{hit.text}</p>
              <small>
                {hit.sourceReference} · cosine distance{" "}
                {hit.distance.toFixed(4)}
              </small>
            </div>
          ))}
        </section>
      )}
      <DataState {...resource} retry={resource.reload} />
      <div className="knowledge-tabs" aria-label="Knowledge categories">
        {["All articles", ...categories].map((item) => (
          <button
            key={item}
            className={category === item ? "selected" : ""}
            aria-pressed={category === item}
            onClick={() => {
              setCategory(item);
              setOffset(0);
              setSemantic(null);
            }}
          >
            {item}
          </button>
        ))}
      </div>
      <div className="section-label">
        <h2>
          {category === "All articles"
            ? "Explore the knowledge base"
            : `${category} guides`}
        </h2>
        <span>{resource.data?.total ?? "—"} articles</span>
      </div>
      {resource.data &&
        (visible.length ? (
          <div className="article-grid">
            {visible.map((item) => {
              const Icon = icons[item.category];
              return (
                <button
                  className="article-card"
                  key={item.id}
                  onClick={() => {
                    setSelected(item);
                    setDismissed(true);
                  }}
                >
                  <span
                    className={`article-icon category-${item.category.toLowerCase()}`}
                  >
                    <Icon size={23} />
                  </span>
                  <Badge>{item.category}</Badge>
                  <h3>{item.title}</h3>
                  <p>{item.summary}</p>
                  <div className="article-meta">
                    <span>
                      <Clock3 size={13} />
                      {item.readMinutes} min read
                    </span>
                    <span>Updated {shortDate(item.updatedAt)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <EmptyState
            title="No matching guides"
            description="Try another topic or browse all stored articles."
            action={
              <button
                className="button secondary"
                onClick={() => {
                  setQuery("");
                  setCategory("All articles");
                }}
              >
                <Search size={15} />
                Show all articles
              </button>
            }
          />
        ))}
      {resource.data && <Pagination {...resource.data} onChange={setOffset} />}
      <section className="knowledge-cta">
        <span className="soft-icon">
          <BookOpen size={22} />
        </span>
        <div>
          <h3>Still looking for the right answer?</h3>
          <p>Your AI support assistant can walk you through it.</p>
        </div>
        <Link className="button secondary" href="/chat">
          Ask AI Support
        </Link>
      </section>
      <Dialog
        open={!!article}
        onClose={() => {
          setSelected(null);
          setDismissed(true);
        }}
        title="Knowledge article"
        wide
      >
        {article && (
          <>
            <div className="article-detail-heading">
              <Badge tone="blue">{article.category}</Badge>
              <Badge>PostgreSQL guide · synthetic</Badge>
              <h2>{article.title}</h2>
              <p>{article.summary}</p>
              {"sourceReference" in article && (
                <p className="muted text-sm">
                  Source: {String(article.sourceReference)}
                </p>
              )}
              <span className="muted text-sm">
                {article.readMinutes} min read · Updated{" "}
                {shortDate(article.updatedAt)}
              </span>
            </div>
            <ol className="article-steps">
              {article.steps.map((step, index) => (
                <li key={step}>
                  <span>{index + 1}</span>
                  <p>{step}</p>
                </li>
              ))}
            </ol>
            <div className="callout">
              <strong>Need more help?</strong>
              <p>
                These general steps may differ from your organization’s policy.
                Contact your IT team for company-specific guidance.
              </p>
            </div>
            <div className="dialog-actions article-actions">
              <button
                className="button secondary"
                disabled={helpful.includes(article.id)}
                onClick={() => {
                  setHelpful([...helpful, article.id]);
                  notify(
                    "Thank you. Your browser-local article feedback was recorded.",
                  );
                }}
              >
                <Check size={15} />
                {helpful.includes(article.id)
                  ? "Thanks for your feedback"
                  : "This was helpful"}
              </button>
              <Link className="button primary" href="/chat">
                Ask AI Support
              </Link>
            </div>
          </>
        )}
      </Dialog>
    </>
  );
}
function KnowledgeQuery() {
  const params = useSearchParams();
  return <KnowledgeContent key={params.toString()} />;
}
export default function KnowledgePage() {
  return (
    <Suspense fallback={<p className="muted">Loading knowledge base…</p>}>
      <KnowledgeQuery />
    </Suspense>
  );
}
