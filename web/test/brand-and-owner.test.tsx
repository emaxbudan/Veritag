// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BrandAnalyticsPanel } from "../components/BrandAnalyticsPanel";
import { BrandRecallModal } from "../components/BrandRecallModal";
import {
  buildLabelsCsv,
  chunkItemsForPrint,
  QrPrintPreviewModal,
  SHEET_PRESETS,
  type PrintableTagRow,
} from "../components/QrPrintPreviewModal";
import {
  MAX_EVIDENCE_FILE_SIZE_BYTES,
  validateEvidenceFile,
  WarrantyClaimForm,
} from "../components/WarrantyClaimForm";

vi.mock("../lib/wallet-context", () => ({
  useWallet: () => ({
    session: null,
    signContractAction: vi.fn().mockResolvedValue(null),
  }),
}));

vi.mock("../lib/i18n", () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}));

describe("BrandRecallModal (#299)", () => {
  afterEach(() => {
    cleanup();
  });

  it("requires reason code, severity, official notice, and exact batchCode confirmation before submitting", async () => {
    const onSubmit = vi.fn();
    const onClose = vi.fn();

    render(
      <BrandRecallModal
        isOpen
        initialMode="batch"
        batchId={"a".repeat(64)}
        batchCode="CH-2026-LOT1"
        onClose={onClose}
        onSubmit={onSubmit}
      />,
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog.getAttribute("aria-modal")).toBe("true");

    const submitBtn = screen.getByRole("button", { name: /Broadcast Batch Recall/i }) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText(/Reason Code/i), {
      target: { value: "QUALITY_DEFECT" },
    });
    fireEvent.change(screen.getByLabelText(/Severity/i), {
      target: { value: "Class II" },
    });
    fireEvent.change(screen.getByLabelText(/Official Recall Notice Text/i), {
      target: { value: "Crown gasket replacement required for lot 1." },
    });

    // Wrong confirmation text keeps submit disabled
    fireEvent.change(screen.getByLabelText(/Type .* to confirm/i), {
      target: { value: "WRONG-CODE" },
    });
    expect(submitBtn.disabled).toBe(true);

    // Exact batchCode enables submit
    fireEvent.change(screen.getByLabelText(/Type .* to confirm/i), {
      target: { value: "CH-2026-LOT1" },
    });
    expect(submitBtn.disabled).toBe(false);

    fireEvent.click(submitBtn);
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        mode: "batch",
        batchId: "a".repeat(64),
        batchCode: "CH-2026-LOT1",
        reasonCode: "QUALITY_DEFECT",
        severity: "Class II",
        officialNotice: "Crown gasket replacement required for lot 1.",
      });
    });
  });

  it("supports flagging an individual unit for theft, diversion, or counterfeit and surfaces errors", async () => {
    const onSubmit = vi.fn();

    render(
      <BrandRecallModal
        isOpen
        initialMode="unit"
        error="UnitNotFound"
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByRole("alert").textContent).toContain("UnitNotFound");

    fireEvent.change(screen.getByLabelText(/Unit ID or Serial Number/i), {
      target: { value: "CH-2026-STOLEN-99" },
    });
    fireEvent.change(screen.getByLabelText(/Flag Reason/i), {
      target: { value: "diversion" },
    });
    fireEvent.change(screen.getByLabelText(/Incident Notes/i), {
      target: { value: "Grey market listing detected" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Flag Unit On-Chain/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        mode: "unit",
        unitIdOrSerial: "CH-2026-STOLEN-99",
        flagReason: "diversion",
        notes: "Grey market listing detected",
      });
    });
  });
});

describe("Bulk CSV & QrPrintPreviewModal pagination (#301)", () => {
  afterEach(() => {
    cleanup();
  });

  const makeItems = (count: number): PrintableTagRow[] =>
    Array.from({ length: count }, (_, idx) => ({
      unitId: `unit-${idx + 1}`,
      serial: `CH-2026-${String(idx + 1).padStart(4, "0")}`,
      scratchSecret: `SEC-${idx + 1}`,
      qrUrl: `https://veritag.example/verify?s=${idx + 1}`,
    }));

  it("serializes all exported labels to CSV without 12-item truncation", () => {
    const items = makeItems(30);
    const csv = buildLabelsCsv(items);
    const lines = csv.split("\n");
    expect(lines.length).toBe(31);
    expect(lines[0]).toBe("unitId,serial,scratchSecret,qrUrl");
    expect(lines[30]).toContain("CH-2026-0030");
  });

  it("chunks items by preset.totalRows * preset.cols and renders print-sheet-break classes", () => {
    const items = makeItems(25);
    const preset3x8 = SHEET_PRESETS.find((p) => p.id === "3x8")!;
    const presetRoll = SHEET_PRESETS.find((p) => p.id === "roll")!;

    const chunks = chunkItemsForPrint(items, preset3x8);
    expect(chunks.length).toBe(2);
    expect(chunks[0]!.length).toBe(24);
    expect(chunks[1]!.length).toBe(1);

    const rollChunks = chunkItemsForPrint(items, presetRoll);
    expect(rollChunks.length).toBe(1);
    expect(rollChunks[0]!.length).toBe(25);

    render(<QrPrintPreviewModal items={items} onClose={vi.fn()} />);
    const sheets = screen.getAllByTestId("print-sheet");
    expect(sheets.length).toBe(2);
    expect(sheets[0]!.className).toContain("print-sheet-break");
    expect(sheets[1]!.className).not.toContain("print-sheet-break");
  });
});

describe("BrandAnalyticsPanel (#300)", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders populated KPI cards, per-batch activation bars, and region heatmap", () => {
    render(
      <BrandAnalyticsPanel
        batches={[
          {
            batchId: "b1",
            batchCode: "CH-2026-LOT1",
            unitCount: 100,
            activatedCount: 65,
            scanCount: 120,
            recalled: false,
          },
          {
            batchId: "b2",
            batchCode: "CH-2026-LOT2",
            unitCount: 50,
            activatedCount: 10,
            scanCount: 20,
            recalled: true,
          },
        ]}
        initialAnalytics={{
          totalCommittedUnits: 150,
          activatedUnits: 75,
          activationRatePct: 50,
          suspiciousScanAlerts: 4,
          activeRecalls: 1,
          regionHeatmap: [
            { region: "EU-West", scanCount: 90, suspiciousCount: 1, riskLevel: "low" },
            { region: "APAC-East", scanCount: 50, suspiciousCount: 3, riskLevel: "high" },
          ],
        }}
      />,
    );

    expect(screen.getByText("150")).toBeTruthy();
    expect(screen.getByText("50%")).toBeTruthy();
    expect(screen.getByText("4")).toBeTruthy();
    expect(screen.getByText("1")).toBeTruthy();
    expect(screen.getByText("CH-2026-LOT1")).toBeTruthy();
    expect(screen.getByText("EU-West")).toBeTruthy();
    expect(screen.getByText("APAC-East")).toBeTruthy();
  });

  it("renders empty state cleanly and falls back gracefully when analytics endpoint fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 404 }),
    );

    render(<BrandAnalyticsPanel batches={[]} token="test-token" />);

    expect(screen.getByText("0%")).toBeTruthy();
    expect(screen.getByText(/No production batches committed yet/i)).toBeTruthy();
    expect(screen.getByText(/No regional scan anomaly data recorded yet/i)).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText(/Telemetry fallback/i)).toBeTruthy();
    });
  });
});

describe("WarrantyClaimForm file validation & previews (#303)", () => {
  beforeEach(() => {
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: vi.fn((file: File) => `blob:mock-${file.name}`),
      revokeObjectURL: vi.fn(),
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("validates allowed MIME types/extensions and 10 MB max file size", () => {
    const validPng = new File(["png"], "defect.png", { type: "image/png" });
    const validPdf = new File(["pdf"], "receipt.pdf", { type: "application/pdf" });
    const badExe = new File(["mz"], "malware.exe", { type: "application/x-msdownload" });
    const tooBig = new File(["x"], "huge.jpg", { type: "image/jpeg" });
    Object.defineProperty(tooBig, "size", { value: MAX_EVIDENCE_FILE_SIZE_BYTES + 1 });

    expect(validateEvidenceFile(validPng)).toBeNull();
    expect(validateEvidenceFile(validPdf)).toBeNull();
    expect(validateEvidenceFile(badExe)).toContain("not a supported file type");
    expect(validateEvidenceFile(tooBig)).toContain("exceeds the 10 MB maximum");
  });

  it("renders image thumbnail previews and revokes object URLs on remove/unmount", () => {
    const { container, unmount } = render(
      <WarrantyClaimForm
        units={[{ unitId: "u1", model: "Chronos Diver", serial: "CH-001" }]}
      />,
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const photo = new File(["img"], "scratch.jpg", { type: "image/jpeg" });
    const pdf = new File(["pdf"], "invoice.pdf", { type: "application/pdf" });

    fireEvent.change(fileInput, { target: { files: [photo, pdf] } });

    const img = screen.getByAltText("scratch.jpg") as HTMLImageElement;
    expect(img.src).toBe("blob:mock-scratch.jpg");
    expect(screen.getByText("PDF")).toBeTruthy();

    // Remove first file and verify cleanup
    const removeButtons = screen.getAllByRole("button", { name: /Remove/i });
    fireEvent.click(removeButtons[0]!);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:mock-scratch.jpg");

    unmount();
  });
});
