"use client";

import { useEffect, useState } from "react";
import { PUBLIC_CONFIG } from "@/lib/stellar";

export interface AnalyticsBatchInput {
  batchId: string;
  batchCode: string;
  unitCount: number;
  activatedCount: number;
  scanCount?: number;
  recalled: boolean;
}

export interface RegionScanAnomaly {
  region: string;
  scanCount: number;
  suspiciousCount: number;
  riskLevel: "low" | "medium" | "high";
}

export interface BrandAnalyticsResponse {
  totalCommittedUnits?: number;
  activatedUnits?: number;
  activationRatePct?: number;
  suspiciousScanAlerts?: number;
  activeRecalls?: number;
  regionHeatmap?: RegionScanAnomaly[];
}

interface BrandAnalyticsPanelProps {
  batches: AnalyticsBatchInput[];
  token?: string | null;
  initialAnalytics?: BrandAnalyticsResponse | null;
}

function getHeatmapCellStyle(riskLevel: RegionScanAnomaly["riskLevel"]): string {
  switch (riskLevel) {
    case "high":
      return "border-red-300 bg-red-100 text-red-900";
    case "medium":
      return "border-amber-300 bg-amber-100 text-amber-900";
    default:
      return "border-emerald-200 bg-emerald-50 text-emerald-900";
  }
}

export function BrandAnalyticsPanel({
  batches,
  token = null,
  initialAnalytics = null,
}: BrandAnalyticsPanelProps) {
  const [analytics, setAnalytics] = useState<BrandAnalyticsResponse | null>(initialAnalytics);
  const [analyticsUnavailable, setAnalyticsUnavailable] = useState(false);

  useEffect(() => {
    setAnalytics(initialAnalytics);
  }, [initialAnalytics]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    async function fetchAnalytics() {
      try {
        const res = await fetch(`${PUBLIC_CONFIG.apiUrl}/v1/brands/analytics`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          if (!cancelled) setAnalyticsUnavailable(true);
          return;
        }
        const data = (await res.json()) as BrandAnalyticsResponse;
        if (!cancelled) {
          setAnalytics(data);
          setAnalyticsUnavailable(false);
        }
      } catch {
        if (!cancelled) setAnalyticsUnavailable(true);
      }
    }

    void fetchAnalytics();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const derivedTotalUnits = batches.reduce((sum, b) => sum + b.unitCount, 0);
  const derivedActivatedUnits = batches.reduce((sum, b) => sum + b.activatedCount, 0);
  const derivedActiveRecalls = batches.filter((b) => b.recalled).length;
  const derivedSuspiciousAlerts = batches.reduce(
    (sum, b) => sum + (b.scanCount && b.unitCount > 0 && b.scanCount > b.unitCount * 3 ? 1 : 0),
    0,
  );

  const totalUnits = analytics?.totalCommittedUnits ?? derivedTotalUnits;
  const activatedUnits = analytics?.activatedUnits ?? derivedActivatedUnits;
  const activationRatePct =
    analytics?.activationRatePct ??
    (totalUnits > 0 ? Math.round((activatedUnits / totalUnits) * 100) : 0);
  const suspiciousScanAlerts = analytics?.suspiciousScanAlerts ?? derivedSuspiciousAlerts;
  const activeRecalls = analytics?.activeRecalls ?? derivedActiveRecalls;
  const regionHeatmap = analytics?.regionHeatmap ?? [];

  return (
    <section
      aria-label="Brand Analytics Dashboard"
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Brand Analytics &amp; Counterfeit Telemetry
          </h2>
          <p className="text-xs text-slate-500">
            Activation funnel across committed batches and regional scan anomaly monitoring.
          </p>
        </div>
        {analyticsUnavailable && (
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
            Telemetry fallback (batch-derived)
          </span>
        )}
      </div>

      {/* KPI Summary Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="text-xs font-medium text-slate-500">Total Committed Units</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {totalUnits.toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="text-xs font-medium text-slate-500">Activation Rate %</div>
          <div className="mt-1 text-2xl font-bold text-emerald-700">{activationRatePct}%</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="text-xs font-medium text-slate-500">Suspicious Scan Alerts</div>
          <div
            className={`mt-1 text-2xl font-bold ${
              suspiciousScanAlerts > 0 ? "text-amber-700" : "text-slate-900"
            }`}
          >
            {suspiciousScanAlerts.toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="text-xs font-medium text-slate-500">Active Recalls</div>
          <div
            className={`mt-1 text-2xl font-bold ${
              activeRecalls > 0 ? "text-red-700" : "text-slate-900"
            }`}
          >
            {activeRecalls.toLocaleString()}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Per-Batch Activation Progress Chart */}
        <div className="rounded-xl border border-slate-200 p-4 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Per-Batch Activation Progress
          </h3>
          {batches.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No production batches committed yet.
            </p>
          ) : (
            <div className="space-y-3">
              {batches.map((b) => {
                const pct =
                  b.unitCount > 0
                    ? Math.min(100, Math.round((b.activatedCount / b.unitCount) * 100))
                    : 0;
                return (
                  <div key={b.batchId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">{b.batchCode}</span>
                      <span className="font-mono text-slate-600">
                        {b.activatedCount.toLocaleString()} / {b.unitCount.toLocaleString()} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        role="progressbar"
                        aria-label={`${b.batchCode} activation`}
                        aria-valuenow={pct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className={`h-full rounded-full transition-all ${
                          b.recalled ? "bg-red-500" : "bg-emerald-600"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Scan-Anomaly / Region Heatmap */}
        <div className="rounded-xl border border-slate-200 p-4 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Scan Anomaly &amp; Region Heatmap
          </h3>
          {regionHeatmap.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No regional scan anomaly data recorded yet.
            </p>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {regionHeatmap.map((cell) => (
                <div
                  key={cell.region}
                  className={`rounded-xl border p-3 text-xs ${getHeatmapCellStyle(cell.riskLevel)}`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span>{cell.region}</span>
                    <span className="uppercase">{cell.riskLevel}</span>
                  </div>
                  <div className="mt-1 flex justify-between text-[11px] opacity-90">
                    <span>Scans: {cell.scanCount.toLocaleString()}</span>
                    <span>Alerts: {cell.suspiciousCount.toLocaleString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
