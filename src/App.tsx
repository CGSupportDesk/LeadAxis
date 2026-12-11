"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  Bell,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Copy,
  Clock3,
  Filter,
  LayoutDashboard,
  ListFilter,
  Menu,
  MoreHorizontal,
  PanelLeftClose,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Target,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import AdminUsers from "./AdminUsers";
import LeadDetailPanel from "./LeadDetailPanel";
import CalendarView from "./CalendarView";
import ReportsView from "./ReportsView";
import NotificationsView from "./NotificationsView";
import AuditView from "./AuditView";
import DuplicateReviewView from "./DuplicateReviewView";
import PipelineView from "./PipelineView";
import SettingsView from "./SettingsView";
import type { CurrentUser } from "./server/auth";

type Division = "Studio" | "EdTech";
type Lead = {
  dbId: string;
  version: number;
  id: string;
  business: string;
  owner: string;
  initials: string;
  division: Division;
  classification: "Hot" | "Cold";
  stage: string;
  value: string;
  followUp: string;
  followUpId: string | null;
  phone: string | null;
  email: string | null;
  leadLink: string | null;
  instagramProfile: string | null;
};
type ApiLead = {
  id: string;
  version: number;
  reference: string;
  businessName: string;
  ownerName: string | null;
  classification: "HOT" | "COLD";
  stage: string;
  estimatedValue: string | number | null;
  nextFollowUpAt: string | null;
  phone: string | null;
  email: string | null;
  leadLink: string | null;
  instagramProfile: string | null;
  division: { name: string };
  followUps?: Array<{ id: string }>;
};
type LeadDivision = {
  id: string;
  name: string;
  users: Array<{
    id: string;
    employeeId: string;
    name: string;
    username: string;
    role: string;
  }>;
};
type SavedFilter = {
  id: string;
  name: string;
  filter: {
    query: string;
    division: string;
    classification: "ALL" | "HOT" | "COLD";
    stage: string;
  };
};
type DashboardSummary = {
  active: number;
  hot: number;
  cold: number;
  converted: number;
  conversionRate: number;
  pipelineValue: string;
  followUpsDue: number;
};

const nav = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Leads", icon: Users },
  { label: "Pipeline", icon: TrendingUp },
  { label: "Calendar", icon: CalendarDays },
  { label: "Notifications", icon: Bell },
];
const adminNav = [
  { label: "Team performance", icon: Target },
  { label: "Reports", icon: ListFilter },
  { label: "Users", icon: Users },
  { label: "Audit log", icon: ShieldCheck },
  { label: "Duplicates", icon: Copy },
];

export default function App({ user }: { user: CurrentUser }) {
  const [active, setActive] = useState("Overview");
  const [query, setQuery] = useState("");
  const [division, setDivision] = useState("All divisions");
  const [classificationFilter, setClassificationFilter] = useState<
    "ALL" | "HOT" | "COLD"
  >("ALL");
  const [stageFilter, setStageFilter] = useState("ALL");
  const [savedFilters, setSavedFilters] = useState<SavedFilter[]>([]);
  const [selectedFilterId, setSelectedFilterId] = useState("");
  const [leadList, setLeadList] = useState<Lead[]>([]);
  const [leadPage, setLeadPage] = useState(1);
  const [leadTotal, setLeadTotal] = useState(0);
  const [summary, setSummary] = useState<DashboardSummary>({
    active: 0,
    hot: 0,
    cold: 0,
    converted: 0,
    conversionRate: 0,
    pipelineValue: "0",
    followUpsDue: 0,
  });
  const [showModal, setShowModal] = useState(false);
  const [afterLeadSave, setAfterLeadSave] = useState<"close" | "another" | "schedule">("close");
  const [toast, setToast] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [dark, setDark] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [loading, setLoading] = useState(true);
  const [formError, setFormError] = useState("");
  const [newLeadName, setNewLeadName] = useState("");
  const [newLeadOwnerName, setNewLeadOwnerName] = useState("");
  const [newLeadPhone, setNewLeadPhone] = useState("");
  const [newLeadEmail, setNewLeadEmail] = useState("");
  const [newLeadLink, setNewLeadLink] = useState("");
  const [newLeadClassification, setNewLeadClassification] = useState<
    "HOT" | "COLD"
  >("COLD");
  const [newLeadFollowUp, setNewLeadFollowUp] = useState("");
  const [newLeadFollowUpTime, setNewLeadFollowUpTime] = useState("09:00");
  const [newLeadChannels, setNewLeadChannels] = useState<string[]>([]);
  const [newLeadComments, setNewLeadComments] = useState("");
  const [newLeadValue, setNewLeadValue] = useState("");
  const [newLeadSource, setNewLeadSource] = useState("");
  const [newLeadServiceInterest, setNewLeadServiceInterest] = useState("");
  const [leadDivisions, setLeadDivisions] = useState<LeadDivision[]>([]);
  const [newLeadDivisionId, setNewLeadDivisionId] = useState(user.divisionId);
  const [newLeadOwnerId, setNewLeadOwnerId] = useState(user.id);
  const [leadSources, setLeadSources] = useState<string[]>([]);
  const [serviceInterests, setServiceInterests] = useState<string[]>([]);
  const [contactChannels, setContactChannels] = useState<string[]>(['Call', 'WhatsApp', 'Instagram']);
  const [contactOutcomes, setContactOutcomes] = useState<string[]>(['Connected', 'No answer', 'Interested', 'Not interested', 'Call back requested']);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  };
  const reloadLeads = useCallback(
    (page = leadPage) => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "25",
      });
      if (query.trim()) params.set("search", query.trim());
      if (division !== "All divisions") params.set("division", division);
      if (classificationFilter !== "ALL")
        params.set("classification", classificationFilter);
      if (stageFilter !== "ALL")
        params.set("stage", stageFilter.replaceAll(" ", "_").toUpperCase());
      setLoading(true);
      return fetch(`/api/leads?${params.toString()}`)
        .then((response) =>
          response.ok
            ? response.json()
            : Promise.reject(new Error("Unable to load leads")),
        )
        .then((payload) => {
          setLeadList(payload.items.map(toUiLead));
          setLeadTotal(payload.total);
          setLeadPage(payload.page);
        })
        .finally(() => setLoading(false));
    },
    [classificationFilter, division, leadPage, query, stageFilter],
  );
  const reloadSummary = () =>
    fetch("/api/dashboard/summary")
      .then((response) =>
        response.ok
          ? response.json()
          : Promise.reject(new Error("Unable to load dashboard summary")),
      )
      .then((payload) => setSummary(payload));
  const reloadSavedFilters = () =>
    fetch("/api/saved-filters")
      .then((response) =>
        response.ok
          ? response.json()
          : Promise.reject(new Error("Unable to load saved filters")),
      )
      .then((payload) => setSavedFilters(payload.filters ?? []));
  useEffect(() => {
    const timer = window.setTimeout(() => {
      reloadLeads(leadPage).catch((error) =>
        notify(error instanceof Error ? error.message : "Unable to load leads"),
      );
    }, 200);
    return () => window.clearTimeout(timer);
  }, [
    classificationFilter,
    division,
    leadPage,
    query,
    reloadLeads,
    stageFilter,
  ]);
  useEffect(() => {
    reloadSummary().catch((error) =>
      notify(
        error instanceof Error
          ? error.message
          : "Unable to load dashboard summary",
      ),
    );
  }, []);
  useEffect(() => {
    reloadSavedFilters().catch((error) =>
      notify(
        error instanceof Error ? error.message : "Unable to load saved filters",
      ),
    );
  }, []);
  useEffect(() => {
    fetch("/api/settings")
      .then((response) =>
        response.ok
          ? response.json()
          : Promise.reject(new Error("Unable to load workspace settings")),
      )
      .then((payload) => {
        setLeadSources(
          Array.isArray(payload.settings?.leadSources)
            ? payload.settings.leadSources
            : [],
        );
        setServiceInterests(
          [...new Set([
            ...(Array.isArray(payload.settings?.serviceInterests) ? payload.settings.serviceInterests : []),
            ...(Array.isArray(payload.settings?.services) ? payload.settings.services : []),
            ...(Array.isArray(payload.settings?.courses) ? payload.settings.courses : []),
          ])],
        );
        setContactChannels(
          Array.isArray(payload.settings?.contactChannels)
            ? payload.settings.contactChannels
            : ['Call', 'WhatsApp', 'Instagram'],
        );
        setContactOutcomes(
          Array.isArray(payload.settings?.contactOutcomes)
            ? payload.settings.contactOutcomes
            : ['Connected', 'No answer', 'Interested', 'Not interested', 'Call back requested'],
        );
      })
      .catch((error) =>
        notify(
          error instanceof Error
            ? error.message
            : "Unable to load lead options",
        ),
      );
  }, []);
  useEffect(() => {
    if (user.role !== "ADMIN") return;
    fetch("/api/divisions")
      .then((response) =>
        response.ok
          ? response.json()
          : Promise.reject(new Error("Unable to load divisions")),
      )
      .then((payload) => {
        const divisions = (payload.divisions ?? []) as LeadDivision[];
        setLeadDivisions(divisions);
        const preferredDivision =
          divisions.find((division) => division.id === user.divisionId) ??
          divisions[0];
        if (preferredDivision) {
          setNewLeadDivisionId(preferredDivision.id);
          setNewLeadOwnerId(preferredDivision.users[0]?.id ?? "");
        }
      })
      .catch((error) =>
        notify(
          error instanceof Error
            ? error.message
            : "Unable to load lead assignments",
        ),
      );
  }, [user.divisionId, user.role]);

  const filteredLeads = leadList;
  const totalPages = Math.max(1, Math.ceil(leadTotal / 25));
  const conversionRate = summary.conversionRate;

  async function createLead(event: FormEvent) {
    event.preventDefault();
    setFormError("");
    if (afterLeadSave === "schedule" && !newLeadFollowUp) {
      setFormError("Choose a follow-up date before using Save and schedule");
      return;
    }
    const response = await fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        businessName: newLeadName,
        ownerName: newLeadOwnerName,
        phone: newLeadPhone,
        email: newLeadEmail,
        leadLink: newLeadLink,
        classification: newLeadClassification,
        contactChannels: newLeadChannels,
        comments: newLeadComments,
        estimatedValue: newLeadValue ? Number(newLeadValue) : undefined,
        nextFollowUpAt: newLeadFollowUp
          ? new Date(`${newLeadFollowUp}T${newLeadFollowUpTime || "09:00"}:00`).toISOString()
          : undefined,
        source: newLeadSource,
        serviceInterest: newLeadServiceInterest,
        ...(user.role === "ADMIN"
          ? { divisionId: newLeadDivisionId, ownerId: newLeadOwnerId }
          : {}),
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setFormError(payload.error ?? "Unable to save lead");
      return;
    }
    setNewLeadName("");
    setNewLeadOwnerName("");
    setNewLeadPhone("");
    setNewLeadEmail("");
    setNewLeadLink("");
    setNewLeadFollowUp("");
    setNewLeadFollowUpTime("09:00");
    setNewLeadClassification("COLD");
    setNewLeadChannels([]);
    setNewLeadComments("");
    setNewLeadValue("");
    setNewLeadSource("");
    setNewLeadServiceInterest("");
    const keepOpen = afterLeadSave === "another";
    setAfterLeadSave("close");
    setShowModal(keepOpen);
    notify("Lead saved successfully");
    await Promise.all([reloadLeads(leadPage), reloadSummary()]);
  }

  function exportLeads() {
    if (user.role !== "ADMIN") {
      notify("Administrator permission required for exports");
      return;
    }
    window.location.assign("/api/leads/export");
  }
  async function importLeads(file: File) {
    if (user.role !== "ADMIN") {
      notify("Administrator permission required for imports");
      return;
    }
    const form = new FormData();
    form.set("file", file);
    const previewResponse = await fetch("/api/leads/import/preview", {
      method: "POST",
      body: form,
    });
    const preview = await previewResponse.json().catch(() => ({}));
    if (!previewResponse.ok) {
      notify(preview.error ?? "Import preview failed");
      return;
    }
    if (preview.invalid > 0) {
      notify(
        `${preview.invalid} invalid row${preview.invalid === 1 ? "" : "s"} found; download a corrected file before importing`,
      );
      return;
    }
    const confirmed = window.confirm(
      `Preview ready: ${preview.valid} valid lead${preview.valid === 1 ? "" : "s"}. Import these records?`,
    );
    if (!confirmed) return;
    const response = await fetch("/api/leads/import", {
      method: "POST",
      body: form,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) notify(payload.error ?? "Import failed");
    else {
      notify(`${payload.created} leads imported`);
      await Promise.all([reloadLeads(1), reloadSummary()]);
    }
  }
  async function saveCurrentFilter() {
    const name = window.prompt("Name this filter");
    if (!name?.trim()) return;
    const response = await fetch("/api/saved-filters", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        filter: {
          query,
          division,
          classification: classificationFilter,
          stage: stageFilter,
        },
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      notify(payload.error ?? "Unable to save filter");
      return;
    }
    await reloadSavedFilters();
    setSelectedFilterId(payload.filter.id);
    notify("Filter saved");
  }
  function applySavedFilter(id: string) {
    setSelectedFilterId(id);
    const saved = savedFilters.find((filter) => filter.id === id);
    if (!saved) return;
    setQuery(saved.filter.query);
    setDivision(saved.filter.division);
    setClassificationFilter(saved.filter.classification);
    setStageFilter(saved.filter.stage);
    setLeadPage(1);
  }
  async function deleteSavedFilter() {
    if (!selectedFilterId) return;
    const response = await fetch(
      `/api/saved-filters?id=${encodeURIComponent(selectedFilterId)}`,
      { method: "DELETE" },
    );
    if (!response.ok) {
      notify("Unable to delete filter");
      return;
    }
    setSelectedFilterId("");
    await reloadSavedFilters();
    notify("Filter deleted");
  }
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.reload();
  }
  async function completeFollowUp(lead: Lead) {
    if (!lead.followUpId) {
      setActive("Calendar");
      return;
    }
    const response = await fetch(`/api/follow-ups/${lead.followUpId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "COMPLETED" }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      notify(payload.error ?? "Unable to complete follow-up");
      return;
    }
    notify("Follow-up completed");
    await Promise.all([reloadLeads(leadPage), reloadSummary()]);
  }

  return (
    <div className={`app-shell ${dark ? "dark" : ""}`}>
      <aside className={`sidebar ${collapsed ? "collapsed" : ""}`}>
        <div className="brand">
          <div className="brand-mark">
            <span />
          </div>
          {!collapsed && (
            <span className="brand-name">
              Lead<span>Axis</span>
            </span>
          )}
          <button
            className="icon-btn sidebar-toggle"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <PanelLeftClose size={17} />
          </button>
        </div>
        <div className="workspace-switch">
          <div className="workspace-icon">LA</div>
          {!collapsed && (
            <>
              <div>
                <strong>LeadAxis workspace</strong>
                <small>
                  {user.role === "ADMIN"
                    ? "Admin workspace"
                    : `${user.division.name} workspace`}
                </small>
              </div>
              <ChevronDown size={15} />
            </>
          )}
        </div>
        <div className="side-section">
          <span className="side-label">Workspace</span>
          {nav.map(({ label, icon: Icon }) => (
            <button
              className={`side-link ${active === label ? "active" : ""}`}
              key={label}
              onClick={() => setActive(label)}
              aria-label={label}
              aria-current={active === label ? "page" : undefined}
              title={collapsed ? label : undefined}
            >
              <Icon size={18} />
              {!collapsed && <span>{label}</span>}
            </button>
          ))}
        </div>
        {user.role === "ADMIN" && (
          <div className="side-section">
            {!collapsed && <span className="side-label">Manage</span>}
            {adminNav.map(({ label, icon: Icon }) => (
              <button
                className={`side-link ${active === label ? "active" : ""}`}
                key={label}
                onClick={() => setActive(label)}
                aria-label={label}
                aria-current={active === label ? "page" : undefined}
                title={collapsed ? label : undefined}
              >
                <Icon size={18} />
                {!collapsed && <span>{label}</span>}
              </button>
            ))}
          </div>
        )}
        <div className="sidebar-bottom">
          <button
            className={`side-link ${active === "Settings" ? "active" : ""}`}
            onClick={() => setActive("Settings")}
            aria-label="Settings"
            aria-current={active === "Settings" ? "page" : undefined}
            title={collapsed ? "Settings" : undefined}
          >
            <Settings size={18} />
            {!collapsed && <span>Settings</span>}
          </button>
          <button
            className="side-link"
            onClick={() => setShowHelp(true)}
            aria-label="Help center"
            title={collapsed ? "Help center" : undefined}
          >
            <CircleHelp size={18} />
            {!collapsed && <span>Help center</span>}
          </button>
          <div className="profile">
            <div className="avatar avatar-dark">
              {user.name.slice(0, 2).toUpperCase()}
            </div>
            {!collapsed && (
              <>
                <div>
                  <strong>{user.name}</strong>
                  <small>
                    {user.username} · {user.division.name}
                  </small>
                </div>
                <MoreHorizontal size={17} />
              </>
            )}
          </div>
        </div>
      </aside>
      <main className="main-content">
        <header className="topbar">
          <button
            className="mobile-menu icon-btn"
            onClick={() => setCollapsed(!collapsed)}
            aria-label="Toggle navigation"
          >
            <Menu size={20} />
          </button>
          <div className="breadcrumbs">
            <span>Workspace</span>
            <ChevronRight size={14} />
            <strong>{active}</strong>
          </div>
          <div className="top-actions">
            <div className="top-search">
              <Search size={16} />
              <input
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setLeadPage(1);
                }}
                placeholder="Search anything..."
                aria-label="Search anything"
              />
            </div>
            <button
              className="icon-btn notification"
              onClick={() => setActive("Notifications")}
              aria-label="Notifications"
            >
              <Bell size={18} />
            </button>
            <button
              className="avatar avatar-blue"
              onClick={logout}
              aria-label="Sign out"
              title="Sign out"
            >
              LA
            </button>
          </div>
        </header>
        <div className="page-wrap">
          <div style={{ display: active === "Users" ? "block" : "none" }}>
            <AdminUsers notify={notify} />
          </div>
          <div style={{ display: active === "Pipeline" ? "block" : "none" }}>
            <PipelineView notify={notify} isAdmin={user.role === "ADMIN"} />
          </div>
          <div style={{ display: active === "Settings" ? "block" : "none" }}>
            <SettingsView user={user} notify={notify} />
          </div>
          <div style={{ display: active === "Calendar" ? "block" : "none" }}>
            <CalendarView
              notify={notify}
              onOpenLead={(reference) => {
                setQuery(reference);
                setLeadPage(1);
                setActive("Leads");
              }}
            />
          </div>
          <div
            style={{
              display:
                active === "Reports" || active === "Team performance"
                  ? "block"
                  : "none",
            }}
          >
            <ReportsView notify={notify} isAdmin={user.role === "ADMIN"} />
          </div>
          <div
            style={{ display: active === "Notifications" ? "block" : "none" }}
          >
            <NotificationsView notify={notify} onOpenLead={(reference) => { setQuery(reference); setLeadPage(1); setActive("Leads"); }} />
          </div>
          <div style={{ display: active === "Audit log" ? "block" : "none" }}>
            <AuditView notify={notify} />
          </div>
          <div style={{ display: active === "Duplicates" ? "block" : "none" }}>
            <DuplicateReviewView notify={notify} />
          </div>
          <div
            style={{
              display:
                active === "Users" ||
                active === "Pipeline" ||
                active === "Settings" ||
                active === "Calendar" ||
                active === "Reports" ||
                active === "Team performance" ||
                active === "Notifications" ||
                active === "Audit log"
                || active === "Duplicates"
                  ? "none"
                  : "block",
            }}
          >
            <div className="page-heading">
              <div>
                <div className="eyebrow">LeadAxis workspace</div>
                <h1>
                  Sales overview <span>✦</span>
                </h1>
                <p>Live metrics from your permitted PostgreSQL records.</p>
              </div>
              <div className="heading-actions">
                <button
                  className="button secondary"
                  onClick={() => setDark(!dark)}
                >
                  {dark ? "Light mode" : "Dark mode"}
                </button>
                <button
                  className="button secondary"
                  onClick={() =>
                    document.getElementById("lead-import")?.click()
                  }
                >
                  Import leads
                </button>
                <input
                  id="lead-import"
                  hidden
                  type="file"
                  accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) importLeads(file);
                    event.currentTarget.value = "";
                  }}
                />
                <button className="button secondary" onClick={exportLeads}>
                  Export leads
                </button>
                <button
                  className="button primary"
                  onClick={() => {
                    setAfterLeadSave("close");
                    setShowModal(true);
                  }}
                >
                  <Plus size={17} /> Add new lead
                </button>
              </div>
            </div>
            <div className="metric-grid">
              <Metric
                label="Active leads"
                value={String(summary.active)}
                change="Live"
                icon={Users}
                tone="violet"
                note="from PostgreSQL"
              />
              <Metric
                label="Conversion rate"
                value={`${conversionRate}%`}
                change={`${summary.converted} converted`}
                icon={TrendingUp}
                tone="blue"
                note="from current scope"
              />
              <Metric
                label="Pipeline value"
                value={`₹${Number(summary.pipelineValue).toLocaleString("en-IN")}`}
                change={`${summary.hot} hot`}
                icon={Target}
                tone="orange"
                note="estimated value"
              />
              <Metric
                label="Follow-ups due"
                value={String(summary.followUpsDue)}
                change="Today"
                icon={Clock3}
                tone="red"
                note="from current scope"
                negative={summary.followUpsDue > 0}
              />
            </div>
            <div className="content-grid">
              <section className="panel leads-panel">
                <div className="panel-header">
                  <div>
                    <h2>{active === "Leads" ? "All leads" : "Recent leads"}</h2>
                    <p>Records visible to the authenticated account.</p>
                  </div>
                  <button
                    className="text-button"
                    onClick={() => setActive("Leads")}
                  >
                    View all leads <ChevronRight size={15} />
                  </button>
                </div>
                <div className="toolbar">
                  <div className="filter-search">
                    <Search size={16} />
                    <input
                      value={query}
                      onChange={(event) => {
                        setQuery(event.target.value);
                        setLeadPage(1);
                      }}
                      placeholder="Search leads..."
                    />
                  </div>
                  <select
                    value={division}
                    onChange={(event) => {
                      setDivision(event.target.value);
                      setLeadPage(1);
                    }}
                    aria-label="Filter by division"
                  >
                    <option>All divisions</option>
                    <option>Studio</option>
                    <option>EdTech</option>
                  </select>
                  <select
                    value={classificationFilter}
                    onChange={(event) => {
                      setClassificationFilter(
                        event.target.value as "ALL" | "HOT" | "COLD",
                      );
                      setLeadPage(1);
                    }}
                    aria-label="Filter by classification"
                  >
                    <option value="ALL">All temperatures</option>
                    <option value="HOT">Hot</option>
                    <option value="COLD">Cold</option>
                  </select>
                  <select
                    value={stageFilter}
                    onChange={(event) => {
                      setStageFilter(event.target.value);
                      setLeadPage(1);
                    }}
                    aria-label="Filter by stage"
                  >
                    <option value="ALL">All stages</option>
                    {[
                      "NEW_LEAD",
                      "CONTACTED",
                      "FOLLOW_UP",
                      "INTERESTED",
                      "PROPOSAL_SENT",
                      "NEGOTIATION",
                      "CONVERTED",
                      "LOST",
                    ].map((stage) => (
                      <option
                        key={stage}
                        value={stage
                          .replaceAll("_", " ")
                          .toLowerCase()
                          .replace(/\b\w/g, (char) => char.toUpperCase())}
                      >
                        {stage
                          .replaceAll("_", " ")
                          .toLowerCase()
                          .replace(/\b\w/g, (char) => char.toUpperCase())}
                      </option>
                    ))}
                  </select>
                  <select
                    value={selectedFilterId}
                    onChange={(event) => applySavedFilter(event.target.value)}
                    aria-label="Saved filters"
                  >
                    <option value="">Saved filters</option>
                    {savedFilters.map((filter) => (
                      <option key={filter.id} value={filter.id}>
                        {filter.name}
                      </option>
                    ))}
                  </select>
                  <button
                    className="filter-button"
                    onClick={() => void saveCurrentFilter()}
                  >
                    <Filter size={15} /> Save filter
                  </button>
                  {selectedFilterId && (
                    <button
                      className="icon-btn"
                      onClick={() => void deleteSavedFilter()}
                      aria-label="Delete saved filter"
                    >
                      ×
                    </button>
                  )}
                </div>
                <div className="table-wrap">
                  {loading ? (
                    <div className="empty">Loading permitted leads…</div>
                  ) : (
                    <table>
                      <thead>
                        <tr>
                          <th>Lead</th>
                          <th>Division</th>
                          <th>Stage</th>
                          <th>Value</th>
                          <th>Next follow-up</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {filteredLeads.map((lead) => (
                          <tr key={lead.id}>
                            <td>
                              <button
                                className="lead-name lead-name-button"
                                onClick={() => setSelectedLead(lead)}
                              >
                                <div className="avatar avatar-blue">
                                  {lead.initials}
                                </div>
                                <div>
                                  <strong>{lead.business}</strong>
                                  <span>
                                    {lead.id} · {lead.owner}
                                  </span>
                                </div>
                              </button>
                            </td>
                            <td>
                              <span
                                className={`division-pill ${lead.division.toLowerCase()}`}
                              >
                                {lead.division}
                              </span>
                            </td>
                            <td>
                              <div className="stage">
                                <i
                                  className={
                                    lead.classification === "Hot"
                                      ? "hot-dot"
                                      : "cold-dot"
                                  }
                                />
                                {lead.stage}
                              </div>
                            </td>
                            <td>
                              <strong className="value">{lead.value}</strong>
                            </td>
                            <td>
                              <span
                                className={
                                  lead.followUp.startsWith("Today")
                                    ? "today-text"
                                    : ""
                                }
                              >
                                {lead.followUp}
                              </span>
                            </td>
                            <td>
                              <div className="heading-actions">
                                {lead.phone && <a className="row-more" href={`tel:${lead.phone}`} aria-label={`Call ${lead.business}`} title="Call">☎</a>}
                                {lead.phone && <a className="row-more" href={`https://wa.me/${lead.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${lead.business}`} title="WhatsApp">W</a>}
                                {lead.email && <a className="row-more" href={`mailto:${lead.email}`} aria-label={`Email ${lead.business}`} title="Email">@</a>}
                                {lead.instagramProfile && <a className="row-more" href={lead.instagramProfile} target="_blank" rel="noreferrer" aria-label={`Open Instagram for ${lead.business}`} title="Instagram">◎</a>}
                                <button type="button" className="row-more" onClick={() => setSelectedLead(lead)} aria-label={`Open ${lead.business}`} title="Open details">
                                  <MoreHorizontal size={18} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  {!loading && filteredLeads.length === 0 && (
                    <div className="empty">No leads match your search.</div>
                  )}
                </div>
                <div className="table-footer">
                  <span>
                    Showing {leadTotal === 0 ? 0 : (leadPage - 1) * 25 + 1}–
                    {Math.min(leadPage * 25, leadTotal)} of {leadTotal} leads
                  </span>
                  <div>
                    <button
                      className="page-btn"
                      disabled={leadPage <= 1}
                      onClick={() =>
                        setLeadPage((page) => Math.max(1, page - 1))
                      }
                    >
                      Previous
                    </button>
                    <span className="page-count">
                      Page {leadPage} of {totalPages}
                    </span>
                    <button
                      className="page-btn"
                      disabled={leadPage >= totalPages}
                      onClick={() =>
                        setLeadPage((page) => Math.min(totalPages, page + 1))
                      }
                    >
                      Next
                    </button>
                  </div>
                </div>
              </section>
              <aside className="right-column">
                <section className="panel action-panel">
                  <div className="panel-header">
                    <div>
                      <h2>Today’s focus</h2>
                      <p>Live follow-up queue</p>
                    </div>
                    <button
                      className="icon-btn"
                      onClick={() => setActive("Calendar")}
                      aria-label="Open follow-up calendar"
                    >
                      <MoreHorizontal size={18} />
                    </button>
                  </div>
                  <div className="focus-progress">
                    <div>
                      <strong>Daily progress</strong>
                      <span>{summary.followUpsDue} follow-ups due</span>
                    </div>
                    <div className="progress-bar">
                      <i
                        style={{
                          width: summary.active
                            ? `${Math.min(100, Math.round(((summary.active - summary.followUpsDue) / summary.active) * 100))}%`
                            : "0%",
                        }}
                      />
                    </div>
                  </div>
                  <div className="task-list">
                    {leadList
                      .filter((lead) => lead.followUp !== "Not scheduled")
                      .slice(0, 3)
                      .map((lead) => (
                        <Task
                          key={lead.id}
                          title={`Follow up with ${lead.business}`}
                          meta={`${lead.followUp} · ${lead.classification} lead`}
                          onComplete={() => completeFollowUp(lead)}
                        />
                      ))}
                    {leadList.filter(
                      (lead) => lead.followUp !== "Not scheduled",
                    ).length === 0 && (
                      <div className="empty">No follow-ups scheduled.</div>
                    )}
                  </div>
                  <button
                    className="full-button"
                    onClick={() => setActive("Calendar")}
                  >
                    Open daily action centre <ChevronRight size={15} />
                  </button>
                </section>
                <section className="panel distribution-panel">
                  <div className="panel-header">
                    <div>
                      <h2>Lead distribution</h2>
                      <p>By business division</p>
                    </div>
                  </div>
                  <div className="distribution">
                    <div className="donut">
                      <div>
                        <strong>{leadList.length}</strong>
                        <span>Total leads</span>
                      </div>
                    </div>
                    <div className="legend">
                      <Legend
                        color="violet"
                        label="Studio"
                        value={String(
                          leadList.filter((lead) => lead.division === "Studio")
                            .length,
                        )}
                        percent={percent(
                          leadList.filter((lead) => lead.division === "Studio")
                            .length,
                          leadList.length,
                        )}
                      />
                      <Legend
                        color="blue"
                        label="EdTech"
                        value={String(
                          leadList.filter((lead) => lead.division === "EdTech")
                            .length,
                        )}
                        percent={percent(
                          leadList.filter((lead) => lead.division === "EdTech")
                            .length,
                          leadList.length,
                        )}
                      />
                    </div>
                  </div>
                  <div className="mini-stats">
                    <div>
                      <span>Hot leads</span>
                      <strong>{summary.hot}</strong>
                    </div>
                    <div>
                      <span>Cold leads</span>
                      <strong>{summary.cold}</strong>
                    </div>
                  </div>
                </section>
              </aside>
            </div>
          </div>
        </div>
      </main>
      {showModal && (
        <div className="modal-backdrop" onClick={() => setShowModal(false)}>
          <form
            className="modal"
            onSubmit={createLead}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                <div className="eyebrow">Quick entry</div>
                <h2>Add new lead</h2>
                <p>Create a persisted lead in your permitted scope.</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowModal(false)}
              >
                <X size={19} />
              </button>
            </div>
            <div className="form-grid">
              {user.role === "ADMIN" && (
                <>
                  <label>
                    Division
                    <select
                      value={newLeadDivisionId}
                      onChange={(event) => {
                        const divisionId = event.target.value;
                        setNewLeadDivisionId(divisionId);
                        setNewLeadOwnerId(
                          leadDivisions.find(
                            (division) => division.id === divisionId,
                          )?.users[0]?.id ?? "",
                        );
                      }}
                    >
                      {leadDivisions.map((division) => (
                        <option key={division.id} value={division.id}>
                          {division.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Owner
                    <select
                      value={newLeadOwnerId}
                      onChange={(event) =>
                        setNewLeadOwnerId(event.target.value)
                      }
                    >
                      {(
                        leadDivisions.find(
                          (division) => division.id === newLeadDivisionId,
                        )?.users ?? []
                      ).map((owner) => (
                        <option key={owner.id} value={owner.id}>
                          {owner.name} · {owner.employeeId}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              <label>
                Business name
                <input
                  autoFocus
                  value={newLeadName}
                  onChange={(event) => setNewLeadName(event.target.value)}
                  required
                  placeholder="e.g. Acme Studio"
                />
              </label>
              <label>
                Owner name
                <input
                  value={newLeadOwnerName}
                  onChange={(event) => setNewLeadOwnerName(event.target.value)}
                  required
                  placeholder="e.g. Priya Sharma"
                />
              </label>
              <label>
                Lead classification
                <div className="segmented">
                  <button
                    type="button"
                    className={
                      newLeadClassification === "HOT" ? "selected" : ""
                    }
                    onClick={() => setNewLeadClassification("HOT")}
                  >
                    Hot
                  </button>
                  <button
                    type="button"
                    className={
                      newLeadClassification === "COLD" ? "selected" : ""
                    }
                    onClick={() => setNewLeadClassification("COLD")}
                  >
                    Cold
                  </button>
                </div>
              </label>
              <label>
                Phone number
                <input
                  value={newLeadPhone}
                  onChange={(event) => setNewLeadPhone(event.target.value)}
                  placeholder="+91 98765 43210"
                />
              </label>
              <label>
                Email address
                <input
                  type="email"
                  value={newLeadEmail}
                  onChange={(event) => setNewLeadEmail(event.target.value)}
                  placeholder="hello@business.com"
                />
              </label>
              <label>
                Lead source
                <input
                  list="lead-sources"
                  value={newLeadSource}
                  onChange={(event) => setNewLeadSource(event.target.value)}
                  placeholder="e.g. Referral, Website"
                />
                <datalist id="lead-sources">
                  {leadSources.map((source) => (
                    <option key={source} value={source} />
                  ))}
                </datalist>
              </label>
              <label>
                Service interest
                <input
                  list="service-interests"
                  value={newLeadServiceInterest}
                  onChange={(event) =>
                    setNewLeadServiceInterest(event.target.value)
                  }
                  placeholder="e.g. Branding, Courses"
                />
                <datalist id="service-interests">
                  {serviceInterests.map((interest) => (
                    <option key={interest} value={interest} />
                  ))}
                </datalist>
              </label>
              <label className="wide">
                Lead link
                <input
                  type="url"
                  value={newLeadLink}
                  onChange={(event) => setNewLeadLink(event.target.value)}
                  placeholder="https://example.com"
                />
              </label>
              <label>
                Estimated value
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={newLeadValue}
                  onChange={(event) => setNewLeadValue(event.target.value)}
                  placeholder="₹ 0"
                />
              </label>
              <label>
                Next follow-up
                <input
                  type="date"
                  value={newLeadFollowUp}
                  min={new Date().toISOString().slice(0, 10)}
                  onChange={(event) => setNewLeadFollowUp(event.target.value)}
                />
              </label>
              <label>
                Follow-up time
                <input
                  type="time"
                  value={newLeadFollowUpTime}
                  onChange={(event) => setNewLeadFollowUpTime(event.target.value)}
                  disabled={!newLeadFollowUp}
                />
              </label>
              <label className="wide">
                Contact done through
                <div className="segmented multi-select">
                  {contactChannels.map((label) => {
                    const value = label.toUpperCase().replace(/\s+/g, "_");
                    return (
                    <button
                      type="button"
                      key={value}
                      className={
                        newLeadChannels.includes(value) ? "selected" : ""
                      }
                      onClick={() =>
                        setNewLeadChannels((current) =>
                          current.includes(value)
                            ? current.filter((channel) => channel !== value)
                            : [...current, value],
                        )
                      }
                    >
                      {label}
                    </button>
                    );
                  })}
                </div>
              </label>
              <label className="wide">
                Comments
                <textarea
                  rows={3}
                  value={newLeadComments}
                  onChange={(event) => setNewLeadComments(event.target.value)}
                  placeholder="Optional context from the first interaction"
                />
              </label>
            </div>
            {formError && (
              <div className="form-error" role="alert">
                {formError}
              </div>
            )}
            <div className="modal-foot">
              <button
                type="button"
                className="button secondary"
                onClick={() => setShowModal(false)}
              >
                Cancel
              </button>
              <button type="submit" className="button secondary" onClick={() => setAfterLeadSave("another")}>
                Save and add another
              </button>
              <button type="submit" className="button secondary" onClick={() => setAfterLeadSave("schedule")}>
                Save and schedule
              </button>
              <button type="submit" className="button primary" onClick={() => setAfterLeadSave("close")}>
                Save lead <ChevronRight size={16} />
              </button>
            </div>
          </form>
        </div>
      )}
      {selectedLead && (
        <LeadDetailPanel
          lead={selectedLead}
          onClose={() => {
            setSelectedLead(null);
            void reloadLeads();
          }}
          notify={notify}
          isAdmin={user.role === "ADMIN"}
          contactOutcomes={contactOutcomes}
        />
      )}
      {toast && (
        <div className="toast">
          <span>✓</span>
          {toast}
        </div>
      )}
      {showHelp && (
        <div className="modal-backdrop" onClick={() => setShowHelp(false)}>
          <section className="modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <div>
                <div className="eyebrow">LeadAxis workspace guide</div>
                <h2>Quick help</h2>
                <p>Use the workspace to capture, follow up, and close leads safely.</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setShowHelp(false)} aria-label="Close help">×</button>
            </div>
            <div className="detail-grid">
              <section><h3>Add a lead</h3><p>Use Add new lead, provide at least one contact path, and choose Save, Save and add another, or Save and schedule.</p></section>
              <section><h3>Work the queue</h3><p>Use Today’s focus and Calendar to complete, reschedule, cancel, or open the associated lead.</p></section>
              <section><h3>Record contact</h3><p>Open a lead to record calls, WhatsApp, Instagram, email, comments, outcomes, and follow-up notes.</p></section>
              <section><h3>Need access?</h3><p>Administrators manage users, divisions, settings, imports, targets, reports, and audit history from the Manage section.</p></section>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function toUiLead(lead: ApiLead): Lead {
  const owner = lead.ownerName ?? "Unassigned";
  return {
    dbId: lead.id,
    version: lead.version,
    id: lead.reference,
    business: lead.businessName,
    owner,
    initials: owner.slice(0, 2).toUpperCase(),
    division: lead.division.name === "EdTech" ? "EdTech" : "Studio",
    classification: lead.classification === "HOT" ? "Hot" : "Cold",
    stage: lead.stage
      .replaceAll("_", " ")
      .toLowerCase()
      .replace(/\b\w/g, (char) => char.toUpperCase()),
    value:
      lead.estimatedValue == null
        ? "—"
        : `₹${Number(lead.estimatedValue).toLocaleString("en-IN")}`,
    followUp: lead.nextFollowUpAt
      ? new Date(lead.nextFollowUpAt).toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          hour: "numeric",
          minute: "2-digit",
        })
      : "Not scheduled",
    followUpId: lead.followUps?.[0]?.id ?? null,
    phone: lead.phone,
    email: lead.email,
    leadLink: lead.leadLink,
    instagramProfile: lead.instagramProfile,
  };
}
function percent(value: number, total: number) {
  return total ? `${Math.round((value / total) * 100)}%` : "0%";
}
function Metric({
  label,
  value,
  change,
  note,
  icon: Icon,
  tone,
  negative = false,
}: {
  label: string;
  value: string;
  change: string;
  note: string;
  icon: typeof Users;
  tone: string;
  negative?: boolean;
}) {
  return (
    <div className="metric-card">
      <div className={`metric-icon ${tone}`}>
        <Icon size={18} />
      </div>
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
      <div className="metric-change">
        <span className={negative ? "negative" : ""}>
          {negative ? "!" : "↗"} {change}
        </span>
        <small>{note}</small>
      </div>
    </div>
  );
}
function Task({
  title,
  meta,
  onComplete,
}: {
  title: string;
  meta: string;
  onComplete: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  async function complete() {
    if (busy) return;
    setBusy(true);
    await onComplete();
    setBusy(false);
  }
  return (
    <button className="task" onClick={() => void complete()} disabled={busy}>
      <span className="check">{busy ? "…" : ""}</span>
      <span>
        <strong>{title}</strong>
        <small>{meta}</small>
      </span>
    </button>
  );
}
function Legend({
  color,
  label,
  value,
  percent: percentage,
}: {
  color: string;
  label: string;
  value: string;
  percent: string;
}) {
  return (
    <div className="legend-row">
      <i className={color} />
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{percentage}</small>
    </div>
  );
}
