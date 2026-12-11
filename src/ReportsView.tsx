"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { BarChart3, RefreshCw } from "lucide-react";

type Performance = {
  user: { id: string; employeeId: string; name: string; division: string };
  leads: number;
  hot: number;
  converted: number;
  conversionRate: number;
  revenue: string;
  followUpsDue: number;
};
type Target = {
  month: string;
  leadTarget: number | null;
  conversionTarget: number | null;
  revenueTarget: string | number | null;
  user: { name: string; employeeId: string } | null;
  division: { name: string };
};
type DivisionOption = {
  id: string;
  name: string;
  users: Array<{
    id: string;
    name: string;
    employeeId: string;
    status?: string;
  }>;
};

export default function ReportsView({
  notify,
  isAdmin = false,
}: {
  notify: (message: string) => void;
  isAdmin?: boolean;
}) {
  const [from, setFrom] = useState(() =>
    new Date(new Date().getFullYear(), new Date().getMonth(), 1)
      .toISOString()
      .slice(0, 10),
  );
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [performance, setPerformance] = useState<Performance[]>([]);
  const [targets, setTargets] = useState<Target[]>([]);
  const [divisions, setDivisions] = useState<DivisionOption[]>([]);
  const [reportDivisionId, setReportDivisionId] = useState("");
  const [reportUserId, setReportUserId] = useState("");
  const [targetMonth, setTargetMonth] = useState(() =>
    new Date().toISOString().slice(0, 7),
  );
  const [targetDivisionId, setTargetDivisionId] = useState("");
  const [targetUserId, setTargetUserId] = useState("");
  const [leadTarget, setLeadTarget] = useState("");
  const [conversionTarget, setConversionTarget] = useState("");
  const [revenueTarget, setRevenueTarget] = useState("");
  const [savingTarget, setSavingTarget] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const reportParams = new URLSearchParams({ from: new Date(`${from}T00:00:00`).toISOString(), to: new Date(`${to}T23:59:59`).toISOString() });
    if (isAdmin && reportDivisionId) reportParams.set("divisionId", reportDivisionId);
    if (isAdmin && reportUserId) reportParams.set("userId", reportUserId);
    const requests = [
      fetch(
        `/api/reports/performance?${reportParams.toString()}`,
      ),
      fetch("/api/targets"),
    ];
    requests.push(fetch("/api/divisions"));
    const [performanceResponse, targetResponse, divisionResponse] =
      await Promise.all(requests);
    const performancePayload = await performanceResponse
      .json()
      .catch(() => ({}));
    const targetPayload = await targetResponse.json().catch(() => ({}));
    if (!performanceResponse.ok)
      setError(performancePayload.error ?? "Unable to load performance report");
    else setPerformance(performancePayload.performance ?? []);
    if (targetResponse.ok) setTargets(targetPayload.targets ?? []);
    if (divisionResponse?.ok) {
      const divisionPayload = await divisionResponse.json().catch(() => ({}));
      const loadedDivisions = divisionPayload.divisions ?? [];
      setDivisions(loadedDivisions);
      setTargetDivisionId((current) => current || loadedDivisions[0]?.id || "");
    }
    setLoading(false);
  }, [from, isAdmin, reportDivisionId, reportUserId, to]);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const totals = useMemo(
    () =>
      performance.reduce(
        (total, row) => ({
          leads: total.leads + row.leads,
          hot: total.hot + row.hot,
          converted: total.converted + row.converted,
          revenue: total.revenue + Number(row.revenue),
        }),
        { leads: 0, hot: 0, converted: 0, revenue: 0 },
      ),
    [performance],
  );
  function submit(event: FormEvent) {
    event.preventDefault();
    if (from > to) {
      notify("Report start date must be before the end date");
      return;
    }
    void load();
  }
  function exportReport(format: "csv" | "xlsx" | "pdf" = "csv") {
    if (from > to) {
      notify("Report start date must be before the end date");
      return;
    }
    const params = new URLSearchParams({ from: new Date(`${from}T00:00:00`).toISOString(), to: new Date(`${to}T23:59:59`).toISOString() });
    if (isAdmin && reportDivisionId) params.set("divisionId", reportDivisionId);
    if (isAdmin && reportUserId) params.set("userId", reportUserId);
    params.set("format", format);
    window.location.assign(`/api/reports/performance/export?${params.toString()}`);
  }
  function targetFor(row: Performance) {
    return targets.find(
      (target) =>
        target.user?.employeeId === row.user.employeeId &&
        target.month.slice(0, 7) === from.slice(0, 7),
    );
  }
  async function saveTarget(event: FormEvent) {
    event.preventDefault();
    if (!targetDivisionId || !targetMonth) {
      notify("Choose a target month and division");
      return;
    }
    setSavingTarget(true);
    const response = await fetch("/api/targets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        month: `${targetMonth}-01T00:00:00.000Z`,
        divisionId: targetDivisionId,
        userId: targetUserId || null,
        leadTarget: leadTarget ? Number(leadTarget) : null,
        conversionTarget: conversionTarget ? Number(conversionTarget) : null,
        revenueTarget: revenueTarget ? Number(revenueTarget) : null,
      }),
    });
    const payload = await response.json().catch(() => ({}));
    setSavingTarget(false);
    if (!response.ok) {
      notify(payload.error ?? "Unable to save target");
      return;
    }
    notify("Sales target saved");
    setLeadTarget("");
    setConversionTarget("");
    setRevenueTarget("");
    await load();
  }
  const targetUsers =
    divisions.find((division) => division.id === targetDivisionId)?.users ?? [];

  return (
    <section className="panel reports-panel">
      <div className="panel-header">
        <div>
          <div className="eyebrow">Performance</div>
          <h2>Team performance report</h2>
          <p>
            Metrics are calculated from the authorized PostgreSQL scope for the
            selected period.
          </p>
        </div>
        <div className="heading-actions">
          <button className="button secondary" onClick={() => void load()}>
            <RefreshCw size={16} /> Refresh
          </button>
          <button className="button secondary" onClick={() => exportReport("csv")}>
            Export CSV
          </button>
          <button className="button secondary" onClick={() => exportReport("xlsx")}>
            Export Excel
          </button>
          <button className="button secondary" onClick={() => exportReport("pdf")}>
            Export PDF
          </button>
        </div>
      </div>
      <form className="report-filters" onSubmit={submit}>
        <label>
          From
          <input
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label>
          To
          <input
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
        </label>
        {isAdmin && <label>Division<select value={reportDivisionId} onChange={(event) => { setReportDivisionId(event.target.value); setReportUserId(""); }}><option value="">All divisions</option>{divisions.map((division) => <option key={division.id} value={division.id}>{division.name}</option>)}</select></label>}
        {isAdmin && <label>Employee<select value={reportUserId} onChange={(event) => setReportUserId(event.target.value)}><option value="">All employees</option>{(divisions.find((division) => division.id === reportDivisionId)?.users ?? divisions.flatMap((division) => division.users)).map((user) => <option key={user.id} value={user.id}>{user.name} · {user.employeeId}</option>)}</select></label>}
        <button className="button primary" type="submit">
          <BarChart3 size={16} /> Run report
        </button>
      </form>
      {isAdmin && (
        <form className="report-filters target-form" onSubmit={saveTarget}>
          <label>
            Target month
            <input
              type="month"
              value={targetMonth}
              onChange={(event) => setTargetMonth(event.target.value)}
              required
            />
          </label>
          <label>
            Division
            <select
              value={targetDivisionId}
              onChange={(event) => {
                setTargetDivisionId(event.target.value);
                setTargetUserId("");
              }}
              required
            >
              <option value="">Select division</option>
              {divisions.map((division) => (
                <option key={division.id} value={division.id}>
                  {division.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Employee
            <select
              value={targetUserId}
              onChange={(event) => setTargetUserId(event.target.value)}
            >
              <option value="">Whole division</option>
              {targetUsers.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name} · {user.employeeId}
                </option>
              ))}
            </select>
          </label>
          <label>
            Lead target
            <input
              type="number"
              min="0"
              value={leadTarget}
              onChange={(event) => setLeadTarget(event.target.value)}
              placeholder="Optional"
            />
          </label>
          <label>
            Conversion target
            <input
              type="number"
              min="0"
              value={conversionTarget}
              onChange={(event) => setConversionTarget(event.target.value)}
              placeholder="Optional"
            />
          </label>
          <label>
            Revenue target
            <input
              type="number"
              min="0"
              step="0.01"
              value={revenueTarget}
              onChange={(event) => setRevenueTarget(event.target.value)}
              placeholder="Optional"
            />
          </label>
          <button
            className="button secondary"
            type="submit"
            disabled={savingTarget}
          >
            {savingTarget ? "Saving…" : "Save target"}
          </button>
        </form>
      )}
      {error && (
        <div className="form-error" role="alert">
          {error}
        </div>
      )}
      <div className="report-summary">
        <div>
          <span>Total leads</span>
          <strong>{totals.leads}</strong>
        </div>
        <div>
          <span>Hot leads</span>
          <strong>{totals.hot}</strong>
        </div>
        <div>
          <span>Converted</span>
          <strong>{totals.converted}</strong>
        </div>
        <div>
          <span>Revenue</span>
          <strong>₹{totals.revenue.toLocaleString("en-IN")}</strong>
        </div>
      </div>
      <div className="table-wrap">
        {loading ? (
          <div className="empty">Loading performance…</div>
        ) : performance.length === 0 ? (
          <div className="empty">No performance data in this period.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Division</th>
                <th>Leads</th>
                <th>Hot</th>
                <th>Converted</th>
                <th>Conversion</th>
                <th>Revenue</th>
                <th>Target</th>
              </tr>
            </thead>
            <tbody>
              {performance.map((row) => {
                const target = targetFor(row);
                return (
                  <tr key={row.user.id}>
                    <td>
                      <strong>{row.user.name}</strong>
                      <span className="table-subtext">
                        {row.user.employeeId}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`division-pill ${row.user.division.toLowerCase()}`}
                      >
                        {row.user.division}
                      </span>
                    </td>
                    <td>{row.leads}</td>
                    <td>{row.hot}</td>
                    <td>{row.converted}</td>
                    <td>{row.conversionRate}%</td>
                    <td>₹{Number(row.revenue).toLocaleString("en-IN")}</td>
                    <td>
                      {target?.leadTarget ?? "—"} leads /{" "}
                      {target?.conversionTarget ?? "—"} conversions
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
