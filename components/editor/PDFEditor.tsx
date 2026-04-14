"use client";
import { useState, useCallback, useRef, useEffect } from "react";
import {
  Type,
  Image as ImageIcon,
  PenLine,
  Square,
  Circle,
  Minus,
  Eraser,
  Highlighter,
  Undo2,
  Download,
  ChevronRight,
  Bold,
  Italic,
  MousePointer2,
  Loader2,
  ZoomIn,
  ZoomOut,
  ChevronDown,
} from "lucide-react";
import type { EditElement, Tool, TextSettings, ShapeSettings, PageDimensions } from "@/lib/editor/types";
import { RENDER_SCALE } from "@/lib/editor/types";
import PDFPageRenderer from "./PDFPageRenderer";
import SignaturePad from "./SignaturePad";
import PDFPreview from "./PDFPreview";
import { applyChangesToPdf } from "@/lib/editor/applyChanges";

interface PDFEditorProps {
  file: File;
  fileBuffer: ArrayBuffer;
  onGoBack: () => void;
}

const HIGHLIGHT_COLORS = ["#ffff00", "#00ff00", "#ff9900", "#ff00ff", "#00ffff", "#ff0000"];
const FONTS = [
  { value: "Helvetica", label: "Helvetica (Sans)" },
  { value: "Times-Roman", label: "Times New Roman (Serif)" },
  { value: "Courier", label: "Courier (Mono)" },
] as const;

export default function PDFEditor({ file, fileBuffer, onGoBack }: PDFEditorProps) {
  const [pdfDoc, setPdfDoc] = useState<unknown>(null);
  const [pageCount, setPageCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [activeTool, setActiveTool] = useState<Tool>("text");
  const [elements, setElements] = useState<EditElement[]>([]);
  const [history, setHistory] = useState<EditElement[][]>([[]]);
  const [histIdx, setHistIdx] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pageDimensions, setPageDimensions] = useState<PageDimensions[]>([]);
  const [showSignaturePad, setShowSignaturePad] = useState(false);
  const [pendingSignaturePage, setPendingSignaturePage] = useState<number>(0);
  const [processing, setProcessing] = useState(false);
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);
  const [zoom, setZoom] = useState(100);
  const [showShapeMenu, setShowShapeMenu] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const pendingImagePage = useRef<number>(0);

  const [textSettings, setTextSettings] = useState<TextSettings>({
    fontSize: 14,
    fontFamily: "Helvetica",
    color: "#000000",
    bold: false,
    italic: false,
  });

  const [shapeSettings, setShapeSettings] = useState<ShapeSettings>({
    strokeColor: "#000000",
    fillColor: "transparent",
    strokeWidth: 2,
  });

  const [highlightColor, setHighlightColor] = useState("#ffff00");

  // Load PDF.js
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const pdfjsLib = await import("pdfjs-dist");
      pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      const buf = fileBuffer.slice(0);
      const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
      if (!cancelled) {
        setPdfDoc(doc);
        setPageCount(doc.numPages);
        setPageDimensions(new Array(doc.numPages).fill(null));
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [fileBuffer]);

  // History helpers
  const pushHistory = useCallback((newEls: EditElement[]) => {
    setHistory((h) => {
      const trimmed = h.slice(0, histIdx + 1);
      return [...trimmed, newEls];
    });
    setHistIdx((i) => i + 1);
  }, [histIdx]);

  const undo = useCallback(() => {
    if (histIdx === 0) return;
    const newIdx = histIdx - 1;
    setElements(history[newIdx]);
    setHistIdx(newIdx);
    setSelectedId(null);
  }, [histIdx, history]);

  const addElement = useCallback((el: EditElement) => {
    setElements((prev) => {
      const next = [...prev, el];
      pushHistory(next);
      return next;
    });
  }, [pushHistory]);

  const updateElement = useCallback((id: string, updates: Partial<EditElement>) => {
    setElements((prev) => prev.map((el) => el.id === id ? { ...el, ...updates } as EditElement : el));
  }, []);

  const deleteElement = useCallback((id: string) => {
    setElements((prev) => {
      const next = prev.filter((el) => el.id !== id);
      pushHistory(next);
      return next;
    });
  }, [pushHistory]);

  const handleDimensionsReady = useCallback((idx: number, dims: PageDimensions) => {
    setPageDimensions((prev) => {
      const next = [...prev];
      next[idx] = dims;
      return next;
    });
  }, []);

  // Image insertion
  const handleImageToolClick = (pageIdx: number) => {
    pendingImagePage.current = pageIdx;
    imageInputRef.current?.click();
  };

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const src = reader.result as string;
      const pageIdx = pendingImagePage.current;
      const pageDim = pageDimensions[pageIdx];
      const w = pageDim ? pageDim.renderedWidth * 0.4 : 200;
      const h = w; // square default
      addElement({
        id: Math.random().toString(36).slice(2),
        type: "image",
        pageIndex: pageIdx,
        x: 50,
        y: 50,
        width: w,
        height: h,
        src,
      });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  // Signature insertion
  const handleSignatureConfirm = (dataUrl: string) => {
    const pageIdx = pendingSignaturePage;
    const pageDim = pageDimensions[pageIdx];
    const w = pageDim ? pageDim.renderedWidth * 0.35 : 180;
    addElement({
      id: Math.random().toString(36).slice(2),
      type: "signature",
      pageIndex: pageIdx,
      x: 50,
      y: pageDim ? pageDim.renderedHeight * 0.7 : 300,
      width: w,
      height: w * 0.4,
      src: dataUrl,
    });
    setShowSignaturePad(false);
  };

  // Apply all edits → show preview (don't download immediately)
  const applyAndPreview = async () => {
    setProcessing(true);
    try {
      const blob = await applyChangesToPdf(fileBuffer, elements, pageDimensions, RENDER_SCALE);
      setPreviewBlob(blob);
    } catch (e) {
      console.error("Apply failed:", e);
      alert("Failed to apply changes. Please try again.");
    } finally {
      setProcessing(false);
    }
  };

  const toolBtn = (tool: Tool, icon: React.ReactNode, label: string, onClick?: () => void) => {
    const isActive = activeTool === tool;
    return (
      <button
        key={tool}
        title={label}
        onClick={() => { setActiveTool(tool); onClick?.(); }}
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "3px",
          padding: "6px 12px",
          border: "none",
          borderRadius: "6px",
          background: isActive ? "#e0f2fe" : "transparent",
          color: isActive ? "#0369a1" : "var(--foreground)",
          cursor: "pointer",
          fontSize: "11px",
          fontWeight: isActive ? 600 : 400,
          transition: "all 0.15s",
          borderBottom: isActive ? "2px solid #0369a1" : "2px solid transparent",
        }}
      >
        {icon}
        {label}
      </button>
    );
  };

  const getSelectedElement = () => elements.find((el) => el.id === selectedId);

  // ── Preview screen ────────────────────────────────────────────────────────
  if (previewBlob) {
    const editedName = file.name.replace(/\.pdf$/i, "") + "_edited.pdf";
    return (
      <PDFPreview
        blob={previewBlob}
        filename={editedName}
        onBackToEditing={() => setPreviewBlob(null)}
        onStartOver={onGoBack}
      />
    );
  }

  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "400px", gap: "0.75rem", color: "var(--muted-foreground)" }}>
        <Loader2 size={20} style={{ animation: "spin 1s linear infinite" }} />
        Loading PDF...
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh", background: "#f0f0f0" }}>
      {/* Top toolbar */}
      <div
        style={{
          background: "white",
          borderBottom: "1px solid var(--border)",
          padding: "0 1rem",
          display: "flex",
          alignItems: "center",
          gap: "0.25rem",
          flexWrap: "wrap",
          minHeight: "56px",
          boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
          position: "sticky",
          top: 0,
          zIndex: 50,
        }}
      >
        {/* Back */}
        <button
          onClick={onGoBack}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "4px",
            padding: "6px 10px",
            border: "1px solid var(--border)",
            borderRadius: "6px",
            background: "none",
            cursor: "pointer",
            fontSize: "12px",
            marginRight: "0.5rem",
            color: "var(--muted-foreground)",
          }}
        >
          ← Back
        </button>

        <div style={{ width: "1px", height: "32px", background: "var(--border)", margin: "0 0.5rem" }} />

        {toolBtn("select", <MousePointer2 size={16} />, "Select")}
        {toolBtn("text", <Type size={16} />, "Text")}

        {/* Image tool (per-page click triggers file input) */}
        <button
          title="Insert Image"
          onClick={() => { setActiveTool("image"); handleImageToolClick(0); }}
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "3px",
            padding: "6px 12px",
            border: "none",
            borderRadius: "6px",
            background: activeTool === "image" ? "#e0f2fe" : "transparent",
            color: activeTool === "image" ? "#0369a1" : "var(--foreground)",
            cursor: "pointer",
            fontSize: "11px",
            borderBottom: activeTool === "image" ? "2px solid #0369a1" : "2px solid transparent",
          }}
        >
          <ImageIcon size={16} />
          Images
        </button>

        {/* Sign */}
        <button
          title="Add Signature"
          onClick={() => { setActiveTool("signature"); setShowSignaturePad(true); setPendingSignaturePage(0); }}
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "3px",
            padding: "6px 12px",
            border: "none",
            borderRadius: "6px",
            background: activeTool === "signature" ? "#e0f2fe" : "transparent",
            color: activeTool === "signature" ? "#0369a1" : "var(--foreground)",
            cursor: "pointer",
            fontSize: "11px",
            borderBottom: activeTool === "signature" ? "2px solid #0369a1" : "2px solid transparent",
          }}
        >
          <PenLine size={16} />
          Sign
        </button>

        {toolBtn("whiteout", <Eraser size={16} />, "Whiteout")}
        {toolBtn("highlight", <Highlighter size={16} />, "Highlight")}

        {/* Shapes dropdown */}
        <div style={{ position: "relative" }}>
          <button
            onClick={() => setShowShapeMenu((v) => !v)}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "3px",
              padding: "6px 12px",
              border: "none",
              borderRadius: "6px",
              background: ["rect", "circle", "line"].includes(activeTool) ? "#e0f2fe" : "transparent",
              color: ["rect", "circle", "line"].includes(activeTool) ? "#0369a1" : "var(--foreground)",
              cursor: "pointer",
              fontSize: "11px",
              borderBottom: ["rect", "circle", "line"].includes(activeTool) ? "2px solid #0369a1" : "2px solid transparent",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "3px" }}>
              <Square size={16} />
              <ChevronDown size={12} />
            </div>
            Shapes
          </button>
          {showShapeMenu && (
            <div
              style={{
                position: "absolute",
                top: "100%",
                left: 0,
                background: "white",
                border: "1px solid var(--border)",
                borderRadius: "8px",
                boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
                zIndex: 200,
                minWidth: "130px",
                overflow: "hidden",
              }}
            >
              {([["rect", <Square size={14} key="r" />, "Rectangle"] as const, ["circle", <Circle size={14} key="c" />, "Circle"] as const, ["line", <Minus size={14} key="l" />, "Line"] as const]).map(([t, icon, label]) => (
                <button
                  key={t}
                  onClick={() => { setActiveTool(t as Tool); setShowShapeMenu(false); }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.5rem",
                    width: "100%",
                    padding: "0.625rem 1rem",
                    border: "none",
                    background: activeTool === t ? "#e0f2fe" : "transparent",
                    cursor: "pointer",
                    fontSize: "0.875rem",
                    color: activeTool === t ? "#0369a1" : "var(--foreground)",
                  }}
                >
                  {icon} {label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div style={{ width: "1px", height: "32px", background: "var(--border)", margin: "0 0.5rem" }} />

        {/* Undo */}
        <button
          onClick={undo}
          disabled={histIdx === 0}
          title="Undo"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "4px",
            padding: "6px 12px",
            border: "none",
            borderRadius: "6px",
            background: "transparent",
            cursor: histIdx === 0 ? "not-allowed" : "pointer",
            opacity: histIdx === 0 ? 0.35 : 1,
            fontSize: "11px",
            color: "var(--foreground)",
          }}
        >
          <Undo2 size={16} />
          Undo
        </button>

        {/* Zoom */}
        <div style={{ display: "flex", alignItems: "center", gap: "4px", marginLeft: "auto" }}>
          <button onClick={() => setZoom((z) => Math.max(50, z - 25))} style={{ border: "1px solid var(--border)", borderRadius: "4px", padding: "4px", background: "none", cursor: "pointer" }}>
            <ZoomOut size={14} />
          </button>
          <span style={{ fontSize: "12px", fontWeight: 500, minWidth: "40px", textAlign: "center" }}>{zoom}%</span>
          <button onClick={() => setZoom((z) => Math.min(200, z + 25))} style={{ border: "1px solid var(--border)", borderRadius: "4px", padding: "4px", background: "none", cursor: "pointer" }}>
            <ZoomIn size={14} />
          </button>
        </div>
      </div>

      {/* Tool options panel */}
      <ToolOptionsPanel
        activeTool={activeTool}
        textSettings={textSettings}
        setTextSettings={setTextSettings}
        shapeSettings={shapeSettings}
        setShapeSettings={setShapeSettings}
        highlightColor={highlightColor}
        setHighlightColor={setHighlightColor}
        selectedElement={getSelectedElement()}
        onUpdateSelected={(updates) => selectedId && updateElement(selectedId, updates)}
      />

      {/* Pages area */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "2rem",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "2rem",
        }}
        onClick={() => { setShowShapeMenu(false); }}
      >
        {Array.from({ length: pageCount }, (_, i) => (
          <PageWrapper
            key={i}
            pageIndex={i}
            pageCount={pageCount}
            pdfDoc={pdfDoc}
            elements={elements.filter((el) => el.pageIndex === i)}
            activeTool={activeTool}
            selectedId={selectedId}
            textSettings={textSettings}
            shapeSettings={shapeSettings}
            highlightColor={highlightColor}
            zoom={zoom}
            onDimensionsReady={(dims) => handleDimensionsReady(i, dims)}
            onAddElement={addElement}
            onUpdateElement={updateElement}
            onDeleteElement={deleteElement}
            onSelectElement={setSelectedId}
            onInsertImage={() => { pendingImagePage.current = i; imageInputRef.current?.click(); }}
            onInsertSignature={() => { setPendingSignaturePage(i); setShowSignaturePad(true); }}
          />
        ))}
      </div>

      {/* Bottom apply bar */}
      <div
        style={{
          position: "sticky",
          bottom: 0,
          background: "white",
          borderTop: "1px solid var(--border)",
          padding: "0.875rem 1.5rem",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          boxShadow: "0 -2px 8px rgba(0,0,0,0.06)",
          zIndex: 50,
        }}
      >
        <div style={{ fontSize: "0.875rem", color: "var(--muted-foreground)" }}>
          <strong style={{ color: "var(--foreground)" }}>{elements.length}</strong> edit{elements.length !== 1 ? "s" : ""} on {pageCount} page{pageCount !== 1 ? "s" : ""}
        </div>
        <button
          className="btn-primary"
          onClick={applyAndPreview}
          disabled={processing}
          style={{ fontSize: "0.9rem", padding: "0.625rem 1.5rem" }}
        >
          {processing
            ? <><Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} />Applying…</>
            : <><Download size={16} />Apply changes<ChevronRight size={16} /></>
          }
        </button>
      </div>

      {/* Hidden image input */}
      <input ref={imageInputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={handleImageFile} />

      {/* Signature modal */}
      {showSignaturePad && (
        <SignaturePad
          onConfirm={handleSignatureConfirm}
          onCancel={() => setShowSignaturePad(false)}
        />
      )}
    </div>
  );
}

// ─── Page wrapper (loads and passes the pdfPage proxy) ────────────────────────
function PageWrapper({
  pageIndex,
  pageCount,
  pdfDoc,
  elements,
  activeTool,
  selectedId,
  textSettings,
  shapeSettings,
  highlightColor,
  zoom,
  onDimensionsReady,
  onAddElement,
  onUpdateElement,
  onDeleteElement,
  onSelectElement,
  onInsertImage,
  onInsertSignature,
}: {
  pageIndex: number;
  pageCount: number;
  pdfDoc: unknown;
  elements: EditElement[];
  activeTool: Tool;
  selectedId: string | null;
  textSettings: TextSettings;
  shapeSettings: ShapeSettings;
  highlightColor: string;
  zoom: number;
  onDimensionsReady: (dims: PageDimensions) => void;
  onAddElement: (el: EditElement) => void;
  onUpdateElement: (id: string, updates: Partial<EditElement>) => void;
  onDeleteElement: (id: string) => void;
  onSelectElement: (id: string | null) => void;
  onInsertImage: () => void;
  onInsertSignature: () => void;
}) {
  const [pdfPage, setPdfPage] = useState<unknown>(null);

  useEffect(() => {
    if (!pdfDoc) return;
    const doc = pdfDoc as { getPage: (n: number) => Promise<unknown> };
    doc.getPage(pageIndex + 1).then(setPdfPage);
  }, [pdfDoc, pageIndex]);

  if (!pdfPage) return (
    <div style={{ width: "595px", height: "842px", background: "white", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--muted-foreground)" }}>
      <Loader2 size={20} style={{ animation: "spin 1s linear infinite" }} />
    </div>
  );

  return (
    <div>
      {/* Page label */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.5rem", color: "var(--muted-foreground)", fontSize: "0.8rem" }}>
        <span>Page {pageIndex + 1} of {pageCount}</span>
        <div style={{ display: "flex", gap: "0.5rem" }}>
          {activeTool === "image" && (
            <button onClick={onInsertImage} style={{ background: "none", border: "1px solid var(--border)", borderRadius: "4px", padding: "3px 8px", cursor: "pointer", fontSize: "0.75rem", display: "flex", alignItems: "center", gap: "4px" }}>
              <ImageIcon size={12} /> Insert image here
            </button>
          )}
          {activeTool === "signature" && (
            <button onClick={onInsertSignature} style={{ background: "none", border: "1px solid var(--border)", borderRadius: "4px", padding: "3px 8px", cursor: "pointer", fontSize: "0.75rem", display: "flex", alignItems: "center", gap: "4px" }}>
              <PenLine size={12} /> Add signature here
            </button>
          )}
        </div>
      </div>

      <div style={{ transform: `scale(${zoom / 100})`, transformOrigin: "top center", transition: "transform 0.2s" }}>
        <PDFPageRenderer
          pdfPage={pdfPage}
          pageIndex={pageIndex}
          elements={elements}
          activeTool={activeTool}
          selectedId={selectedId}
          textSettings={textSettings}
          shapeSettings={shapeSettings}
          highlightColor={highlightColor}
          onDimensionsReady={onDimensionsReady}
          onAddElement={onAddElement}
          onUpdateElement={onUpdateElement}
          onDeleteElement={onDeleteElement}
          onSelectElement={onSelectElement}
        />
      </div>
    </div>
  );
}

// ─── Tool options panel ───────────────────────────────────────────────────────
function ToolOptionsPanel({
  activeTool,
  textSettings,
  setTextSettings,
  shapeSettings,
  setShapeSettings,
  highlightColor,
  setHighlightColor,
  selectedElement,
  onUpdateSelected,
}: {
  activeTool: Tool;
  textSettings: TextSettings;
  setTextSettings: (s: TextSettings) => void;
  shapeSettings: ShapeSettings;
  setShapeSettings: (s: ShapeSettings) => void;
  highlightColor: string;
  setHighlightColor: (c: string) => void;
  selectedElement: EditElement | undefined;
  onUpdateSelected: (updates: Partial<EditElement>) => void;
}) {
  const isText = activeTool === "text" || (selectedElement?.type === "text");
  const isShape = ["rect", "circle", "line"].includes(activeTool) || (selectedElement && ["rect", "circle", "line"].includes(selectedElement.type));
  const isHighlight = activeTool === "highlight" || selectedElement?.type === "highlight";

  if (!isText && !isShape && !isHighlight) return null;

  const ts = (selectedElement?.type === "text" ? selectedElement : null) || textSettings;

  return (
    <div
      style={{
        background: "#f8fafc",
        borderBottom: "1px solid var(--border)",
        padding: "0.5rem 1.5rem",
        display: "flex",
        alignItems: "center",
        gap: "1rem",
        flexWrap: "wrap",
        minHeight: "44px",
      }}
    >
      {isText && (
        <>
          <select
            value={ts.fontFamily}
            onChange={(e) => {
              const v = e.target.value as TextSettings["fontFamily"];
              setTextSettings({ ...textSettings, fontFamily: v });
              if (selectedElement?.type === "text") onUpdateSelected({ fontFamily: v });
            }}
            style={{ padding: "3px 6px", border: "1px solid var(--border)", borderRadius: "4px", fontSize: "0.8rem" }}
          >
            {FONTS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>

          <input
            type="number"
            min={6}
            max={72}
            value={ts.fontSize}
            onChange={(e) => {
              const v = parseInt(e.target.value) || 14;
              setTextSettings({ ...textSettings, fontSize: v });
              if (selectedElement?.type === "text") onUpdateSelected({ fontSize: v });
            }}
            style={{ width: "60px", padding: "3px 6px", border: "1px solid var(--border)", borderRadius: "4px", fontSize: "0.8rem" }}
          />

          <input
            type="color"
            value={ts.color}
            onChange={(e) => {
              setTextSettings({ ...textSettings, color: e.target.value });
              if (selectedElement?.type === "text") onUpdateSelected({ color: e.target.value });
            }}
            style={{ width: "28px", height: "26px", border: "1px solid var(--border)", borderRadius: "4px", cursor: "pointer" }}
          />

          {([["bold", <Bold size={13} key="b" />], ["italic", <Italic size={13} key="i" />]] as const).map(([prop, icon]) => (
            <button
              key={prop}
              onClick={() => {
                const v = !ts[prop as "bold" | "italic"];
                setTextSettings({ ...textSettings, [prop]: v });
                if (selectedElement?.type === "text") onUpdateSelected({ [prop]: v });
              }}
              style={{
                padding: "3px 8px",
                border: "1px solid var(--border)",
                borderRadius: "4px",
                background: ts[prop as "bold" | "italic"] ? "#e0f2fe" : "white",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
              }}
            >
              {icon}
            </button>
          ))}
        </>
      )}

      {isShape && (
        <>
          <label style={{ fontSize: "0.75rem", color: "var(--muted-foreground)", display: "flex", alignItems: "center", gap: "4px" }}>
            Stroke
            <input type="color" value={shapeSettings.strokeColor === "transparent" ? "#000000" : shapeSettings.strokeColor}
              onChange={(e) => setShapeSettings({ ...shapeSettings, strokeColor: e.target.value })}
              style={{ width: "26px", height: "24px", border: "1px solid var(--border)", borderRadius: "3px" }} />
          </label>
          <label style={{ fontSize: "0.75rem", color: "var(--muted-foreground)", display: "flex", alignItems: "center", gap: "4px" }}>
            Fill
            <input type="color" value={shapeSettings.fillColor === "transparent" ? "#ffffff" : shapeSettings.fillColor}
              onChange={(e) => setShapeSettings({ ...shapeSettings, fillColor: e.target.value })}
              style={{ width: "26px", height: "24px", border: "1px solid var(--border)", borderRadius: "3px" }} />
            <button onClick={() => setShapeSettings({ ...shapeSettings, fillColor: "transparent" })}
              style={{ fontSize: "0.7rem", border: "1px solid var(--border)", borderRadius: "3px", padding: "1px 5px", cursor: "pointer", background: "white" }}>
              None
            </button>
          </label>
          <label style={{ fontSize: "0.75rem", color: "var(--muted-foreground)", display: "flex", alignItems: "center", gap: "4px" }}>
            Width
            <input type="number" min={1} max={20} value={shapeSettings.strokeWidth}
              onChange={(e) => setShapeSettings({ ...shapeSettings, strokeWidth: parseInt(e.target.value) || 1 })}
              style={{ width: "48px", padding: "2px 4px", border: "1px solid var(--border)", borderRadius: "3px", fontSize: "0.8rem" }} />
          </label>
        </>
      )}

      {isHighlight && (
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <span style={{ fontSize: "0.75rem", color: "var(--muted-foreground)" }}>Color:</span>
          {HIGHLIGHT_COLORS.map((c) => (
            <button
              key={c}
              onClick={() => setHighlightColor(c)}
              style={{
                width: "20px",
                height: "20px",
                background: c,
                borderRadius: "50%",
                border: highlightColor === c ? "2px solid #333" : "2px solid transparent",
                cursor: "pointer",
              }}
            />
          ))}
          <input type="color" value={highlightColor} onChange={(e) => setHighlightColor(e.target.value)}
            style={{ width: "26px", height: "24px", border: "1px solid var(--border)", borderRadius: "3px" }} />
        </div>
      )}
    </div>
  );
}
