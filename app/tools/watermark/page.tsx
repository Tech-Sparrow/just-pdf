"use client";
import { useState } from "react";
import { Stamp, Download, RefreshCw } from "lucide-react";
import { PDFDocument, rgb, StandardFonts, degrees } from "pdf-lib";
import ToolLayout from "@/components/ToolLayout";
import FileDropzone from "@/components/FileDropzone";
import { fileToArrayBuffer, downloadBlob, uint8ArrayToBlob } from "@/lib/utils";

type WatermarkPosition = "center" | "top-left" | "top-right" | "bottom-left" | "bottom-right" | "diagonal";

const POSITIONS: { value: WatermarkPosition; label: string }[] = [
  { value: "center", label: "Center" },
  { value: "diagonal", label: "Diagonal" },
  { value: "top-left", label: "Top Left" },
  { value: "top-right", label: "Top Right" },
  { value: "bottom-left", label: "Bottom Left" },
  { value: "bottom-right", label: "Bottom Right" },
];

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? { r: parseInt(result[1], 16) / 255, g: parseInt(result[2], 16) / 255, b: parseInt(result[3], 16) / 255 }
    : { r: 0.5, g: 0.5, b: 0.5 };
}

export default function WatermarkPage() {
  const [files, setFiles] = useState<File[]>([]);
  const [text, setText] = useState("CONFIDENTIAL");
  const [fontSize, setFontSize] = useState(48);
  const [opacity, setOpacity] = useState(0.3);
  const [color, setColor] = useState("#888888");
  const [position, setPosition] = useState<WatermarkPosition>("diagonal");
  const [applyToAll, setApplyToAll] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const file = files[0] || null;

  const addWatermark = async () => {
    if (!file || !text.trim()) {
      setError("Please add a file and watermark text.");
      return;
    }
    setProcessing(true);
    setError("");
    setDone(false);

    try {
      const buf = await fileToArrayBuffer(file);
      const pdf = await PDFDocument.load(buf);
      const font = await pdf.embedFont(StandardFonts.HelveticaBold);
      const { r, g, b } = hexToRgb(color);

      const pages = pdf.getPages();
      const targetPages = applyToAll ? pages : [pages[0]];

      for (const page of targetPages) {
        const { width, height } = page.getSize();
        const textWidth = font.widthOfTextAtSize(text, fontSize);
        const textHeight = font.heightAtSize(fontSize);

        let x = 0;
        let y = 0;
        let rotation = 0;

        switch (position) {
          case "center":
            x = (width - textWidth) / 2;
            y = (height - textHeight) / 2;
            break;
          case "diagonal":
            x = width / 2 - textWidth / 2;
            y = height / 2 - textHeight / 2;
            rotation = 45;
            break;
          case "top-left":
            x = 20;
            y = height - textHeight - 20;
            break;
          case "top-right":
            x = width - textWidth - 20;
            y = height - textHeight - 20;
            break;
          case "bottom-left":
            x = 20;
            y = 20;
            break;
          case "bottom-right":
            x = width - textWidth - 20;
            y = 20;
            break;
        }

        page.drawText(text, {
          x,
          y,
          size: fontSize,
          font,
          color: rgb(r, g, b),
          opacity,
          rotate: degrees(rotation),
        });
      }

      const bytes = await pdf.save();
      const blob = uint8ArrayToBlob(bytes);
      const baseName = file.name.replace(/\.pdf$/i, "");
      downloadBlob(blob, `${baseName}_watermarked.pdf`);
      setDone(true);
    } catch (e) {
      setError("Failed to add watermark.");
      console.error(e);
    } finally {
      setProcessing(false);
    }
  };

  const inputStyle = {
    padding: "0.625rem 0.875rem",
    border: "1px solid var(--border)",
    borderRadius: "0.5rem",
    fontSize: "0.875rem",
    outline: "none",
    width: "100%",
  };

  const labelStyle = {
    fontSize: "0.875rem",
    fontWeight: 500 as const,
    display: "block" as const,
    marginBottom: "0.375rem",
  };

  return (
    <ToolLayout
      title="Add Watermark"
      description="Add a text watermark to all or specific pages of your PDF."
      icon={<Stamp size={22} color="var(--primary)" />}
    >
      <FileDropzone files={files} onFilesChange={(f) => { setFiles(f); setDone(false); setError(""); }} />

      {file && (
        <div style={{ marginTop: "1.5rem", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
          <div style={{ gridColumn: "1 / -1" }}>
            <label style={labelStyle}>Watermark Text</label>
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="e.g. CONFIDENTIAL, DRAFT"
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>Font Size: {fontSize}px</label>
            <input
              type="range"
              min={12}
              max={120}
              value={fontSize}
              onChange={(e) => setFontSize(parseInt(e.target.value))}
              style={{ width: "100%" }}
            />
          </div>

          <div>
            <label style={labelStyle}>Opacity: {Math.round(opacity * 100)}%</label>
            <input
              type="range"
              min={5}
              max={100}
              value={Math.round(opacity * 100)}
              onChange={(e) => setOpacity(parseInt(e.target.value) / 100)}
              style={{ width: "100%" }}
            />
          </div>

          <div>
            <label style={labelStyle}>Color</label>
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                style={{ width: "48px", height: "36px", border: "1px solid var(--border)", borderRadius: "0.375rem", cursor: "pointer" }}
              />
              <span style={{ fontSize: "0.875rem", color: "var(--muted-foreground)" }}>{color}</span>
            </div>
          </div>

          <div>
            <label style={labelStyle}>Apply To</label>
            <div style={{ display: "flex", gap: "0.5rem" }}>
              {[true, false].map((val) => (
                <button
                  key={String(val)}
                  onClick={() => setApplyToAll(val)}
                  style={{
                    flex: 1,
                    padding: "0.5rem",
                    border: `1px solid ${applyToAll === val ? "var(--primary)" : "var(--border)"}`,
                    borderRadius: "0.375rem",
                    background: applyToAll === val ? "#fff5f5" : "var(--muted)",
                    color: applyToAll === val ? "var(--primary)" : "var(--muted-foreground)",
                    fontWeight: applyToAll === val ? 600 : 400,
                    fontSize: "0.8rem",
                    cursor: "pointer",
                  }}
                >
                  {val ? "All Pages" : "First Page Only"}
                </button>
              ))}
            </div>
          </div>

          <div style={{ gridColumn: "1 / -1" }}>
            <label style={labelStyle}>Position</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
              {POSITIONS.map(({ value, label }) => (
                <button
                  key={value}
                  onClick={() => setPosition(value)}
                  style={{
                    padding: "0.4rem 0.875rem",
                    border: `1px solid ${position === value ? "var(--primary)" : "var(--border)"}`,
                    borderRadius: "0.375rem",
                    background: position === value ? "#fff5f5" : "var(--muted)",
                    color: position === value ? "var(--primary)" : "var(--muted-foreground)",
                    fontWeight: position === value ? 600 : 400,
                    fontSize: "0.8rem",
                    cursor: "pointer",
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Live Preview */}
          <div
            style={{
              gridColumn: "1 / -1",
              background: "var(--muted)",
              borderRadius: "0.5rem",
              border: "1px solid var(--border)",
              padding: "1rem",
            }}
          >
            <p style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--muted-foreground)", marginBottom: "0.5rem" }}>
              PREVIEW
            </p>
            <div
              style={{
                width: "100%",
                maxWidth: "280px",
                aspectRatio: "0.707",
                background: "white",
                border: "1px solid var(--border)",
                borderRadius: "3px",
                position: "relative",
                overflow: "hidden",
                margin: "0 auto",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <span
                style={{
                  fontSize: `${Math.max(8, fontSize * 0.3)}px`,
                  fontWeight: 700,
                  color: color,
                  opacity: opacity,
                  transform: position === "diagonal" ? "rotate(45deg)" : "none",
                  position: "absolute",
                  ...(position === "top-left" ? { top: "8px", left: "8px" } : {}),
                  ...(position === "top-right" ? { top: "8px", right: "8px" } : {}),
                  ...(position === "bottom-left" ? { bottom: "8px", left: "8px" } : {}),
                  ...(position === "bottom-right" ? { bottom: "8px", right: "8px" } : {}),
                  whiteSpace: "nowrap",
                }}
              >
                {text || "Watermark"}
              </span>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div style={{ marginTop: "1rem", padding: "0.75rem 1rem", background: "#fff5f5", border: "1px solid #fed7d7", borderRadius: "0.5rem", color: "#c53030", fontSize: "0.875rem" }}>
          {error}
        </div>
      )}

      {done && (
        <div style={{ marginTop: "1rem", padding: "0.75rem 1rem", background: "#f0fff4", border: "1px solid #9ae6b4", borderRadius: "0.5rem", color: "#276749", fontSize: "0.875rem", fontWeight: 500 }}>
          Watermarked PDF downloaded successfully!
        </div>
      )}

      <div style={{ display: "flex", gap: "0.75rem", marginTop: "1.5rem" }}>
        <button className="btn-primary" onClick={addWatermark} disabled={processing || !file || !text.trim()}>
          {processing ? <><span className="spinner" />Processing...</> : <><Download size={16} />Add Watermark & Download</>}
        </button>
        {file && (
          <button className="btn-secondary" onClick={() => { setFiles([]); setDone(false); setError(""); }}>
            <RefreshCw size={16} />Reset
          </button>
        )}
      </div>
    </ToolLayout>
  );
}
