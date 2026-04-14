"use client";
import { useEffect, useRef, useState } from "react";
import { Download, ArrowLeft, Loader2, CheckCircle2, FileEdit } from "lucide-react";
import { downloadBlob } from "@/lib/utils";
import { RENDER_SCALE } from "@/lib/editor/types";

interface PDFPreviewProps {
  blob: Blob;
  filename: string;
  onBackToEditing: () => void;
  onStartOver: () => void;
}

interface RenderedPage {
  index: number;
  dataUrl: string;
  width: number;
  height: number;
}

export default function PDFPreview({
  blob,
  filename,
  onBackToEditing,
  onStartOver,
}: PDFPreviewProps) {
  const [pages, setPages] = useState<RenderedPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(0);
  const [downloaded, setDownloaded] = useState(false);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Load and render all pages from the blob
  useEffect(() => {
    let cancelled = false;

    (async () => {
      setLoading(true);
      setPages([]);

      const pdfjsLib = await import("pdfjs-dist");
      pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

      const arrayBuffer = await blob.arrayBuffer();
      const doc = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;

      // Use a single off-screen canvas for all renders
      const canvas = document.createElement("canvas");
      offscreenCanvasRef.current = canvas;

      const rendered: RenderedPage[] = [];
      let renderTask: { cancel: () => void } | null = null;

      for (let i = 0; i < doc.numPages; i++) {
        if (cancelled) break;

        const page = await doc.getPage(i + 1);
        const viewport = page.getViewport({ scale: RENDER_SCALE });

        canvas.width = viewport.width;
        canvas.height = viewport.height;

        const ctx = canvas.getContext("2d")!;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const task = page.render({ canvasContext: ctx, viewport, canvas });
        renderTask = task;

        await task.promise.catch((e: unknown) => {
          if (e instanceof Error && e.name !== "RenderingCancelledException") throw e;
        });

        if (cancelled) break;

        rendered.push({
          index: i,
          dataUrl: canvas.toDataURL("image/jpeg", 0.92),
          width: viewport.width,
          height: viewport.height,
        });

        // Update incrementally so the user sees pages appear one by one
        setPages([...rendered]);
      }

      if (!cancelled) setLoading(false);
      renderTask = null;
    })();

    return () => {
      cancelled = true;
    };
  }, [blob]);

  const handleDownload = () => {
    downloadBlob(blob, filename);
    setDownloaded(true);
  };

  const pageCount = pages.length;

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#1e1e2e",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Preview toolbar */}
      <div
        style={{
          background: "#16213e",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          padding: "0 1.5rem",
          height: "56px",
          display: "flex",
          alignItems: "center",
          gap: "0.75rem",
          position: "sticky",
          top: 0,
          zIndex: 50,
        }}
      >
        {/* Logo */}
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginRight: "0.75rem" }}>
          <div style={{ background: "#e53e3e", borderRadius: "6px", padding: "5px", display: "flex" }}>
            <FileEdit size={16} color="white" />
          </div>
          <span style={{ color: "white", fontWeight: 700, fontSize: "1rem" }}>JustPDF</span>
        </div>

        <div style={{ width: "1px", height: "28px", background: "rgba(255,255,255,0.12)", marginRight: "0.25rem" }} />

        {/* Title */}
        <div style={{ flex: 1 }}>
          <p style={{ color: "rgba(255,255,255,0.5)", fontSize: "0.7rem", letterSpacing: "0.08em", textTransform: "uppercase" }}>
            Preview
          </p>
          <p
            style={{
              color: "white",
              fontSize: "0.875rem",
              fontWeight: 500,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              maxWidth: "300px",
            }}
          >
            {filename}
          </p>
        </div>

        {/* Page counter */}
        {pageCount > 0 && (
          <div style={{ color: "rgba(255,255,255,0.5)", fontSize: "0.8rem", marginRight: "0.5rem" }}>
            {pageCount} page{pageCount !== 1 ? "s" : ""}
          </div>
        )}

        {/* Back to editing */}
        <button
          onClick={onBackToEditing}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.375rem",
            padding: "0.5rem 1rem",
            border: "1px solid rgba(255,255,255,0.2)",
            borderRadius: "6px",
            background: "rgba(255,255,255,0.06)",
            color: "rgba(255,255,255,0.85)",
            cursor: "pointer",
            fontSize: "0.8rem",
            fontWeight: 500,
            transition: "all 0.15s",
          }}
        >
          <ArrowLeft size={14} />
          Back to Editing
        </button>

        {/* Download */}
        <button
          onClick={handleDownload}
          disabled={loading}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.375rem",
            padding: "0.5rem 1.25rem",
            border: "none",
            borderRadius: "6px",
            background: downloaded ? "#16a34a" : "#e53e3e",
            color: "white",
            cursor: loading ? "not-allowed" : "pointer",
            fontSize: "0.875rem",
            fontWeight: 600,
            opacity: loading ? 0.5 : 1,
            transition: "background 0.3s",
          }}
        >
          {downloaded ? (
            <><CheckCircle2 size={15} /> Downloaded!</>
          ) : (
            <><Download size={15} /> Download PDF</>
          )}
        </button>
      </div>

      {/* Pages area */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "2.5rem 1rem",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "1.5rem",
        }}
      >
        {loading && pages.length === 0 && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "1rem",
              color: "rgba(255,255,255,0.5)",
              marginTop: "4rem",
            }}
          >
            <Loader2 size={32} style={{ animation: "spin 1s linear infinite" }} />
            <p style={{ fontSize: "0.9rem" }}>Applying your changes and generating preview…</p>
          </div>
        )}

        {pages.map((pg, i) => (
          <div key={pg.index}>
            {/* Page label */}
            <div
              style={{
                textAlign: "center",
                marginBottom: "0.5rem",
                color: "rgba(255,255,255,0.35)",
                fontSize: "0.75rem",
                letterSpacing: "0.06em",
              }}
            >
              PAGE {pg.index + 1}
            </div>

            {/* Rendered page image */}
            <div
              onMouseEnter={() => setCurrentPage(i)}
              style={{
                position: "relative",
                borderRadius: "4px",
                overflow: "hidden",
                boxShadow:
                  currentPage === i
                    ? "0 0 0 2px #e53e3e, 0 8px 40px rgba(0,0,0,0.5)"
                    : "0 4px 24px rgba(0,0,0,0.4)",
                transition: "box-shadow 0.2s",
                maxWidth: "min(750px, calc(100vw - 2rem))",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={pg.dataUrl}
                alt={`Page ${pg.index + 1}`}
                style={{
                  display: "block",
                  width: "100%",
                  maxWidth: `${pg.width}px`,
                  height: "auto",
                }}
              />
            </div>
          </div>
        ))}

        {/* Loading spinner for remaining pages */}
        {loading && pages.length > 0 && (
          <div style={{ color: "rgba(255,255,255,0.4)", display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.8rem" }}>
            <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} />
            Rendering remaining pages…
          </div>
        )}

        {/* Bottom actions */}
        {!loading && pages.length > 0 && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "0.75rem",
              marginTop: "1rem",
              padding: "1.5rem",
              background: "rgba(255,255,255,0.04)",
              borderRadius: "1rem",
              border: "1px solid rgba(255,255,255,0.08)",
              width: "100%",
              maxWidth: "480px",
            }}
          >
            <p style={{ color: "rgba(255,255,255,0.6)", fontSize: "0.875rem", textAlign: "center" }}>
              Looking good? Download your edited PDF or go back to make more changes.
            </p>
            <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", justifyContent: "center" }}>
              <button
                onClick={handleDownload}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  padding: "0.625rem 1.5rem",
                  background: downloaded ? "#16a34a" : "#e53e3e",
                  border: "none",
                  borderRadius: "8px",
                  color: "white",
                  fontWeight: 700,
                  fontSize: "0.9rem",
                  cursor: "pointer",
                  transition: "background 0.3s",
                }}
              >
                {downloaded ? <CheckCircle2 size={16} /> : <Download size={16} />}
                {downloaded ? "Downloaded!" : "Download PDF"}
              </button>
              <button
                onClick={onBackToEditing}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  padding: "0.625rem 1.25rem",
                  background: "transparent",
                  border: "1px solid rgba(255,255,255,0.2)",
                  borderRadius: "8px",
                  color: "rgba(255,255,255,0.8)",
                  fontWeight: 500,
                  fontSize: "0.875rem",
                  cursor: "pointer",
                }}
              >
                <ArrowLeft size={15} /> Back to Editing
              </button>
              <button
                onClick={onStartOver}
                style={{
                  padding: "0.625rem 1.25rem",
                  background: "transparent",
                  border: "1px solid rgba(255,255,255,0.12)",
                  borderRadius: "8px",
                  color: "rgba(255,255,255,0.45)",
                  fontWeight: 500,
                  fontSize: "0.875rem",
                  cursor: "pointer",
                }}
              >
                Upload New PDF
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
