"use client";
import { useState } from "react";
import { RotateCw, Download, RefreshCw, RotateCcw, Check } from "lucide-react";
import { PDFDocument, degrees } from "pdf-lib";
import ToolLayout from "@/components/ToolLayout";
import FileDropzone from "@/components/FileDropzone";
import { fileToArrayBuffer, downloadBlob, uint8ArrayToBlob } from "@/lib/utils";

type RotateAmount = 90 | 180 | 270;

interface PageState {
  index: number;
  rotation: number; // cumulative degrees added
}

export default function RotatePage() {
  const [files, setFiles] = useState<File[]>([]);
  const [pageCount, setPageCount] = useState<number>(0);
  const [pageStates, setPageStates] = useState<PageState[]>([]);
  const [selectedAll, setSelectedAll] = useState(false);
  const [selectedPages, setSelectedPages] = useState<Set<number>>(new Set());
  const [processing, setProcessing] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const file = files[0] || null;

  const handleFileChange = async (newFiles: File[]) => {
    setFiles(newFiles);
    setDone(false);
    setError("");
    setSelectedPages(new Set());
    setSelectedAll(false);

    if (newFiles[0]) {
      try {
        const buf = await fileToArrayBuffer(newFiles[0]);
        const pdf = await PDFDocument.load(buf);
        const count = pdf.getPageCount();
        setPageCount(count);
        setPageStates(
          Array.from({ length: count }, (_, i) => ({ index: i, rotation: 0 }))
        );
      } catch {
        setError("Could not read the PDF.");
      }
    }
  };

  const togglePage = (i: number) => {
    const next = new Set(selectedPages);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    setSelectedPages(next);
  };

  const toggleAll = () => {
    if (selectedAll) {
      setSelectedPages(new Set());
      setSelectedAll(false);
    } else {
      setSelectedPages(new Set(Array.from({ length: pageCount }, (_, i) => i)));
      setSelectedAll(true);
    }
  };

  const rotateSelected = (amount: RotateAmount) => {
    const targets = selectedPages.size > 0 ? selectedPages : new Set(Array.from({ length: pageCount }, (_, i) => i));
    setPageStates((prev) =>
      prev.map((ps) =>
        targets.has(ps.index)
          ? { ...ps, rotation: (ps.rotation + amount) % 360 }
          : ps
      )
    );
  };

  const applyRotations = async () => {
    if (!file) return;
    const hasRotations = pageStates.some((ps) => ps.rotation !== 0);
    if (!hasRotations) {
      setError("No rotations applied. Please rotate at least one page.");
      return;
    }
    setProcessing(true);
    setError("");
    setDone(false);

    try {
      const buf = await fileToArrayBuffer(file);
      const pdf = await PDFDocument.load(buf);

      pdf.getPages().forEach((page, i) => {
        const extra = pageStates[i]?.rotation || 0;
        if (extra !== 0) {
          const current = page.getRotation().angle;
          page.setRotation(degrees((current + extra) % 360));
        }
      });

      const bytes = await pdf.save();
      const blob = uint8ArrayToBlob(bytes);
      const baseName = file.name.replace(/\.pdf$/i, "");
      downloadBlob(blob, `${baseName}_rotated.pdf`);
      setDone(true);
    } catch (e) {
      setError("Failed to rotate PDF.");
      console.error(e);
    } finally {
      setProcessing(false);
    }
  };

  const rotationLabel = (deg: number) => {
    if (deg === 0) return "";
    return `${deg}°`;
  };

  return (
    <ToolLayout
      title="Rotate PDF Pages"
      description="Rotate individual pages or all pages in a PDF by 90°, 180°, or 270°."
      icon={<RotateCw size={22} color="var(--primary)" />}
    >
      <FileDropzone files={files} onFilesChange={handleFileChange} />

      {file && pageCount > 0 && (
        <>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.75rem",
              marginTop: "1.5rem",
              flexWrap: "wrap",
            }}
          >
            <button
              onClick={toggleAll}
              style={{
                padding: "0.5rem 1rem",
                borderRadius: "0.375rem",
                border: "1px solid var(--border)",
                background: selectedAll ? "var(--primary)" : "var(--muted)",
                color: selectedAll ? "white" : "var(--foreground)",
                fontSize: "0.875rem",
                fontWeight: 500,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "0.375rem",
              }}
            >
              {selectedAll ? <Check size={14} /> : null}
              {selectedAll ? "All Selected" : "Select All"}
            </button>

            <span style={{ color: "var(--muted-foreground)", fontSize: "0.875rem" }}>
              {selectedPages.size > 0
                ? `${selectedPages.size} page${selectedPages.size !== 1 ? "s" : ""} selected`
                : "Click pages below or select all"}
            </span>

            <div style={{ marginLeft: "auto", display: "flex", gap: "0.5rem" }}>
              {([90, 180, 270] as RotateAmount[]).map((deg) => (
                <button
                  key={deg}
                  onClick={() => rotateSelected(deg)}
                  style={{
                    padding: "0.5rem 0.875rem",
                    border: "1px solid var(--border)",
                    borderRadius: "0.375rem",
                    background: "var(--muted)",
                    fontSize: "0.8rem",
                    fontWeight: 600,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.375rem",
                  }}
                >
                  {deg === 270 ? <RotateCcw size={14} /> : <RotateCw size={14} />}
                  {deg}°
                </button>
              ))}
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(90px, 1fr))",
              gap: "0.75rem",
              marginTop: "1rem",
            }}
          >
            {pageStates.map((ps) => {
              const isSelected = selectedPages.has(ps.index);
              return (
                <div
                  key={ps.index}
                  onClick={() => togglePage(ps.index)}
                  style={{
                    cursor: "pointer",
                    borderRadius: "0.5rem",
                    border: `2px solid ${isSelected ? "var(--primary)" : "var(--border)"}`,
                    background: isSelected ? "#fff5f5" : "var(--muted)",
                    padding: "0.625rem",
                    textAlign: "center",
                    transition: "all 0.15s",
                    position: "relative",
                    boxShadow: isSelected ? "0 0 0 3px rgba(229,62,62,0.15)" : "none",
                  }}
                >
                  <div
                    style={{
                      width: "100%",
                      aspectRatio: "0.707",
                      background: "white",
                      borderRadius: "3px",
                      border: "1px solid var(--border)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      transform: `rotate(${ps.rotation}deg)`,
                      transition: "transform 0.3s ease",
                    }}
                  >
                    <span style={{ fontSize: "0.6rem", color: "var(--muted-foreground)" }}>PDF</span>
                  </div>
                  <p style={{ fontSize: "0.7rem", marginTop: "0.375rem", color: "var(--muted-foreground)" }}>
                    p.{ps.index + 1}
                  </p>
                  {ps.rotation !== 0 && (
                    <span
                      style={{
                        position: "absolute",
                        top: "3px",
                        right: "4px",
                        fontSize: "0.6rem",
                        fontWeight: 700,
                        color: "var(--primary)",
                      }}
                    >
                      {rotationLabel(ps.rotation)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {error && (
        <div style={{ marginTop: "1rem", padding: "0.75rem 1rem", background: "#fff5f5", border: "1px solid #fed7d7", borderRadius: "0.5rem", color: "#c53030", fontSize: "0.875rem" }}>
          {error}
        </div>
      )}

      {done && (
        <div style={{ marginTop: "1rem", padding: "0.75rem 1rem", background: "#f0fff4", border: "1px solid #9ae6b4", borderRadius: "0.5rem", color: "#276749", fontSize: "0.875rem", fontWeight: 500 }}>
          Rotated PDF downloaded successfully!
        </div>
      )}

      <div style={{ display: "flex", gap: "0.75rem", marginTop: "1.5rem" }}>
        <button className="btn-primary" onClick={applyRotations} disabled={processing || !file}>
          {processing ? <><span className="spinner" />Saving...</> : <><Download size={16} />Apply & Download</>}
        </button>
        {file && (
          <button className="btn-secondary" onClick={() => { setFiles([]); setDone(false); setError(""); setPageCount(0); setPageStates([]); setSelectedPages(new Set()); }}>
            <RefreshCw size={16} />Reset
          </button>
        )}
      </div>
    </ToolLayout>
  );
}
