"use client";
import { useState } from "react";
import { Layers, ArrowUp, ArrowDown, Download, Plus } from "lucide-react";
import { PDFDocument } from "pdf-lib";
import ToolLayout from "@/components/ToolLayout";
import FileDropzone from "@/components/FileDropzone";
import { fileToArrayBuffer, downloadBlob, formatBytes, uint8ArrayToBlob } from "@/lib/utils";

export default function MergePage() {
  const [files, setFiles] = useState<File[]>([]);
  const [processing, setProcessing] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const moveFile = (i: number, dir: "up" | "down") => {
    const updated = [...files];
    const target = dir === "up" ? i - 1 : i + 1;
    if (target < 0 || target >= updated.length) return;
    [updated[i], updated[target]] = [updated[target], updated[i]];
    setFiles(updated);
  };

  const mergePDFs = async () => {
    if (files.length < 2) {
      setError("Please add at least 2 PDF files to merge.");
      return;
    }
    setProcessing(true);
    setError("");
    setDone(false);

    try {
      const merged = await PDFDocument.create();

      for (const file of files) {
        const buf = await fileToArrayBuffer(file);
        const pdf = await PDFDocument.load(buf);
        const pages = await merged.copyPages(pdf, pdf.getPageIndices());
        pages.forEach((p) => merged.addPage(p));
      }

      const bytes = await merged.save();
      const blob = uint8ArrayToBlob(bytes);
      downloadBlob(blob, "merged.pdf");
      setDone(true);
    } catch (e) {
      setError("Failed to merge PDFs. Please ensure all files are valid.");
      console.error(e);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <ToolLayout
      title="Merge PDFs"
      description="Combine multiple PDF files into one document in the order you choose."
      icon={<Layers size={22} color="var(--primary)" />}
    >
      <FileDropzone
        multiple
        files={files}
        onFilesChange={setFiles}
        label="Drop PDF files here"
        sublabel="or click to browse — add as many as you need"
      />

      {files.length > 1 && (
        <div style={{ marginTop: "1.5rem" }}>
          <p style={{ fontWeight: 600, fontSize: "0.875rem", marginBottom: "0.75rem", color: "var(--muted-foreground)" }}>
            MERGE ORDER — drag or use arrows to reorder
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            {files.map((file, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.75rem",
                  padding: "0.75rem 1rem",
                  background: "var(--muted)",
                  borderRadius: "0.5rem",
                  border: "1px solid var(--border)",
                }}
              >
                <span
                  style={{
                    width: "24px",
                    height: "24px",
                    background: "var(--primary)",
                    color: "white",
                    borderRadius: "50%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                >
                  {i + 1}
                </span>
                <span style={{ flex: 1, fontSize: "0.875rem", fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {file.name}
                </span>
                <span style={{ fontSize: "0.75rem", color: "var(--muted-foreground)", flexShrink: 0 }}>
                  {formatBytes(file.size)}
                </span>
                <div style={{ display: "flex", gap: "0.25rem" }}>
                  <button
                    onClick={() => moveFile(i, "up")}
                    disabled={i === 0}
                    style={{
                      background: "none",
                      border: "1px solid var(--border)",
                      borderRadius: "4px",
                      padding: "4px",
                      cursor: i === 0 ? "not-allowed" : "pointer",
                      opacity: i === 0 ? 0.3 : 1,
                      display: "flex",
                    }}
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    onClick={() => moveFile(i, "down")}
                    disabled={i === files.length - 1}
                    style={{
                      background: "none",
                      border: "1px solid var(--border)",
                      borderRadius: "4px",
                      padding: "4px",
                      cursor: i === files.length - 1 ? "not-allowed" : "pointer",
                      opacity: i === files.length - 1 ? 0.3 : 1,
                      display: "flex",
                    }}
                  >
                    <ArrowDown size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {files.length === 1 && (
        <div
          style={{
            marginTop: "1rem",
            padding: "0.75rem 1rem",
            background: "#fffbeb",
            border: "1px solid #fcd34d",
            borderRadius: "0.5rem",
            fontSize: "0.875rem",
            color: "#92400e",
          }}
        >
          Add at least one more PDF to merge.
        </div>
      )}

      {error && (
        <div style={{ marginTop: "1rem", padding: "0.75rem 1rem", background: "#fff5f5", border: "1px solid #fed7d7", borderRadius: "0.5rem", color: "#c53030", fontSize: "0.875rem" }}>
          {error}
        </div>
      )}

      {done && (
        <div style={{ marginTop: "1rem", padding: "0.75rem 1rem", background: "#f0fff4", border: "1px solid #9ae6b4", borderRadius: "0.5rem", color: "#276749", fontSize: "0.875rem", fontWeight: 500 }}>
          Merged PDF downloaded successfully!
        </div>
      )}

      <div style={{ display: "flex", gap: "0.75rem", marginTop: "1.5rem", alignItems: "center" }}>
        <button className="btn-primary" onClick={mergePDFs} disabled={processing || files.length < 2}>
          {processing ? <><span className="spinner" />Merging...</> : <><Download size={16} />Merge & Download</>}
        </button>
        {files.length > 0 && (
          <button
            className="btn-secondary"
            onClick={() => { setFiles([]); setDone(false); setError(""); }}
          >
            <Plus size={16} />
            Start Over
          </button>
        )}
      </div>
    </ToolLayout>
  );
}
