import { Suspense } from "react";
import { getApiHealth, getDatabaseHealth } from "@/lib/api";

interface StatusResult {
  label: string;
  connected: boolean;
}

async function fetchBackendStatus(): Promise<StatusResult> {
  try {
    const health = await getApiHealth();
    return {
      label: `${health.status} — ${health.service}`,
      connected: health.status === "ok",
    };
  } catch {
    return {
      label: "Cannot connect to backend",
      connected: false,
    };
  }
}

async function fetchDatabaseStatus(): Promise<StatusResult> {
  try {
    const db = await getDatabaseHealth();
    return {
      label: `${db.status} — ${db.database}`,
      connected: db.status === "ok" && db.database === "connected",
    };
  } catch {
    return {
      label: "Database unavailable",
      connected: false,
    };
  }
}

async function StatusSection() {
  const [apiStatus, dbStatus] = await Promise.all([
    fetchBackendStatus(),
    fetchDatabaseStatus(),
  ]);

  return (
    <section className="grid gap-4 sm:grid-cols-2">
      <StatusCard title="Backend API (/health)" result={apiStatus} />
      <StatusCard title="PostgreSQL (/health/db)" result={dbStatus} />
    </section>
  );
}

function StatusFallback() {
  return (
    <section className="grid gap-4 sm:grid-cols-2">
      <StatusCard
        title="Backend API (/health)"
        result={{ label: "Checking backend...", connected: false }}
      />
      <StatusCard
        title="PostgreSQL (/health/db)"
        result={{ label: "Checking database...", connected: false }}
      />
    </section>
  );
}

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-50 px-6 py-16 text-slate-900">
      <div className="mx-auto max-w-2xl space-y-8">
        <header className="space-y-2">
          <p className="text-sm font-medium tracking-wide text-blue-600 uppercase">
            Step 1 — Technical Foundation
          </p>
          <h1 className="text-4xl font-bold tracking-tight">UniFlow</h1>
          <p className="text-slate-600">
            AI-powered Personal Schedule Management System. This page verifies
            live connectivity between Next.js, FastAPI, and PostgreSQL.
          </p>
        </header>

        <Suspense fallback={<StatusFallback />}>
          <StatusSection />
        </Suspense>

        <section className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 shadow-sm">
          <h2 className="font-semibold text-slate-900">Quick links</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              API Health:{" "}
              <a
                className="text-blue-600 underline"
                href="http://localhost:8000/health"
                target="_blank"
                rel="noreferrer"
              >
                http://localhost:8000/health
              </a>
            </li>
            <li>
              Database Health:{" "}
              <a
                className="text-blue-600 underline"
                href="http://localhost:8000/health/db"
                target="_blank"
                rel="noreferrer"
              >
                http://localhost:8000/health/db
              </a>
            </li>
            <li>
              Swagger UI:{" "}
              <a
                className="text-blue-600 underline"
                href="http://localhost:8000/docs"
                target="_blank"
                rel="noreferrer"
              >
                http://localhost:8000/docs
              </a>
            </li>
          </ul>
        </section>
      </div>
    </main>
  );
}

function StatusCard({
  title,
  result,
}: {
  title: string;
  result: StatusResult;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-slate-500">{title}</h2>
        <span
          className={`inline-block h-2.5 w-2.5 rounded-full ${
            result.connected ? "bg-emerald-500" : "bg-amber-500"
          }`}
          aria-hidden="true"
        />
      </div>
      <p className="mt-3 text-base font-semibold text-slate-900">
        {result.label}
      </p>
    </div>
  );
}
