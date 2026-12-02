"use client";
import { useState } from "react";
import {
  useResource,
  DataState,
  DatabaseNote,
  Pagination,
} from "./backend-provider";
import { queryString } from "@/lib/api/client";
import type { Page, SystemLog } from "@/lib/api/types";
export function SystemLogs() {
  const [offset, setOffset] = useState(0);
  const [service, setService] = useState("");
  const [severity, setSeverity] = useState("");
  const resource = useResource<Page<SystemLog>>(
    `logs?${queryString({ service, severity, limit: 10, offset })}`,
  );
  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>Stored system logs</h2>
          <p>Database records, not live service monitoring.</p>
        </div>
        <button className="button secondary" onClick={resource.reload}>
          Refresh logs
        </button>
      </div>
      <DatabaseNote />
      <div className="ticket-filters">
        <label>
          Service
          <input
            placeholder="Exact service name"
            value={service}
            onChange={(e) => {
              setService(e.target.value);
              setOffset(0);
            }}
          />
        </label>
        <label>
          Severity
          <select
            value={severity}
            onChange={(e) => {
              setSeverity(e.target.value);
              setOffset(0);
            }}
          >
            <option value="">All severities</option>
            {["Info", "Warning", "Error"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
      <DataState {...resource} retry={resource.reload} />
      {resource.data && (
        <>
          <div className="table-scroll">
            <table className="ticket-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Service</th>
                  <th>Severity</th>
                  <th>Message</th>
                </tr>
              </thead>
              <tbody>
                {resource.data.items.map((log) => (
                  <tr key={log.id}>
                    <td>{new Date(log.timestamp).toLocaleString()}</td>
                    <td>{log.service}</td>
                    <td>{log.severity}</td>
                    <td>
                      {log.errorCode && <strong>{log.errorCode}: </strong>}
                      {log.description}{" "}
                      {log.synthetic && <small>(synthetic)</small>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!resource.data.total && <p className="callout">No matching logs.</p>}
          <Pagination {...resource.data} onChange={setOffset} />
        </>
      )}
    </section>
  );
}
