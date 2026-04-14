"use client";
import { useState } from "react";
import { Scissors, Download, RefreshCw } from "lucide-react";
import { PDFDocument } from "pdf-lib";
import ToolLayout from "@/components/ToolLayout";
import FileDropzone from "@/components/FileDropzone";
import { fileToArrayBuffer, downloadBlob, uint8ArrayToBlob } from "@/lib/utils";

type SplitMode = "range" | "every" | "extract";

function parsePageRanges(input: string, totalPages: number): number[][] {
  const parts = input.split(",").map((s) => s.trim()).filter(Boolean);
  const ranges: number[][] = [];

  for (const part of parts) {
    if (part.includes("-")) {
      const [startStr, endStr] = part.split("-").map((s) => s.trim());
      const start = parseInt(startStr) - 1;
      const end = parseInt(endStr) - 1;
      if (isNaN(start) || isNaN(end) || start < 0 || end >= totalPages || start > end) {
        throw new Error(`Invalid range: ${part}`);
      }
      ranges.push(Array.from({ length: end - start + 1 }, (_, i) => start + i));
    } else {
      const page = parseInt(part) - 1;
      if (isNaN(page) || page < 0 || page >= totalPages) {
        throw new Error(`Invalid page number: ${part}`);
      }
      ranges.push([page]);
    }
  }
  return ranges;
}

export default function SplitPage() {
  const [files, setFiles] = useState<File[]>([]);
  const [mode, setMode] = useState<SplitMode>("range");
  const [rangeInput, setRangeInput] = useState("1-3, 4-6");
  const [everyN, setEveryN] = useState(1);
  const [extractInput, setExtractInput] = useState("1, 3, 5");
  const [processing, setProcessing] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [pageCount, setPageCount] = useState<number | null>(null);

  const file = files[0] || null;

  const handleFileChange = async (newFiles: File[]) => {
    setFiles(newFiles);
    setDone(false);
    setError("");
    setPageCount(null);
    if (newFiles[0]) {
      try {
        const buf = await fileToArrayBuffer(newFiles[0]);
        const pdf = await PDFDocument.load(buf);
        setPageCount(pdf.getPageCount());
      } catch {
        setError("Could not read the PDF. Please try a different file.");
      }
    }
  };

  const splitPDF = async () => {
    if (!file) return;
    setProcessing(true);
    setError("");
    setDone(false);

    try {
      const buf = await fileToArrayBuffer(file);
      const srcPdf = await PDFDocument.load(buf);
      const total = srcPdf.getPageCount();

      let chunks: number[][];

      if (mode === "range") {
        chunks = parsePageRanges(rangeInput, total);
      } else if (mode === "every") {
        chunks = [];
        for (let i = 0; i < total; i += everyN) {
          chunks.push(Array.from({ length: Math.min(everyN, total - i) }, (_, j) => i + j));
        }
      } else {
        const pages = parsePageRanges(extractInput, total);
        chunks = pages;
      }

      if (chunks.length === 0) throw new Error("No valid pages to extract.");

      for (let i = 0; i < chunks.length; i++) {
        const newPdf = await PDFDocument.create();
        const copied = await newPdf.copyPages(srcPdf, chunks[i]);
        copied.forEach((p) => newPdf.addPage(p));
        const bytes = await newPdf.save();
        const blob = uint8ArrayToBlob(bytes);
        const baseName = file.name.replace(/\.pdf$/i, "");
        downloadBlob(blob, `${baseName}_part${i + 1}.pdf`);
        await new Promise((r) => setTimeout(r, 200));
      }

      setDone(true);
    } catch (e: unknown) {
      setError((e as Error).message || "Failed to split PDF.");
      console.error(e);
    } finally {
      setProcessing(false);
    }
  };

  const tabStyle = (active: boolean) => ({
    padding: "0.5rem 1rem",
    borderRadius: "0.375rem",
    border: "none",
    cursor: "pointer",
    fontWeight: active ? 600 : 400,
    fontSize: "0.875rem",
    background: active ? "var(--primary)" : "var(--muted)",
    color: active ? "white" : "var(--muted-foreground)",
    transition: "all 0.15s",
  });

  return (
    <ToolLayout
      title="Split PDF"
      description="Split a PDF into multiple documents by page ranges, every N pages, or extract specific pages."
      icon={<Scissors size={22} color="var(--primary)" />}
    >
      <FileDropzone
        files={files}
        onFilesChange={handleFileChange}
        label="Drop your PDF here"
      />

      {file && pageCount !== null && (
        <p style={{ marginTop: "0.75rem", color: "var(--muted-foreground)", fontSize: "0.875rem" }}>
          This PDF has <strong>{pageCount} page{pageCount !== 1 ? "s" : ""}</strong>.
        </p>
      )}

      {file && (
        <div style={{ marginTop: "1.5rem" }}>
          <p style={{ fontWeight: 600, fontSize: "0.875rem", marginBottom: "0.75rem", color: "var(--muted-foreground)" }}>
            SPLIT MODE
          </p>
          <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1.25rem" }}>
            {(["range", "every", "extract"] as SplitMode[]).map((m) => (
              <button key={m} style={tabStyle(mode === m)} onClick={() => setMode(m)}>
                {m === "range" ? "By Range" : m === "every" ? "Every N Pages" : "Extract Pages"}
              </button>
            ))}
          </div>

          {mode === "range" && (
            <div>
              <label style={{ fontSize: "0.875rem", fontWeight: 500, display: "block", marginBottom: "0.5rem" }}>
                Page ranges (comma-separated, e.g. <code>1-3, 4-6, 7</code>)
              </label>
              <input
                type="text"
                value={rangeInput}
                onChange={(e) => setRangeInput(e.target.value)}
                placeholder="e.g. 1-3, 4-6, 7"
                style={{
                  width: "100%",
                  padding: "0.625rem 0.875rem",
                  border: "1px solid var(--border)",
                  borderRadius: "0.5rem",
                  fontSize: "0.875rem",
                  outline: "none",
                }}
              />
              <p style={{ fontSize: "0.75rem", color: "var(--muted-foreground)", marginTop: "0.375rem" }}>
                Each range becomes a separate PDF file.
              </p>
            </div>
          )}

          {mode === "every" && (
            <div>
              <label style={{ fontSize: "0.875rem", fontWeight: 500, display: "block", marginBottom: "0.5rem" }}>
                Split every N pages
              </label>
              <input
                type="number"
                value={everyN}
                min={1}
                max={pageCount || 999}
                onChange={(e) => setEveryN(Math.max(1, parseInt(e.target.value) || 1))}
                style={{
                  width: "120px",
                  padding: "0.625rem 0.875rem",
                  border: "1px solid var(--border)",
                  borderRadius: "0.5rem",
                  fontSize: "0.875rem",
                  outline: "none",
                }}
              />
              <p style={{ fontSize: "0.75rem", color: "var(--muted-foreground)", marginTop: "0.375rem" }}>
                {pageCount
                  ? `Creates ${Math.ceil(pageCount / everyN)} file${Math.ceil(pageCount / everyN) !== 1 ? "s" : ""}.`
                  : "Splits the PDF into equal chunks."}
              </p>
            </div>
          )}

          {mode === "extract" && (
            <div>
              <label style={{ fontSize: "0.875rem", fontWeight: 500, display: "block", marginBottom: "0.5rem" }}>
                Pages to extract (e.g. <code>1, 3, 5-8</code>)
              </label>
              <input
                type="text"
                value={extractInput}
                onChange={(e) => setExtractInput(e.target.value)}
                placeholder="e.g. 1, 3, 5-8"
                style={{
                  width: "100%",
                  padding: "0.625rem 0.875rem",
                  border: "1px solid var(--border)",
                  borderRadius: "0.5rem",
                  fontSize: "0.875rem",
                  outline: "none",
                }}
              />
              <p style={{ fontSize: "0.75rem", color: "var(--muted-foreground)", marginTop: "0.375rem" }}>
                Each entry or range becomes a separate PDF file.
              </p>
            </div>
          )}
        </div>
      )}

      {error && (
        <div style={{ marginTop: "1rem", padding: "0.75rem 1rem", background: "#fff5f5", border: "1px solid #fed7d7", borderRadius: "0.5rem", color: "#c53030", fontSize: "0.875rem" }}>
          {error}
        </div>
      )}

      {done && (
        <div style={{ marginTop: "1rem", padding: "0.75rem 1rem", background: "#f0fff4", border: "1px solid #9ae6b4", borderRadius: "0.5rem", color: "#276749", fontSize: "0.875rem", fontWeight: 500 }}>
          Split files downloaded successfully!
        </div>
      )}

      <div style={{ display: "flex", gap: "0.75rem", marginTop: "1.5rem" }}>
        <button className="btn-primary" onClick={splitPDF} disabled={processing || !file}>
          {processing ? <><span className="spinner" />Splitting...</> : <><Download size={16} />Split & Download</>}
        </button>
        {file && (
          <button className="btn-secondary" onClick={() => { setFiles([]); setDone(false); setError(""); setPageCount(null); }}>
            <RefreshCw size={16} />
            Reset
          </button>
        )}
      </div>
    </ToolLayout>
  );
}
