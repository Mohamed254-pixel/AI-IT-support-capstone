"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { request } from "@/lib/api/client";
import type { Metrics } from "@/lib/api/types";
const Context = createContext({
  revision: 0,
  refresh: () => {},
  metrics: null as Metrics | null,
});
export function BackendProvider({ children }: { children: React.ReactNode }) {
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((v) => v + 1), []);
  const metrics = useResource<Metrics>("dashboard/metrics", revision);
  return (
    <Context.Provider value={{ revision, refresh, metrics: metrics.data }}>
      {children}
    </Context.Provider>
  );
}
export const useBackend = () => useContext(Context);
export function useResource<T>(path: string | null, revision = 0) {
  const [state, setState] = useState<{
    key: string | null;
    data: T | null;
    error: string | null;
  }>({ key: null, data: null, error: null });
  const [retry, setRetry] = useState(0);
  const key = path === null ? null : `${path}:${revision}:${retry}`;
  useEffect(() => {
    if (path === null) return;
    const controller = new AbortController();
    request<T>(path, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setState({ key, data, error: null });
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted)
          setState({ key, data: null, error: error.message });
      });
    return () => controller.abort();
  }, [path, revision, retry, key]);
  return {
    data: state.key === key ? state.data : null,
    error: state.key === key ? state.error : null,
    loading: path !== null && state.key !== key,
    reload: () => setRetry((v) => v + 1),
  };
}
export function DataState({
  loading,
  error,
  retry,
}: {
  loading: boolean;
  error: string | null;
  retry: () => void;
}) {
  if (error)
    return (
      <div className="callout" role="alert">
        <strong>Data unavailable</strong>
        <p>{error}</p>
        <button className="button secondary" onClick={retry}>
          Retry
        </button>
      </div>
    );
  if (loading)
    return (
      <p className="callout" role="status">
        Loading from PostgreSQL…
      </p>
    );
  return null;
}
export function DatabaseNote() {
  return (
    <p className="callout text-sm">
      Source: FastAPI → PostgreSQL · Local capstone environment with synthetic
      records. No authentication or IT notifications.
    </p>
  );
}
export function Pagination({
  total,
  offset,
  limit,
  onChange,
}: {
  total: number;
  offset: number;
  limit: number;
  onChange: (offset: number) => void;
}) {
  return (
    <div className="table-footer">
      <span>
        {total
          ? `${offset + 1}–${Math.min(offset + limit, total)} of ${total}`
          : "0 records"}
      </span>
      <div className="pagination-actions">
        <button
          className="button secondary"
          disabled={offset === 0}
          onClick={() => onChange(Math.max(0, offset - limit))}
        >
          Previous
        </button>
        <button
          className="button secondary"
          disabled={offset + limit >= total}
          onClick={() => onChange(offset + limit)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
