"use client";

import { useState } from "react";
import {
  Activity,
  RefreshCw,
  Check,
  Mail,
  Clock3,
  ChevronDown,
} from "lucide-react";
import { SystemLogs } from "@/components/system-logs";
import { services } from "@/data/mock-data";
import { Badge, DemoNote, PageHeading } from "@/components/ui";
import { useDemo } from "@/components/demo-provider";

export default function StatusPage() {
  const { notify } = useDemo();
  const [expanded, setExpanded] = useState(true);
  const [refreshed, setRefreshed] = useState(false);
  return (
    <>
      <PageHeading
        eyebrow="A CLEARER PICTURE"
        title="System status"
        description="A single place to understand the services your work depends on."
        action={
          <button
            className="button secondary"
            onClick={() => {
              setRefreshed(true);
              notify(
                "Sample statuses refreshed. No live monitoring service was queried.",
              );
            }}
          >
            <RefreshCw size={16} />
            Refresh sample
          </button>
        }
      />
      <DemoNote>
        Simulated service health · This page does not monitor real systems.
      </DemoNote>
      <section className="status-summary">
        <div className="status-summary-icon">
          <Activity size={25} />
        </div>
        <div>
          <Badge tone="amber">Partial service disruption · Sample</Badge>
          <h2>Most systems are running smoothly.</h2>
          <p>Some employees may experience delays with email delivery.</p>
        </div>
        <span className="status-updated">
          <Clock3 size={14} />
          {refreshed
            ? "Sample refreshed this session"
            : "Sample snapshot · Nov 30, 2026"}
        </span>
      </section>
      <section className="panel service-panel">
        <div className="panel-heading">
          <div>
            <h2>Service health</h2>
            <p>
              Illustrative 30-day history · Each bar represents one sample day.
            </p>
          </div>
          <Badge>Sample data</Badge>
        </div>
        {services.map((service) => (
          <div className="service-row" key={service.id}>
            <div className="service-name">
              <span
                className={`service-icon ${service.status === "Degraded" ? "warning" : ""}`}
              >
                {service.status === "Degraded" ? (
                  <Mail size={19} />
                ) : (
                  <Check size={19} />
                )}
              </span>
              <div>
                <h3>{service.name}</h3>
                <p>{service.description}</p>
              </div>
            </div>
            <div className="service-history">
              <div
                className="uptime-bars"
                role="img"
                aria-label={`${service.name}: ${service.uptime} illustrative uptime; ${service.history.filter((day) => day === "incident").length} sample incident days`}
              >
                {service.history.map((day, index) => (
                  <span
                    key={index}
                    className={day}
                    title={`Sample day ${index + 1}: ${day === "ok" ? "operational" : "incident"}`}
                  />
                ))}
              </div>
              <span>
                30 days ago<strong>{service.uptime} sample uptime</strong>Today
              </span>
            </div>
            <Badge tone={service.status === "Degraded" ? "amber" : "green"}>
              <span className="status-dot" />
              {service.status}
            </Badge>
          </div>
        ))}
      </section>
      <div className="section-label incident-title">
        <h2>Incident history</h2>
        <span>Illustrative events</span>
      </div>
      <section className="panel incident-panel">
        <button
          className="incident-toggle"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
        >
          <div>
            <span className="incident-dot" />
            <strong>Delayed email delivery</strong>
            <Badge tone="amber">Investigating</Badge>
          </div>
          <ChevronDown size={18} className={expanded ? "rotated" : ""} />
        </button>
        {expanded && (
          <div className="incident-detail">
            <p className="muted text-sm">Nov 30, 2026 · Sample incident</p>
            <p>
              Some users may notice a delay in incoming Outlook messages. In
              this illustrative scenario, the messaging team is reviewing mail
              queue performance.
            </p>
            <div className="incident-update">
              <span />
              <div>
                <strong>Investigating</strong>
                <p>
                  Sample update: email delivery is delayed. Other services
                  remain available.
                </p>
                <small>09:30 UTC · Nov 30, 2026</small>
              </div>
            </div>
          </div>
        )}
      </section>
      <SystemLogs />
      <p className="status-disclaimer">
        <Activity size={15} />
        All service indicators, uptime percentages, and incidents are fictional
        demo data.
      </p>
    </>
  );
}
