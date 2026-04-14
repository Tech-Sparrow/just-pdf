"use client";
import { useState, useCallback } from "react";
import { FileEdit } from "lucide-react";
import dynamic from "next/dynamic";
import Navbar from "@/components/Navbar";
import FileDropzone from "@/components/FileDropzone";
import { fileToArrayBuffer } from "@/lib/utils";

// Load PDFEditor only client-side (uses pdfjs which requires browser APIs)
const PDFEditor = dynamic(() => import("@/components/editor/PDFEditor"), {
  ssr: false,
  loading: () => (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "80vh", color: "var(--muted-foreground)", gap: "0.75rem" }}>
      <div className="spinner" style={{ borderColor: "var(--border)", borderTopColor: "var(--primary)" }} />
      Loading editor...
    </div>
  ),
});

type Step = "upload" | "edit";

export default function EditPage() {
  const [step, setStep] = useState<Step>("upload");
  const [files, setFiles] = useState<File[]>([]);
  const [fileBuffer, setFileBuffer] = useState<ArrayBuffer | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleOpenEditor = useCallback(async () => {
    if (!files[0]) return;
    setLoading(true);
    setError("");
    try {
      const buf = await fileToArrayBuffer(files[0]);
      setFileBuffer(buf);
      setStep("edit");
    } catch {
      setError("Failed to open the PDF. Please try another file.");
    } finally {
      setLoading(false);
    }
  }, [files]);

  if (step === "edit" && files[0] && fileBuffer) {
    return (
      <PDFEditor
        file={files[0]}
        fileBuffer={fileBuffer}
        onGoBack={() => { setStep("upload"); setFileBuffer(null); }}
      />
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "var(--muted)", display: "flex", flexDirection: "column" }}>
      <Navbar />

      <div style={{ maxWidth: "680px", margin: "0 auto", width: "100%", padding: "2rem 1rem", flex: 1 }}>
        <div
          style={{
            background: "white",
            borderRadius: "1rem",
            padding: "2.5rem 2rem",
            border: "1px solid var(--border)",
            boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
          }}
        >
          {/* Header */}
          <div style={{ display: "flex", alignItems: "center", gap: "1rem", marginBottom: "0.5rem" }}>
            <div style={{ width: "44px", height: "44px", background: "#eff6ff", borderRadius: "10px", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <FileEdit size={22} color="#2563eb" />
            </div>
            <div>
              <h1 style={{ fontWeight: 700, fontSize: "1.5rem" }}>Edit PDF</h1>
              <p style={{ color: "var(--muted-foreground)", fontSize: "0.9rem" }}>
                Add text, images, signatures, shapes, and more to your PDF.
              </p>
            </div>
          </div>

          <hr style={{ border: "none", borderTop: "1px solid var(--border)", margin: "1.5rem 0" }} />

          <FileDropzone files={files} onFilesChange={(f) => { setFiles(f); setError(""); }} />

          {/* Feature chips */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "1.25rem" }}>
            {["Add Text", "Insert Images", "Draw Signature", "Whiteout", "Highlight", "Shapes", "Undo"].map((feat) => (
              <span
                key={feat}
                style={{
                  padding: "0.25rem 0.75rem",
                  background: "#eff6ff",
                  color: "#1d4ed8",
                  borderRadius: "2rem",
                  fontSize: "0.75rem",
                  fontWeight: 500,
                  border: "1px solid #bfdbfe",
                }}
              >
                {feat}
              </span>
            ))}
          </div>

          {error && (
            <div style={{ marginTop: "1rem", padding: "0.75rem", background: "#fff5f5", border: "1px solid #fed7d7", borderRadius: "0.5rem", color: "#c53030", fontSize: "0.875rem" }}>
              {error}
            </div>
          )}

          <div style={{ marginTop: "1.5rem", display: "flex", gap: "0.75rem" }}>
            <button
              className="btn-primary"
              onClick={handleOpenEditor}
              disabled={!files[0] || loading}
              style={{ background: "#2563eb" }}
            >
              {loading ? (
                <><span className="spinner" />Opening editor...</>
              ) : (
                <><FileEdit size={16} />Open Editor</>
              )}
            </button>
          </div>

          {/* Info note */}
          <p style={{ fontSize: "0.75rem", color: "var(--muted-foreground)", marginTop: "1rem" }}>
            All editing happens in your browser. Your files are never uploaded to any server.
          </p>
        </div>
      </div>
    </div>
  );
}
