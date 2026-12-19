"use client";

import { useRef, useState, type FormEvent } from "react";
import { useFocusTrap } from "@/lib/use-focus-trap";

export type RecallSeverity = "Class I" | "Class II" | "Class III";

export const RECALL_REASON_CODES = [
  { value: "SAFETY_HAZARD", label: "Safety Hazard" },
  { value: "QUALITY_DEFECT", label: "Manufacturing / Quality Defect" },
  { value: "REGULATORY_ORDER", label: "Regulatory / Compliance Order" },
  { value: "COUNTERFEIT_COMPROMISE", label: "Supply Chain / Counterfeit Compromise" },
  { value: "OTHER", label: "Other Recall Reason" },
] as const;

export const RECALL_SEVERITIES: Array<{ value: RecallSeverity; label: string; description: string }> = [
  {
    value: "Class I",
    label: "Class I — Critical",
    description: "Immediate safety hazard or severe risk",
  },
  {
    value: "Class II",
    label: "Class II — Moderate",
    description: "Potential defect with moderate impact",
  },
  {
    value: "Class III",
    label: "Class III — Minor",
    description: "Labeling, cosmetic, or non-hazardous issue",
  },
];

export const UNIT_FLAG_REASONS = [
  { value: "theft", label: "Theft (Stolen in transit or retail)" },
  { value: "diversion", label: "Diversion (Unauthorized grey-market channel)" },
  { value: "counterfeit", label: "Counterfeit (Cloned or tampered serial)" },
] as const;

export type UnitFlagReason = (typeof UNIT_FLAG_REASONS)[number]["value"];

export type RecallModalSubmitPayload =
  | {
      mode: "batch";
      batchId: string;
      batchCode: string;
      reasonCode: string;
      severity: RecallSeverity;
      officialNotice: string;
    }
  | {
      mode: "unit";
      unitIdOrSerial: string;
      flagReason: UnitFlagReason;
      notes: string;
    };

interface BrandRecallModalProps {
  isOpen: boolean;
  initialMode: "batch" | "unit";
  batchId?: string;
  batchCode?: string;
  isSubmitting?: boolean;
  error?: string | null;
  onClose: () => void;
  onSubmit: (payload: RecallModalSubmitPayload) => Promise<void> | void;
}

export function BrandRecallModal({
  isOpen,
  initialMode,
  batchId = "",
  batchCode = "",
  isSubmitting = false,
  error = null,
  onClose,
  onSubmit,
}: BrandRecallModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"batch" | "unit">(initialMode);

  // Batch recall fields
  const [reasonCode, setReasonCode] = useState<string>(RECALL_REASON_CODES[0].value);
  const [severity, setSeverity] = useState<RecallSeverity>("Class I");
  const [officialNotice, setOfficialNotice] = useState("");
  const [confirmBatchCode, setConfirmBatchCode] = useState("");

  // Individual unit flag fields
  const [unitIdOrSerial, setUnitIdOrSerial] = useState("");
  const [flagReason, setFlagReason] = useState<UnitFlagReason>("theft");
  const [unitNotes, setUnitNotes] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  useFocusTrap(isOpen, modalRef, onClose);

  if (!isOpen) return null;

  const isBatchConfirmMatch =
    batchCode.trim().length > 0 && confirmBatchCode.trim() === batchCode.trim();
  const canSubmitBatch =
    reasonCode.trim().length > 0 &&
    officialNotice.trim().length >= 3 &&
    isBatchConfirmMatch &&
    !isSubmitting;
  const canSubmitUnit = unitIdOrSerial.trim().length >= 3 && !isSubmitting;

  async function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);

    if (mode === "batch") {
      if (!isBatchConfirmMatch) {
        setLocalError(`Type "${batchCode}" exactly to confirm this irreversible batch recall.`);
        return;
      }
      if (officialNotice.trim().length < 3) {
        setLocalError("Official recall notice text must be at least 3 characters.");
        return;
      }
      await onSubmit({
        mode: "batch",
        batchId,
        batchCode,
        reasonCode,
        severity,
        officialNotice: officialNotice.trim(),
      });
      return;
    }

    if (unitIdOrSerial.trim().length < 3) {
      setLocalError("Enter a valid Unit ID (64-char hex) or Serial number.");
      return;
    }
    await onSubmit({
      mode: "unit",
      unitIdOrSerial: unitIdOrSerial.trim(),
      flagReason,
      notes: unitNotes.trim(),
    });
  }

  const displayError = error ?? localError;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="brand-recall-modal-title"
        tabIndex={-1}
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="brand-recall-modal-title" className="text-lg font-bold text-slate-900">
              {mode === "batch" ? "Confirm Emergency Batch Recall" : "Flag Individual Unit"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {mode === "batch"
                ? "This action broadcasts an irreversible on-chain recall notice to all public QR scans."
                : "Flag a stolen, diverted, or counterfeit unit on-chain."}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close recall modal"
            disabled={isSubmitting}
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        {/* Mode switcher */}
        <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode("batch");
              setLocalError(null);
            }}
            className={`flex-1 rounded-lg px-3 py-1.5 transition ${
              mode === "batch"
                ? "bg-white text-red-700 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Batch Recall
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("unit");
              setLocalError(null);
            }}
            className={`flex-1 rounded-lg px-3 py-1.5 transition ${
              mode === "unit"
                ? "bg-white text-amber-700 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Flag Individual Unit
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-4">
          {mode === "batch" ? (
            <>
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900">
                Target Batch: <span className="font-mono font-bold">{batchCode}</span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="recall-reason-code"
                    className="block text-xs font-semibold uppercase text-slate-600"
                  >
                    Reason Code
                  </label>
                  <select
                    id="recall-reason-code"
                    value={reasonCode}
                    onChange={(e) => setReasonCode(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    {RECALL_REASON_CODES.map((rc) => (
                      <option key={rc.value} value={rc.value}>
                        {rc.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="recall-severity"
                    className="block text-xs font-semibold uppercase text-slate-600"
                  >
                    Severity
                  </label>
                  <select
                    id="recall-severity"
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as RecallSeverity)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    {RECALL_SEVERITIES.map((sev) => (
                      <option key={sev.value} value={sev.value}>
                        {sev.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="recall-official-notice"
                  className="block text-xs font-semibold uppercase text-slate-600"
                >
                  Official Recall Notice Text
                </label>
                <textarea
                  id="recall-official-notice"
                  rows={3}
                  required
                  placeholder="Describe the defect, affected lots, and consumer return instructions..."
                  value={officialNotice}
                  onChange={(e) => setOfficialNotice(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="recall-confirm-batch"
                  className="block text-xs font-semibold uppercase text-slate-600"
                >
                  Type <span className="font-mono text-red-700">{batchCode}</span> to confirm
                </label>
                <input
                  id="recall-confirm-batch"
                  type="text"
                  required
                  placeholder={batchCode}
                  value={confirmBatchCode}
                  onChange={(e) => setConfirmBatchCode(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <label
                  htmlFor="flag-unit-id"
                  className="block text-xs font-semibold uppercase text-slate-600"
                >
                  Unit ID or Serial Number
                </label>
                <input
                  id="flag-unit-id"
                  type="text"
                  required
                  placeholder="64-char Unit ID or Serial (e.g. CH-2026-000101)"
                  value={unitIdOrSerial}
                  onChange={(e) => setUnitIdOrSerial(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="flag-unit-reason"
                  className="block text-xs font-semibold uppercase text-slate-600"
                >
                  Flag Reason
                </label>
                <select
                  id="flag-unit-reason"
                  value={flagReason}
                  onChange={(e) => setFlagReason(e.target.value as UnitFlagReason)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  {UNIT_FLAG_REASONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="flag-unit-notes"
                  className="block text-xs font-semibold uppercase text-slate-600"
                >
                  Incident Notes (Optional)
                </label>
                <textarea
                  id="flag-unit-notes"
                  rows={2}
                  placeholder="Case reference, distributor report, or incident details..."
                  value={unitNotes}
                  onChange={(e) => setUnitNotes(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
                />
              </div>
            </>
          )}

          {displayError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-800"
            >
              {displayError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mode === "batch" ? !canSubmitBatch : !canSubmitUnit}
              className={`rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
                mode === "batch"
                  ? "bg-red-600 hover:bg-red-700"
                  : "bg-amber-600 hover:bg-amber-700"
              }`}
            >
              {isSubmitting
                ? "Broadcasting..."
                : mode === "batch"
                  ? "Broadcast Batch Recall"
                  : "Flag Unit On-Chain"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
