"use client";

import { loadCreatorImportCandidates } from "@/lib/creator-import-existing";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Archive, ArchiveRestore, ArrowUpDown, Download, FileSpreadsheet, Plus, Upload } from "lucide-react";
import { useLanguage } from "@/components/os/language-context";
import { useSupabaseAuth } from "@/components/os/supabase-auth-context";
import { PageShell } from "@/components/os/page-shell";
import { Breadcrumb } from "@/components/os/ui/breadcrumb";
import { EmptyState } from "@/components/os/ui/empty-state";
import { AppBadge } from "@/components/os/ui/app-badge";
import { AppButton } from "@/components/os/ui/app-button";
import { AppCard } from "@/components/os/ui/app-card";
import { AppInput } from "@/components/os/ui/app-input";
import { AppSelect } from "@/components/os/ui/app-select";
import { HorizontalScrollArea } from "@/components/os/ui/horizontal-scroll-area";
import { SectionHeader } from "@/components/os/ui/section-header";
import { copy } from "@/lib/translations";
import { creatorDatabaseStatusOptions, marketOptions, platformOptions } from "@/lib/creator-options";
import { databaseTypeOptions, databaseTopicOptions, databaseFormatOptions, databaseTypeLabel, formatCreatorMetric, type CreatorDatabaseRecord } from "@/lib/creator-database-display";
import { createDeterministicImportId, dryRunCreatorImport, parseCreatorImportFile, sourceColumn } from "@/lib/creator-import";
import { confirmAndBatchImport } from "@/lib/creator-import";
import { insertCreatorCrmRows } from "@/lib/creator-crm-supabase";
import type { CreatorRecord, ImportClassification, ImportPreview, ImportResult } from "@/lib/os-types";
import { loadCreatorDatabasePage, setCreatorArchive } from "@/lib/creator-crm-supabase";
import { creatorFollowerPresets, followerRangeIsValid, parseFollowerBound } from "@/lib/creator-follower-filters";


type SortKey = "creatorName" | "platform" | "country" | "creatorType" | "followers" | "status" | "lastContact";

function toCsv(rows: Record<string, string>[]) {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0] ?? {});
  const escape = (value: string) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  return [headers.join(","), ...rows.map((row) => headers.map((header) => escape(row[header] ?? "")).join(","))].join("\n");
}

function valueOrDash(value?: string) {
  return value?.trim() ? value : "—";
}

export default function CreatorDatabasePage() {
  const { pick, locale } = useLanguage();
  const auth = useSupabaseAuth();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [platformFilter, setPlatformFilter] = useState("");
  const [marketFilter, setMarketFilter] = useState("");
  const [nicheFilter, setNicheFilter] = useState("");
  const [topicFilter, setTopicFilter] = useState("");
  const [formatFilter, setFormatFilter] = useState("");
  const [moreFilters, setMoreFilters] = useState(false);
  const [statusFilter, setStatusFilter] = useState("");
  const [followerPreset, setFollowerPreset] = useState("");
  const [minFollowersInput, setMinFollowersInput] = useState("");
  const [maxFollowersInput, setMaxFollowersInput] = useState("");
  const [archived, setArchived] = useState(false);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const archiveInFlight = useRef(false);
  const [sortKey, setSortKey] = useState<SortKey>("creatorName");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<50 | 100>(50);
  const [pageCreators, setPageCreators] = useState<CreatorDatabaseRecord[]>([]);
  const [pageOwnerUserId, setPageOwnerUserId] = useState<string | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedCreatorRecords, setSelectedCreatorRecords] = useState<Record<string, CreatorRecord>>({});
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [importing, setImporting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [importError, setImportError] = useState("");
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [previewFilter, setPreviewFilter] = useState<ImportClassification | "ALL">("ALL");
  const [previewPage, setPreviewPage] = useState(0);
  const importInFlightRef = useRef(false);
  const pageRequestRef = useRef(0);
  const filterLabels = locale === "zh"
    ? { platform: "平台", country: "国家/地区", creatorType: "达人类型", status: "跟进状态", all: "全部" }
    : { platform: "Platform", country: "Country / Market", creatorType: "Creator Type", status: "Status", all: "All" };
  const formatFilterOption = (field: string, value: string) => `${field} · ${value}`;
  const marketName = (value: string, label: string) => {
    if (locale === "zh") return label;
    const englishNames: Record<string, string> = {
      US: "United States",
      UK: "United Kingdom",
      UAE: "United Arab Emirates",
    };
    return englishNames[value] ?? label;
  };
  const statusName = (value: string, fallback: string) => {
    if (locale !== "zh") return fallback;
    const chineseNames: Record<string, string> = {
      new: "新建",
      to_audit: "待审核",
      approved: "已通过",
      contacted: "已联系",
      replied: "已回复",
      sample_sent: "已寄样",
      content_scheduled: "已排期",
      posted: "已发布",
      reviewed: "已复盘",
    };
    return chineseNames[value] ?? fallback;
  };

  const minFollowers = parseFollowerBound(minFollowersInput);
  const maxFollowers = parseFollowerBound(maxFollowersInput);
  const followerRangeError = (minFollowersInput.trim() && minFollowers === null)
    || (maxFollowersInput.trim() && maxFollowers === null)
    || !followerRangeIsValid({ minFollowers, maxFollowers });

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2400);
  };

  const selectedCount = selectedIds.length;
  const filteredCreators = pageOwnerUserId === auth.session?.user?.id ? pageCreators : [];
  const firstVisibleRow = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastVisibleRow = Math.min(page * pageSize, totalCount);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const userId = auth.session?.user?.id;
    if (!auth.ready || !userId) {
      queueMicrotask(() => {
        setPageCreators([]);
        setPageOwnerUserId(null);
        setTotalCount(0);
        setPageLoading(false);
      });
      return;
    }

    const requestId = ++pageRequestRef.current;
    if (followerRangeError) {
      queueMicrotask(() => {
        if (pageRequestRef.current !== requestId) return;
        setPageCreators([]);
        setPageOwnerUserId(userId);
        setTotalCount(0);
        setPageError(locale === "zh" ? "请输入有效的粉丝数区间。" : "Enter a valid follower range.");
        setPageLoading(false);
      });
      return () => { pageRequestRef.current += 1; };
    }
    queueMicrotask(() => {
      if (pageRequestRef.current === requestId) {
        setPageLoading(true);
        setPageError("");
      }
    });
    void loadCreatorDatabasePage(userId, {
      page,
      pageSize,
      search: debouncedSearch,
      platform: platformFilter,
      country: marketFilter,
      creatorType: nicheFilter,
      topic: topicFilter,
      format: formatFilter,
      status: statusFilter,
      archived,
      sortKey,
      sortDirection,
      minFollowers,
      maxFollowers,
    }).then((result) => {
      if (pageRequestRef.current !== requestId) return;
      setPageCreators(result.creators);
      setPageOwnerUserId(userId);
      setTotalCount(result.totalCount);
      const maxPage = Math.max(1, Math.ceil(result.totalCount / pageSize));
      if (page > maxPage) {
        setPage(maxPage);
        return;
      }
      if (result.message) setPageError(result.message);
    }).catch((loadError: unknown) => {
      if (pageRequestRef.current !== requestId) return;
      setPageError(loadError instanceof Error ? loadError.message : "Failed to load creators.");
      setPageCreators([]);
      setTotalCount(0);
    }).finally(() => {
      if (pageRequestRef.current === requestId) setPageLoading(false);
    });

    return () => {
      pageRequestRef.current += 1;
    };
  }, [archived, auth.ready, auth.session?.user?.id, page, pageSize, debouncedSearch, platformFilter, marketFilter, nicheFilter, topicFilter, formatFilter, statusFilter, sortKey, sortDirection, minFollowers, maxFollowers, followerRangeError, locale, refreshVersion]);
  const previewPageSize = 50;
  const previewRows = useMemo(() => {
    if (!importPreview) return [];
    const filtered = previewFilter === "ALL"
      ? importPreview.rows
      : importPreview.rows.filter((row) => row.classification === previewFilter);
    return filtered.slice(previewPage * previewPageSize, (previewPage + 1) * previewPageSize);
  }, [importPreview, previewFilter, previewPage]);

  const handleImportFile = async (file?: File) => {
    setImportError("");
    setImportResult(null);
    setImportPreview(null);
    setPreviewPage(0);
    setPreviewFilter("ALL");
    if (!file) return;
    if (!auth.session?.user?.id) {
      setImportError("Sign in before preparing an import preview.");
      return;
    }
    setAnalyzing(true);
    try {
      const rows = await parseCreatorImportFile(file.name, await file.arrayBuffer());
      const existingCreators = await loadCreatorImportCandidates(getSupabaseBrowserClient(), auth.session.user.id);
      const existingIds = new Set(existingCreators.map((creator) => creator.id));
      const alreadyImportedRows = new Set<string>();
      const fileIdentity = rows.find((row) => row.fileIdentity)?.fileIdentity;
      const userId = auth.session.user.id;
      if (fileIdentity) {
        await Promise.all(rows.map(async (row) => {
          const id = await createDeterministicImportId(userId, fileIdentity, row.sheetName, row.rowNumber);
          if (existingIds.has(id)) alreadyImportedRows.add(`${row.sheetName}\u0000${row.rowNumber}`);
        }));
      }
      const preview = dryRunCreatorImport(file.name, rows, existingCreators, undefined, alreadyImportedRows);
      setImportPreview(preview);
    } catch (parseError) {
      setImportError(parseError instanceof Error ? parseError.message : "Failed to parse import file.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleConfirmImport = async () => {
    if (importInFlightRef.current || !importPreview || !auth.session?.user?.id || importPreview.counts.NEW === 0) return;
    const confirmed = window.confirm(
      `Import ${importPreview.counts.NEW.toLocaleString()} NEW creators into your Supabase Creator Database? Possible duplicates and invalid rows will be skipped.`,
    );
    if (!confirmed) return;
    importInFlightRef.current = true;
    setImportError("");
    setImporting(true);
    try {
      const result = await confirmAndBatchImport(
        importPreview,
        { confirmed: true, userId: auth.session.user.id },
        insertCreatorCrmRows,
      );
      setImportResult(result);
      setRefreshVersion((version) => version + 1);
    } catch (importFailure) {
      setImportError(importFailure instanceof Error ? importFailure.message : "Import failed.");
    } finally {
      importInFlightRef.current = false;
      setImporting(false);
    }
  };

  const toggleSelected = (creator: CreatorRecord) => {
    const isSelected = selectedIds.includes(creator.id);
    setSelectedIds((prev) => isSelected ? prev.filter((item) => item !== creator.id) : [...prev, creator.id]);
    setSelectedCreatorRecords((prev) => {
      if (isSelected) {
        const next = { ...prev };
        delete next[creator.id];
        return next;
      }
      return { ...prev, [creator.id]: creator };
    });
  };

  const toggleSelectAll = () => {
    const currentPageIds = filteredCreators.map((item) => item.id);
    const allPageSelected = currentPageIds.length > 0 && currentPageIds.every((id) => selectedIds.includes(id));
    if (allPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !currentPageIds.includes(id)));
      setSelectedCreatorRecords((prev) => {
        const next = { ...prev };
        currentPageIds.forEach((id) => delete next[id]);
        return next;
      });
      return;
    }
    setSelectedIds((prev) => [...new Set([...prev, ...currentPageIds])]);
    setSelectedCreatorRecords((prev) => ({
      ...prev,
      ...Object.fromEntries(filteredCreators.map((creator) => [creator.id, creator])),
    }));
  };

  const exportCreators = (rows: CreatorRecord[] = filteredCreators) => {
    if (rows.length === 0) return;
    const csv = toCsv(
      rows.map((creator) => ({
        creatorName: creator.creatorName,
        gender: creator.gender ?? "",
        platform: creator.platform,
        handle: creator.handle ?? "",
        profileUrl: creator.profileLink,
        country: creator.country,
        language: creator.language ?? "",
        niche: creator.niche,
        followers: creator.followers,
        avgViews: creator.averageViews,
        engagementRate: creator.engagementRate,
        email: creator.email,
        contactMethod: creator.contactMethod ?? "",
        contactDetails: creator.contactDetails ?? "",
        whatsapp: creator.whatsapp ?? "",
        status: creator.status,
        contacted: creator.contacted === null || creator.contacted === undefined ? "" : String(creator.contacted),
        contactDate: creator.contactDate ?? "",
        progress: creator.progress ?? "",
        rate: creator.rate,
        targetProduct: creator.targetProduct ?? "",
        collaborationType: creator.collaborationType ?? "",
        nextStep: creator.nextStep,
        followUpDate: creator.followUpDate ?? "",
        source: creator.source ?? "",
        sourceRowNumber: creator.sourceRowNumber?.toString() ?? "",
        lastContacted: creator.lastContact ?? "",
        notes: creator.notes,
      })),
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `creator-database-${Date.now()}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    showToast("CSV exported.");
  };

  const changeArchive = async (ids: string[], archive: boolean) => {
    if (!auth.session?.user?.id || archiveInFlight.current || !ids.length) return;
    archiveInFlight.current = true;
    setArchiveBusy(true);
    setError("");
    try {
      setSelectedIds([]);
      setSelectedCreatorRecords({});
      for (let start = 0; start < ids.length; start += 1000) {
        await setCreatorArchive(ids.slice(start, start + 1000), archive);
      }
      showToast(pick(archive ? copy.creatorArchive.archivedNotice : copy.creatorArchive.restoredNotice));
    } catch (archiveError) {
      setError(archiveError instanceof Error ? archiveError.message : pick(copy.creatorArchive.error));
    } finally {
      setRefreshVersion((version) => version + 1);
      setArchiveBusy(false);
      archiveInFlight.current = false;
    }
  };

  const emptyActions = (
    <div className="flex flex-wrap gap-2">
      <Link href="/creator-crm/new">
        <AppButton variant="primary" iconLeft={<Plus className="h-4 w-4" />}>
          {pick(copy.actions.addCreatorManually)}
        </AppButton>
      </Link>
    </div>
  );

  return (
    <PageShell
      title={pick(copy.nav.creatorDatabase)}
      description={pick(copy.creatorCrm.description)}
      headerAction={
        <div className="flex flex-wrap gap-2">
          <Link href="/creator-crm/new">
            <AppButton variant="primary" iconLeft={<Plus className="h-4 w-4" />}>
              {pick(copy.actions.addCreatorManually)}
            </AppButton>
          </Link>
          <AppButton
            variant="secondary"
            iconLeft={<Upload className="h-4 w-4" />}
            disabled={!auth.session?.user?.id || pageLoading || analyzing || importing}
            onClick={() => document.getElementById("creator-import-file")?.click()}
          >
            Import Creators
          </AppButton>
          <AppButton
            variant="secondary"
            iconLeft={<Download className="h-4 w-4" />}
            onClick={() => exportCreators()}
          >
            {pick(copy.actions.exportCsv)}
          </AppButton>
        </div>
      }
    >
      <Breadcrumb
        items={[
          { label: pick(copy.nav.dashboard), href: "/" },
          { label: pick(copy.nav.creatorDatabase) },
        ]}
      />
      <input
        id="creator-import-file"
        type="file"
        accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        className="sr-only"
        disabled={!auth.session?.user?.id || pageLoading || analyzing || importing}
        onChange={(event) => {
          void handleImportFile(event.target.files?.[0]);
          event.currentTarget.value = "";
        }}
      />
      {!auth.session?.user?.id ? <p className="my-3 text-sm text-amber-700">Sign in to view the shared Supabase Creator database.</p> : null}
      {pageLoading ? <p className="my-3 text-sm">Loading creator page from Supabase...</p> : null}


      {toast ? (
        <div className="fixed bottom-4 right-4 z-50 rounded-2xl border border-[#E5E7EB] bg-white px-4 py-3 text-sm text-[#111827] shadow-lg">
          {toast}
        </div>
      ) : null}

      <AppCard className="mb-4 p-5" tone="purple">
        <SectionHeader
          title="Creator Import"
          description="Upload a CSV or XLSX to parse, normalize, validate, and preview rows. Uploading never writes to Supabase."
          action={<FileSpreadsheet aria-hidden="true" className="h-5 w-5 text-neutral-600" />}
        />
        {analyzing ? <p className="mt-3 text-sm">Parsing file / Checking existing creators…</p> : null}
        {importError ? <p role="alert" className="mt-3 text-sm text-red-700">{importError}</p> : null}
        {importResult ? (
          <div className="mt-3 rounded-xl bg-white p-3 text-sm">
            <p>
              Import report: {importResult.inserted} inserted, {importResult.alreadyImported} already imported / skipped existing,
              {" "}{importResult.skippedDuplicate} skipped duplicate preview, {importResult.skippedInvalid} skipped invalid,
              {" "}{importResult.failed} failed.
            </p>
            {importResult.failed > 0 ? (
              <details className="mt-2">
                <summary className="cursor-pointer">Batch failure details</summary>
                <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5">
                  {importResult.errors.filter((item) => item.code === "batch_insert_failed").map((item, index) => (
                    <li key={`${item.sheetName}-${item.rowNumber}-${index}`}>
                      {item.sheetName} row {item.rowNumber}: {item.message}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </div>
        ) : null}
        {importPreview ? (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="os-mini-tag">{importPreview.fileName}</span>
              <span className="os-mini-tag">{importPreview.rows.length.toLocaleString()} rows</span>
              <span className="rounded-full bg-green-100 px-3 py-1 text-green-800">NEW {importPreview.counts.NEW}</span>
              <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-800">POSSIBLE_DUPLICATE {importPreview.counts.POSSIBLE_DUPLICATE}</span>
              <span className="rounded-full bg-red-100 px-3 py-1 text-red-800">INVALID {importPreview.counts.INVALID}</span>
            </div>

            <details className="rounded-xl border border-[#E5E7EB] bg-white p-3">
              <summary className="cursor-pointer font-semibold">Field mapping preview (first row)</summary>
              <div className="mt-3 overflow-x-auto">
                <table className="os-table min-w-[700px]">
                  <thead><tr><th>Source column</th><th>Destination field</th><th>Normalized sample</th></tr></thead>
                  <tbody>
                    {[
                      ["序号", "source_row_number (reference only)", importPreview.rows[0]?.sourceRowNumber],
                      [sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "name") ?? sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "handle"), "name", importPreview.rows[0]?.creator.creatorName],
                      [sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "gender"), "gender", importPreview.rows[0]?.creator.gender],
                      [sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "niche"), "niche", importPreview.rows[0]?.creator.niche],
                      [sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "profile"), "profile_url", importPreview.rows[0]?.creator.profileLink],
                      [sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "platform") ?? sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "profile"), "platform", importPreview.rows[0]?.creator.platform],
                      [sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "handle") ?? sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "profile"), "handle", importPreview.rows[0]?.creator.handle],
                      [sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "country"), "country", importPreview.rows[0]?.creator.country],
                      [sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "followers"), "followers (bigint)", importPreview.rows[0]?.creator.followers],
                      [sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "averageViews"), "average_views (bigint)", importPreview.rows[0]?.creator.averageViews],
                      [sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "targetProduct"), "target_product", importPreview.rows[0]?.creator.targetProduct],
                      [sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "collaborationType"), "collaboration_type", importPreview.rows[0]?.creator.collaborationType],
                      [sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "rate"), "rate (text)", importPreview.rows[0]?.creator.rate],
                      [sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "contacted"), "contacted / status", importPreview.rows[0]?.creator.contacted],
                      [sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "contactDate"), "contact_date / last_contacted_at", importPreview.rows[0]?.creator.contactDate],
                      [sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "note") ?? "Research evidence / 研究资料", "note", importPreview.rows[0]?.creator.notes],
                      [sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "email") ?? sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "contact"), "email", importPreview.rows[0]?.creator.email],
                      [sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "whatsapp") ?? sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "contact"), "whatsapp", importPreview.rows[0]?.creator.whatsapp],
                      [[sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "contact"), sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "email"), sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "whatsapp")].filter(Boolean).join(" / "), "contact_method / contact_details", importPreview.rows[0]?.creator.contactDetails],
                      [sourceColumn(importPreview.rows[0]?.sourceColumns ?? [], "progress"), "progress", importPreview.rows[0]?.creator.progress],
                      ["Sheet 名称", "source", importPreview.rows[0] ? `historical:${importPreview.rows[0].sheetName}` : ""],
                    ].map(([source, destination, sample], index) => (
                      <tr key={`${source}-${destination}-${index}`}>
                        <td>{source || "—"}</td><td>{destination}</td><td>{sample === null || sample === undefined || sample === "" ? "—" : String(sample)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium">Inspect rows:</span>
              <AppSelect value={previewFilter} onChange={(event) => { setPreviewFilter(event.target.value as ImportClassification | "ALL"); setPreviewPage(0); }}>
                <option value="ALL">All rows</option>
                <option value="NEW">NEW</option>
                <option value="POSSIBLE_DUPLICATE">POSSIBLE_DUPLICATE</option>
                <option value="INVALID">INVALID</option>
              </AppSelect>
              <span className="text-sm text-[#6B7280]">
                {previewFilter === "ALL" ? importPreview.rows.length : importPreview.counts[previewFilter]} rows
              </span>
            </div>
            <div className="overflow-x-auto rounded-xl border border-[#E5E7EB] bg-white">
              <table className="os-table min-w-[1000px]">
                <thead><tr><th>Classification</th><th>Sheet / Row</th><th>Creator</th><th>Platform / Handle</th><th>Validation</th><th>Duplicate matches</th></tr></thead>
                <tbody>
                  {previewRows.map((row) => (
                    <tr key={`${row.sheetName}-${row.sourceRowNumber}`}>
                      <td>{row.classification}</td>
                      <td>{row.sheetName} / {row.sourceRowNumber}</td>
                      <td>{row.creator.creatorName || "—"}</td>
                      <td>{[row.creator.platform, row.creator.handle].filter(Boolean).join(" / ") || "—"}</td>
                      <td className="max-w-[340px] whitespace-normal">
                        {row.validationErrors.length ? row.validationErrors.map((item, index) => (
                          <p key={`${item.code}-${index}`} className={item.severity === "error" ? "text-red-700" : "text-amber-700"}>
                            {item.severity.toUpperCase()}: {item.message}
                          </p>
                        )) : "—"}
                      </td>
                      <td className="whitespace-normal">
                        {row.duplicateMatches.length ? row.duplicateMatches.map((match, index) => (
                          <p key={`${match.matchedBy}-${index}`}>
                            {match.matchedBy} ({match.confidence}) — {match.creatorId ?? `${match.sheetName ?? "Sheet"} row ${match.matchedRowNumber}`}
                          </p>
                        )) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm text-[#6B7280]">
                Page {previewPage + 1} of {Math.max(1, Math.ceil((previewFilter === "ALL" ? importPreview.rows.length : importPreview.counts[previewFilter]) / previewPageSize))}; duplicate and invalid rows will be skipped.
              </span>
              <div className="flex gap-2">
                <AppButton variant="secondary" disabled={previewPage === 0} onClick={() => setPreviewPage((page) => Math.max(0, page - 1))}>Previous</AppButton>
                <AppButton
                  variant="secondary"
                  disabled={(previewPage + 1) * previewPageSize >= (previewFilter === "ALL" ? importPreview.rows.length : importPreview.counts[previewFilter])}
                  onClick={() => setPreviewPage((page) => page + 1)}
                >Next</AppButton>
                <AppButton variant="primary" disabled={importing || importPreview.counts.NEW === 0} onClick={() => void handleConfirmImport()}>
                  {importing ? "Importing…" : `Confirm Import (${importPreview.counts.NEW})`}
                </AppButton>
              </div>
            </div>
          </div>
        ) : null}
      </AppCard>

      <AppCard className="p-5">
        <SectionHeader
          title={pick(copy.nav.creatorDatabase)}
          description={pick(copy.creatorCrm.description)}
          action={
            selectedCount > 0 ? (
              <div className="flex flex-wrap gap-2">
                <AppButton
                  variant="secondary"
                  iconLeft={<Download className="h-4 w-4" />}
                  onClick={() => exportCreators(Object.values(selectedCreatorRecords).filter((item) => selectedIds.includes(item.id)))}
                >
                  {pick(copy.actions.exportCsv)}
                </AppButton>
                <AppButton
                  variant="secondary"
                  iconLeft={archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                  disabled={archiveBusy || pageLoading}
                  onClick={() => void changeArchive(selectedIds, !archived)}
                >
                  {pick(archived ? copy.creatorArchive.restoreSelected : copy.creatorArchive.archiveSelected)}
                </AppButton>
              </div>
            ) : null
          }
        />

        <div className="mt-4 space-y-3">
          <label className="block">
            <span className="sr-only">{pick(copy.common.search)}</span>
            <AppInput value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder={locale === "zh" ? "搜索达人、账号、国家、邮箱或备注" : "Search creator, handle, country, email or notes"} />
          </label>
          <AppSelect className="workspace-sort-input" aria-label={pick(copy.creatorArchive.filter)} value={archived ? "archived" : "active"}
            onChange={(event) => {
              setArchived(event.target.value === "archived");
              setPage(1);
              setSelectedIds([]);
              setSelectedCreatorRecords({});
            }}>
            <option value="active">{pick(copy.creatorArchive.active)}</option>
            <option value="archived">{pick(copy.creatorArchive.archived)}</option>
          </AppSelect>
          <div className="workspace-filter-bar" data-testid="core-filters">
          <AppSelect aria-label="Platform" value={platformFilter} onChange={(event) => { setPlatformFilter(event.target.value); setPage(1); }}>
            <option value="">{formatFilterOption(filterLabels.platform, filterLabels.all)}</option>
            {platformOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {formatFilterOption(filterLabels.platform, pick(option.label))}
              </option>
            ))}
          </AppSelect>

          <AppSelect aria-label="Country / Market" value={marketFilter} onChange={(event) => { setMarketFilter(event.target.value); setPage(1); }}>
            <option value="">{formatFilterOption(filterLabels.country, filterLabels.all)}</option>
            {marketOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {formatFilterOption(filterLabels.country, marketName(option.value, pick(option.label)))}
              </option>
            ))}
          </AppSelect>

          <AppSelect value={nicheFilter} onChange={(event) => { setNicheFilter(event.target.value); setPage(1); }} aria-label={filterLabels.creatorType}>
            <option value="">{formatFilterOption(filterLabels.creatorType, filterLabels.all)}</option>
            {databaseTypeOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {formatFilterOption(filterLabels.creatorType, pick(option.label))}
              </option>
            ))}
          </AppSelect>

          <AppSelect aria-label="Status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}>
            <option value="">{formatFilterOption(filterLabels.status, filterLabels.all)}</option>
            {creatorDatabaseStatusOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {formatFilterOption(filterLabels.status, statusName(option.value, pick(option.label)))}
              </option>
            ))}
          </AppSelect>

          </div>
          <div className="flex flex-wrap items-center gap-2">
            <AppButton variant="secondary" aria-expanded={moreFilters} aria-controls="classification-more-filters" onClick={() => setMoreFilters(value => !value)}>
              {locale === "zh" ? "更多筛选" : "More Filters"}{topicFilter || formatFilter ? ` (${Number(Boolean(topicFilter)) + Number(Boolean(formatFilter))})` : ""}
            </AppButton>
            <AppButton variant="text" onClick={() => { setSearch(""); setDebouncedSearch(""); setPlatformFilter(""); setMarketFilter(""); setNicheFilter(""); setStatusFilter(""); setTopicFilter(""); setFormatFilter(""); setFollowerPreset(""); setMinFollowersInput(""); setMaxFollowersInput(""); setPage(1); }}>
              {locale === "zh" ? "清空筛选" : "Clear filters"}
            </AppButton>
          </div>
          {moreFilters ? <div id="classification-more-filters" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <AppSelect aria-label="Content Topic" value={topicFilter} onChange={event => { setTopicFilter(event.target.value); setPage(1); }}>
              <option value="">{formatFilterOption(locale === "zh" ? "内容主题" : "Content Topic", filterLabels.all)}</option>
              {databaseTopicOptions.map(option => <option key={option.value} value={option.value}>{formatFilterOption(locale === "zh" ? "内容主题" : "Content Topic", pick(option.label))}</option>)}
            </AppSelect>
            <AppSelect aria-label="Content Format" value={formatFilter} onChange={event => { setFormatFilter(event.target.value); setPage(1); }}>
              <option value="">{formatFilterOption(locale === "zh" ? "内容形式" : "Content Format", filterLabels.all)}</option>
              {databaseFormatOptions.map(option => <option key={option.value} value={option.value}>{formatFilterOption(locale === "zh" ? "内容形式" : "Content Format", pick(option.label))}</option>)}
            </AppSelect>
          </div> : null}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3" data-testid="follower-filters">
            <label className="grid gap-1 text-sm">
              {locale === "zh" ? "粉丝数区间" : "Follower range"}
              <AppSelect value={followerPreset} onChange={(event) => {
                const value = event.target.value;
                const preset = creatorFollowerPresets.find((item) => item.value === value);
                setFollowerPreset(value);
                setMinFollowersInput(preset?.minFollowers == null ? "" : String(preset.minFollowers));
                setMaxFollowersInput(preset?.maxFollowers == null ? "" : String(preset.maxFollowers));
                setPage(1);
              }}>
                <option value="">{locale === "zh" ? "自定义 / 不限" : "Custom / Any"}</option>
                {creatorFollowerPresets.map((preset) => <option key={preset.value} value={preset.value}>{pick(preset.label)}</option>)}
              </AppSelect>
            </label>
            <label className="grid gap-1 text-sm">
              {locale === "zh" ? "最低粉丝数" : "Minimum followers"}
              <AppInput inputMode="numeric" min={0} type="number" value={minFollowersInput} placeholder={locale === "zh" ? "不限" : "No minimum"}
                onChange={(event) => { setFollowerPreset(""); setMinFollowersInput(event.target.value); setPage(1); }} />
            </label>
            <label className="grid gap-1 text-sm">
              {locale === "zh" ? "最高粉丝数" : "Maximum followers"}
              <AppInput inputMode="numeric" min={0} type="number" value={maxFollowersInput} placeholder={locale === "zh" ? "不限" : "No maximum"}
                onChange={(event) => { setFollowerPreset(""); setMaxFollowersInput(event.target.value); setPage(1); }} />
            </label>
          </div>
          {followerRangeError ? <p role="alert" className="text-sm text-red-700">{locale === "zh" ? "粉丝数必须是非负整数，且最低值不能高于最高值。" : "Follower bounds must be non-negative integers, with minimum no greater than maximum."}</p> : null}
          <div className="flex flex-wrap items-center gap-2">
          <AppSelect className="workspace-sort-input" aria-label={locale === "zh" ? "排序字段" : "Sort field"} value={sortKey} onChange={(event) => { setSortKey(event.target.value as SortKey); setPage(1); }}>
            <option value="creatorName">Sort: Creator</option>
            <option value="platform">Sort: Platform</option>
            <option value="country">Sort: Country</option>
            <option value="creatorType">Sort: Creator Type</option>
            <option value="followers">Sort: Followers</option>
            <option value="status">Sort: Status</option>
            <option value="lastContact">Sort: Last Contact</option>
          </AppSelect>

          <AppButton
            variant="secondary"
            iconLeft={<ArrowUpDown className="h-4 w-4" />}
            onClick={() => { setSortDirection((prev) => (prev === "asc" ? "desc" : "asc")); setPage(1); }}
          >
            {sortDirection.toUpperCase()}
          </AppButton>
          </div>
        </div>

        {error ? (
          <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        ) : null}

        <div className="workspace-pagination mt-4">
          <span className="os-mini-tag">{totalCount.toLocaleString()} creators</span>
          <span className="os-helper-text">
            {selectedCount > 0 ? `${selectedCount} selected` : "No selection"}
          </span>
          <span className="os-helper-text">{firstVisibleRow.toLocaleString()}–{lastVisibleRow.toLocaleString()} of {totalCount.toLocaleString()}</span>
          <div className="workspace-pagination-controls">
            <span className="os-helper-text">Rows</span>
            <AppSelect value={String(pageSize)} onChange={(event) => { setPageSize(Number(event.target.value) as 50 | 100); setPage(1); }} aria-label="Rows per page">
              <option value="50">50</option>
              <option value="100">100</option>
            </AppSelect>
            <AppButton variant="secondary" disabled={page <= 1 || pageLoading} onClick={() => setPage((current) => current - 1)}>Previous</AppButton>
            <AppButton variant="secondary" disabled={page * pageSize >= totalCount || pageLoading} onClick={() => setPage((current) => current + 1)}>Next</AppButton>
          </div>
        </div>

        {pageError ? <p role="alert" className="mt-4 text-sm text-red-700">{pageError}</p> : null}
        {!pageLoading && !pageError && filteredCreators.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title={pick(copy.creatorCrm.emptyTitle)}
              description={pick(copy.creatorCrm.emptyDescription)}
              action={emptyActions}
            />
          </div>
        ) : (
          <HorizontalScrollArea className="mt-4 rounded-2xl border border-[#E5E7EB] bg-white" scrollClassName="rounded-2xl">
            <table className="os-table workspace-creator-table min-w-[960px]">
              <thead>
                <tr>
                  <th className="os-table-sticky-select">
                    <input
                      type="checkbox"
                      checked={filteredCreators.length > 0 && filteredCreators.every((creator) => selectedIds.includes(creator.id))}
                      onChange={toggleSelectAll}
                    />
                  </th>
                  <th className="os-db-sticky-creator">{locale === "zh" ? "达人" : "Creator"}</th>
                  <th>{filterLabels.platform}</th>
                  <th>{filterLabels.country}</th>
                  <th>{filterLabels.creatorType}</th>
                  <th>{locale === "zh" ? "粉丝数" : "Followers"}</th>
                  <th>{locale === "zh" ? "平均播放" : "Avg Views"}</th>
                  <th>{filterLabels.status}</th>
                  <th>{locale === "zh" ? "操作" : "Actions"}</th>
                </tr>
              </thead>
              <tbody>
                {filteredCreators.map((creator) => (
                  <tr key={creator.id}>
                    <td className="os-table-sticky-select">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(creator.id)}
                        onChange={() => toggleSelected(creator)}
                      />
                    </td>
                    <td className="os-db-sticky-creator">
                      <div className="os-db-sticky-creator-content">
                        <Link href={`/creator-crm/${creator.id}`} className="os-db-creator-name font-semibold text-[#111827] underline-offset-2 hover:underline" title={creator.creatorName}>{valueOrDash(creator.creatorName)}</Link>
                        <p className="os-db-creator-profile os-helper-text" title={creator.profileLink}>{creator.handle ? `@${creator.handle.replace(/^@/, "")}` : valueOrDash(creator.profileLink)}</p>
                      </div>
                    </td>
                    <td>{valueOrDash(creator.platform)}</td>
                    <td>{valueOrDash(creator.country)}</td>
                    <td>{databaseTypeLabel(creator.creatorType, locale)}</td>
                    <td title={creator.followers}>{formatCreatorMetric(creator.followers)}</td>
                    <td title={creator.averageViews}>{formatCreatorMetric(creator.averageViews)}</td>
                    <td><AppBadge status={creator.status} /></td>
                    <td>
                      <div className="flex flex-wrap gap-2">
                        <Link href={`/creator-crm/${creator.id}`}>
                          <AppButton variant="text">{pick(copy.actions.view)}</AppButton>
                        </Link>
                        <Link href={`/creator-crm/new?id=${creator.id}`}>
                          <AppButton variant="text">{pick(copy.actions.edit)}</AppButton>
                        </Link>
                        <Link
                          href={
                            creator.profileLink
                              ? `/creator-auditor?profile=${encodeURIComponent(creator.profileLink)}`
                              : "/creator-auditor"
                          }
                        >
                          <AppButton variant="text">{pick(copy.actions.runAuditor)}</AppButton>
                        </Link>
                        <AppButton
                          variant="text"
                          iconLeft={creator.archivedAt ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                          disabled={archiveBusy || pageLoading}
                          onClick={() => void changeArchive([creator.id], !creator.archivedAt)}
                        >
                          {pick(creator.archivedAt ? copy.creatorArchive.restore : copy.creatorArchive.archive)}
                        </AppButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </HorizontalScrollArea>
        )}
      </AppCard>
    </PageShell>
  );
}
