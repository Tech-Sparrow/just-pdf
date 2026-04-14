"use client";
import { useCallback, useState } from "react";
import { Upload, FileText, X } from "lucide-react";
import { formatBytes } from "@/lib/utils";

interface FileDropzoneProps {
  multiple?: boolean;
  files: File[];
  onFilesChange: (files: File[]) => void;
  label?: string;
  sublabel?: string;
}

export default function FileDropzone({
  multiple = false,
  files,
  onFilesChange,
  label = "Drop your PDF here",
  sublabel = "or click to browse",
}: FileDropzoneProps) {
  const [dragging, setDragging] = useState(false);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const dropped = Array.from(e.dataTransfer.files).filter(
        (f) => f.type === "application/pdf"
      );
      if (!dropped.length) return;
      onFilesChange(multiple ? [...files, ...dropped] : [dropped[0]]);
    },
    [files, multiple, onFilesChange]
  );

  const handleInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const selected = Array.from(e.target.files || []).filter(
        (f) => f.type === "application/pdf"
      );
      if (!selected.length) return;
      onFilesChange(multiple ? [...files, ...selected] : [selected[0]]);
      e.target.value = "";
    },
    [files, multiple, onFilesChange]
  );

  const removeFile = (index: number) => {
    onFilesChange(files.filter((_, i) => i !== index));
  };

  return (
    <div>
      <label
        className={`pdf-dropzone ${dragging ? "dragging" : ""}`}
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "3rem 2rem",
          cursor: "pointer",
          minHeight: files.length === 0 ? "220px" : "120px",
          transition: "min-height 0.3s ease",
        }}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        <input
          type="file"
          accept=".pdf,application/pdf"
          multiple={multiple}
          onChange={handleInput}
          style={{ display: "none" }}
        />
        <div
          style={{
            width: "56px",
            height: "56px",
            background: "#fff5f5",
            borderRadius: "50%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: "1rem",
          }}
        >
          <Upload size={24} color="var(--primary)" />
        </div>
        <p style={{ fontWeight: 600, fontSize: "1rem", color: "var(--foreground)" }}>
          {label}
        </p>
        <p style={{ color: "var(--muted-foreground)", fontSize: "0.875rem", marginTop: "0.25rem" }}>
          {sublabel}
        </p>
        <p style={{ color: "var(--muted-foreground)", fontSize: "0.75rem", marginTop: "0.5rem" }}>
          PDF files only
        </p>
      </label>

      {files.length > 0 && (
        <div style={{ marginTop: "1rem", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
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
              <FileText size={18} color="var(--primary)" style={{ flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <p
                  style={{
                    fontWeight: 500,
                    fontSize: "0.875rem",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {file.name}
                </p>
                <p style={{ fontSize: "0.75rem", color: "var(--muted-foreground)" }}>
                  {formatBytes(file.size)}
                </p>
              </div>
              <button
                onClick={(e) => { e.preventDefault(); removeFile(i); }}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  padding: "4px",
                  borderRadius: "4px",
                  color: "var(--muted-foreground)",
                  display: "flex",
                }}
              >
                <X size={16} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
