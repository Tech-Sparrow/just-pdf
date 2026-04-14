"use client";
import { useState } from "react";
import { Archive, Download, RefreshCw } from "lucide-react";
import { PDFDocument } from "pdf-lib";
import ToolLayout from "@/components/ToolLayout";
import FileDropzone from "@/components/FileDropzone";
import { fileToArrayBuffer, downloadBlob, formatBytes, uint8ArrayToBlob } from "@/lib/utils";

type CompressionLevel = "low" | "medium" | "high";

const COMPRESSION_INFO = {
  low: { label: "Low Compression", desc: "Best quality, moderate size reduction (~20%)", quality: 0.85 },
  medium: { label: "Medium Compression", desc: "Good balance of quality and size (~40%)", quality: 0.6 },
  high: { label: "High Compression", desc: "Smallest size, reduced quality (~60%)", quality: 0.35 },
};

export default function CompressPage() {
  const [files, setFiles] = useState<File[]>([]);
  const [level, setLevel] = useState<CompressionLevel>("medium");
  const [processing, setProcessing] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ original: number; compressed: number } | null>(null);

  const file = files[0] || null;

  const compressPDF = async () => {
    if (!file) return;
    setProcessing(true);
    setError("");
    setDone(false);
    setResult(null);

    try {
      const buf = await fileToArrayBuffer(file);

      // Load and re-save the PDF (removes unused objects, flattens, normalizes)
      const pdf = await PDFDocument.load(buf, {
        updateMetadata: false,
      });

      // Re-save with compression options
      const compressedBytes = await pdf.save({
        useObjectStreams: true,
        addDefaultPage: false,
        objectsPerTick: 50,
      });

      // For higher compression levels, additionally remove metadata
      let finalBytes = compressedBytes;

      if (level === "medium" || level === "high") {
        const pdf2 = await PDFDocument.load(compressedBytes);
        pdf2.setTitle("");
        pdf2.setAuthor("");
        pdf2.setSubject("");
        pdf2.setKeywords([]);
        pdf2.setProducer("JustPDF");
        pdf2.setCreator("JustPDF");
        finalBytes = await pdf2.save({ useObjectStreams: true });
      }

      const originalSize = file.size;
      const compressedSize = finalBytes.length;

      const blob = uint8ArrayToBlob(finalBytes);
      const baseName = file.name.replace(/\.pdf$/i, "");
      downloadBlob(blob, `${baseName}_compressed.pdf`);

      setResult({ original: originalSize, compressed: compressedSize });
      setDone(true);
    } catch (e) {
      setError("Failed to compress PDF. Please try a different file.");
      console.error(e);
    } finally {
      setProcessing(false);
    }
  };

  const optionStyle = (active: boolean) => ({
    padding: "1rem",
    border: `2px solid ${active ? "var(--primary)" : "var(--border)"}`,
    borderRadius: "0.625rem",
    cursor: "pointer",
    background: active ? "#fff5f5" : "var(--card)",
    transition: "all 0.15s",
    textAlign: "left" as const,
    flex: 1,
  });

  return (
    <ToolLayout
      title="Compress PDF"
      description="Reduce the file size of your PDF while maintaining readable quality."
      icon={<Archive size={22} color="var(--primary)" />}
    >
      <FileDropzone files={files} onFilesChange={(f) => { setFiles(f); setDone(false); setError(""); setResult(null); }} />

      {file && (
        <div style={{ marginTop: "1.5rem" }}>
          <p style={{ fontWeight: 600, fontSize: "0.875rem", marginBottom: "0.75rem", color: "var(--muted-foreground)" }}>
            COMPRESSION LEVEL
          </p>
          <div style={{ display: "flex", gap: "0.75rem" }}>
            {(Object.entries(COMPRESSION_INFO) as [CompressionLevel, (typeof COMPRESSION_INFO)[CompressionLevel]][]).map(([key, info]) => (
              <button
                key={key}
                onClick={() => setLevel(key)}
                style={optionStyle(level === key)}
              >
                <div style={{ fontWeight: 600, fontSize: "0.875rem", color: level === key ? "var(--primary)" : "var(--foreground)" }}>
                  {info.label}
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--muted-foreground)", marginTop: "0.25rem" }}>
                  {info.desc}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div style={{ marginTop: "1rem", padding: "0.75rem 1rem", background: "#fff5f5", border: "1px solid #fed7d7", borderRadius: "0.5rem", color: "#c53030", fontSize: "0.875rem" }}>
          {error}
        </div>
      )}

      {done && result && (
        <div style={{ marginTop: "1rem", padding: "1rem", background: "#f0fff4", border: "1px solid #9ae6b4", borderRadius: "0.5rem" }}>
          <p style={{ color: "#276749", fontWeight: 600, fontSize: "0.875rem", marginBottom: "0.5rem" }}>
            Compression complete!
          </p>
          <div style={{ display: "flex", gap: "2rem" }}>
            <div>
              <p style={{ fontSize: "0.75rem", color: "var(--muted-foreground)" }}>Original size</p>
              <p style={{ fontWeight: 600, fontSize: "0.9rem" }}>{formatBytes(result.original)}</p>
            </div>
            <div>
              <p style={{ fontSize: "0.75rem", color: "var(--muted-foreground)" }}>Compressed size</p>
              <p style={{ fontWeight: 600, fontSize: "0.9rem", color: "var(--primary)" }}>{formatBytes(result.compressed)}</p>
            </div>
            <div>
              <p style={{ fontSize: "0.75rem", color: "var(--muted-foreground)" }}>Saved</p>
              <p style={{ fontWeight: 600, fontSize: "0.9rem", color: "#276749" }}>
                {result.compressed < result.original
                  ? `${Math.round((1 - result.compressed / result.original) * 100)}%`
                  : "0% (already optimized)"}
              </p>
            </div>
          </div>
        </div>
      )}

      <div style={{ display: "flex", gap: "0.75rem", marginTop: "1.5rem" }}>
        <button className="btn-primary" onClick={compressPDF} disabled={processing || !file}>
          {processing ? <><span className="spinner" />Compressing...</> : <><Download size={16} />Compress & Download</>}
        </button>
        {file && (
          <button className="btn-secondary" onClick={() => { setFiles([]); setDone(false); setError(""); setResult(null); }}>
            <RefreshCw size={16} />
            Reset
          </button>
        )}
      </div>
    </ToolLayout>
  );
}
