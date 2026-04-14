"use client";
import { useEffect, useRef, useCallback, useState, useMemo } from "react";
import { Trash2, Move } from "lucide-react";
import type {
  EditElement,
  Tool,
  TextSettings,
  ShapeSettings,
  PageDimensions,
} from "@/lib/editor/types";
import { RENDER_SCALE } from "@/lib/editor/types";

interface PDFPageRendererProps {
  pdfPage: unknown; // PDFPageProxy
  pageIndex: number;
  elements: EditElement[];
  activeTool: Tool;
  selectedId: string | null;
  textSettings: TextSettings;
  shapeSettings: ShapeSettings;
  highlightColor: string;
  onDimensionsReady: (dims: PageDimensions) => void;
  onAddElement: (el: EditElement) => void;
  onUpdateElement: (id: string, updates: Partial<EditElement>) => void;
  onDeleteElement: (id: string) => void;
  onSelectElement: (id: string | null) => void;
}

// A single extracted text run (may span multiple raw pdfjs items)
interface TextLine {
  str: string;
  canvasX: number;
  canvasY: number;      // top of the text box in canvas px
  canvasWidth: number;
  canvasHeight: number;
  fontSize: number;     // PDF points – used when creating the edit element
  baselineY: number;    // canvas px – for aligning new text element
  fontName?: string;    // raw pdfjs font name – used to detect family/bold/italic
}

function generateId() {
  return Math.random().toString(36).slice(2, 10);
}

interface DrawState {
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
}

// ─── Raw pdfjs item shape ────────────────────────────────────────────────────
interface RawTextItem {
  str: string;
  transform: number[]; // [a, b, c, d, e, f]
  width: number;
  height: number;
  fontName?: string;
}

// ─── Detect font family / style from a pdfjs fontName string ─────────────────
function detectFontProps(fontName?: string): {
  fontFamily: "Helvetica" | "Times-Roman" | "Courier";
  bold: boolean;
  italic: boolean;
} {
  const f = (fontName ?? "").toLowerCase();
  const isMono   = f.includes("courier") || f.includes("mono") || f.includes("consol");
  const isSerif  = !isMono && (f.includes("times") || f.includes("roman") || f.includes("serif") || f.includes("georgia") || f.includes("palatino") || f.includes("garamond"));
  const bold     = f.includes("bold");
  const italic   = f.includes("italic") || f.includes("oblique");
  return {
    fontFamily: isMono ? "Courier" : isSerif ? "Times-Roman" : "Helvetica",
    bold,
    italic,
  };
}

// ─── Extract & group text items into lines ───────────────────────────────────
function extractTextLines(
  items: RawTextItem[],
  pdfPageHeight: number
): TextLine[] {
  // Process each item into an intermediate shape
  interface Atom {
    str: string;
    canvasX: number;
    baselineY: number; // canvas px (top-down), where baseline sits
    canvasWidth: number;
    fontSize: number;
    fontName?: string;
  }

  const atoms: Atom[] = [];
  for (const item of items) {
    if (!item.str.trim()) continue;
    const t = item.transform;
    // Font size from the scale components of the transform matrix
    const fontSize = Math.sqrt(t[0] * t[0] + t[1] * t[1]);
    if (fontSize < 2) continue; // skip invisible/micro items

    const canvasX = t[4] * RENDER_SCALE;
    // t[5] = baseline Y in PDF user space (0 = bottom).
    // Canvas Y 0 = top, so: canvasY_baseline = (pdfPageHeight - t[5]) * scale
    const baselineY = (pdfPageHeight - t[5]) * RENDER_SCALE;
    const canvasWidth = Math.max(item.width * RENDER_SCALE, 4);

    atoms.push({ str: item.str, canvasX, baselineY, canvasWidth, fontSize, fontName: item.fontName });
  }

  if (atoms.length === 0) return [];

  // Sort top-to-bottom then left-to-right
  atoms.sort((a, b) => {
    const dy = a.baselineY - b.baselineY;
    if (Math.abs(dy) > 2) return dy;
    return a.canvasX - b.canvasX;
  });

  // Group atoms that share the same baseline (within ~2px) into lines
  const groups: Atom[][] = [];
  let cur: Atom[] = [atoms[0]];

  for (let i = 1; i < atoms.length; i++) {
    const prev = cur[cur.length - 1];
    const atom = atoms[i];
    const sameLine = Math.abs(atom.baselineY - prev.baselineY) <= 3;
    // Also check they are reasonably close horizontally (< 4 em-widths gap)
    const gap = atom.canvasX - (prev.canvasX + prev.canvasWidth);
    const maxGap = prev.fontSize * RENDER_SCALE * 4;
    if (sameLine && gap < maxGap) {
      cur.push(atom);
    } else {
      groups.push(cur);
      cur = [atom];
    }
  }
  groups.push(cur);

  // Convert each group to a TextLine
  return groups.map((grp) => {
    const str = grp.map((a) => a.str).join("");
    const fontSize = Math.max(...grp.map((a) => a.fontSize));
    const canvasX = Math.min(...grp.map((a) => a.canvasX));
    const rightEdge = Math.max(...grp.map((a) => a.canvasX + a.canvasWidth));
    const canvasWidth = rightEdge - canvasX;
    const baselineY = grp[0].baselineY; // all same baseline

    // Place the text-box top roughly at the cap-height line (~80% of fontSize)
    const canvasY = baselineY - fontSize * RENDER_SCALE * 0.85;
    const canvasHeight = fontSize * RENDER_SCALE * 1.25;

    // Pick the most common fontName in the group
    const fontName = grp[0].fontName;

    return {
      str,
      canvasX,
      canvasY,
      canvasWidth: Math.max(canvasWidth, 20),
      canvasHeight,
      fontSize,
      baselineY,
      fontName,
    };
  });
}

export default function PDFPageRenderer({
  pdfPage,
  pageIndex,
  elements,
  activeTool,
  selectedId,
  textSettings,
  shapeSettings,
  highlightColor,
  onDimensionsReady,
  onAddElement,
  onUpdateElement,
  onDeleteElement,
  onSelectElement,
}: PDFPageRendererProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const [drawing, setDrawing] = useState<DrawState | null>(null);
  const [textLines, setTextLines] = useState<TextLine[]>([]);
  const [hoveredLineIdx, setHoveredLineIdx] = useState<number | null>(null);
  const resizeState = useRef<{
    id: string;
    startX: number; startY: number;
    origW: number; origH: number;
    /** For images / signatures: lock width:height ratio */
    lockAspect: boolean;
    aspect: number; // origW / origH
  } | null>(null);
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);
  // Store pdfPageHeight so text extraction can use it
  const pdfPageHeightRef = useRef<number>(0);

  // ── Render PDF page ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!pdfPage || !canvasRef.current) return;

    if (renderTaskRef.current) {
      renderTaskRef.current.cancel();
      renderTaskRef.current = null;
    }

    const page = pdfPage as {
      getViewport: (opts: { scale: number }) => { width: number; height: number };
      render: (params: { canvasContext: CanvasRenderingContext2D; viewport: unknown; canvas: HTMLCanvasElement }) => { promise: Promise<void>; cancel: () => void };
      getTextContent: () => Promise<{ items: RawTextItem[] }>;
      view: number[];
    };

    const viewport = page.getViewport({ scale: RENDER_SCALE });
    const canvas = canvasRef.current;
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    setCanvasSize({ width: viewport.width, height: viewport.height });

    const pdfH = page.view[3] - page.view[1];
    pdfPageHeightRef.current = pdfH;

    const ctx = canvas.getContext("2d")!;
    const task = page.render({ canvasContext: ctx, viewport, canvas });
    renderTaskRef.current = task;

    task.promise
      .then(async () => {
        renderTaskRef.current = null;
        onDimensionsReady({
          renderedWidth: viewport.width,
          renderedHeight: viewport.height,
          pdfWidth: page.view[2] - page.view[0],
          pdfHeight: pdfH,
        });
        // Extract text content for in-place editing
        try {
          const content = await page.getTextContent();
          const lines = extractTextLines(content.items, pdfH);
          setTextLines(lines);
        } catch {
          // Text extraction is best-effort; some PDFs may fail
        }
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name !== "RenderingCancelledException") {
          console.error("PDF render error:", err);
        }
      });

    return () => {
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
    };
  }, [pdfPage, onDimensionsReady]);

  // ── Coordinate helper ────────────────────────────────────────────────────
  const getRelativePos = (e: React.PointerEvent): { x: number; y: number } => {
    const overlay = overlayRef.current;
    if (!overlay) return { x: 0, y: 0 };
    const rect = overlay.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(e.clientX - rect.left, canvasSize.width)),
      y: Math.max(0, Math.min(e.clientY - rect.top, canvasSize.height)),
    };
  };

  // Hit-test: find the text line at canvas coords (x, y)
  const hitTextLine = useCallback(
    (x: number, y: number): TextLine | null => {
      // Expand hit area slightly for usability
      return (
        textLines.find(
          (line) =>
            x >= line.canvasX - 4 &&
            x <= line.canvasX + line.canvasWidth + 4 &&
            y >= line.canvasY - 4 &&
            y <= line.canvasY + line.canvasHeight + 4
        ) ?? null
      );
    },
    [textLines]
  );

  // ── Overlay pointer events ───────────────────────────────────────────────
  const handleOverlayPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (activeTool === "select") {
        onSelectElement(null);
        return;
      }
      const { x, y } = getRelativePos(e);

      if (activeTool === "text") {
        // ── In-place edit: check if clicking on existing text ──────────────
        const hit = hitTextLine(x, y);

        if (hit) {
          // In-place edit: place a single text element over the original.
          // We do NOT add a separate whiteout here — instead we record the
          // original bounds in `replaceOriginal` so applyChanges can white-out
          // the area at render time.
          // Font family / bold / italic are detected from the pdfjs fontName so
          // the replacement text matches the original as closely as possible.
          const tid = generateId();
          const roX = hit.canvasX - 2;
          const roY = hit.canvasY - 2;
          const detected = detectFontProps(hit.fontName);
          onAddElement({
            id: tid,
            type: "text",
            pageIndex,
            x: roX,
            y: roY,
            width: Math.max(hit.canvasWidth + 40, 120),
            height: hit.canvasHeight + 6,
            content: hit.str,
            fontSize: hit.fontSize,
            fontFamily: detected.fontFamily,
            color: textSettings.color,   // keep user's chosen color (usually black)
            bold: detected.bold,
            italic: detected.italic,
            replaceOriginal: {
              x: roX,
              y: roY,
              width: hit.canvasWidth + 4,
              height: hit.canvasHeight + 4,
            },
          });
          onSelectElement(tid);
        } else {
          // ── New text box on empty area ───────────────────────────────────
          const id = generateId();
          onAddElement({
            id,
            type: "text",
            pageIndex,
            x: x - 2,
            y: y - 2,
            width: 220,
            height: textSettings.fontSize * RENDER_SCALE * 1.6,
            content: "",
            fontSize: textSettings.fontSize,
            fontFamily: textSettings.fontFamily,
            color: textSettings.color,
            bold: textSettings.bold,
            italic: textSettings.italic,
          });
          onSelectElement(id);
        }
        return;
      }

      // ── Draw tools ───────────────────────────────────────────────────────
      if (["whiteout", "highlight", "rect", "circle", "line"].includes(activeTool)) {
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrawing({ startX: x, startY: y, currentX: x, currentY: y });
      }
    },
    [activeTool, pageIndex, textSettings, hitTextLine, onAddElement, onSelectElement, canvasSize] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const handleOverlayPointerMove = useCallback(
    (e: React.PointerEvent) => {
      const { x, y } = getRelativePos(e);

      // Update hover state for text hit areas
      if (activeTool === "text") {
        const idx = textLines.findIndex(
          (line) =>
            x >= line.canvasX - 4 &&
            x <= line.canvasX + line.canvasWidth + 4 &&
            y >= line.canvasY - 4 &&
            y <= line.canvasY + line.canvasHeight + 4
        );
        setHoveredLineIdx(idx === -1 ? null : idx);
      } else {
        if (hoveredLineIdx !== null) setHoveredLineIdx(null);
      }

      if (drawing) {
        setDrawing((d) => (d ? { ...d, currentX: x, currentY: y } : null));
      }
    },
    [drawing, activeTool, textLines, hoveredLineIdx] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const handleOverlayPointerUp = useCallback(() => {
    if (!drawing) return;
    const x = Math.min(drawing.startX, drawing.currentX);
    const y = Math.min(drawing.startY, drawing.currentY);
    const w = Math.abs(drawing.currentX - drawing.startX);
    const h = Math.abs(drawing.currentY - drawing.startY);

    if (w < 5 && h < 5) { setDrawing(null); return; }

    const id = generateId();
    const base = { id, pageIndex, x, y, width: w, height: Math.max(h, 4) };

    let el: EditElement | null = null;
    if (activeTool === "whiteout") {
      el = { ...base, type: "whiteout" };
    } else if (activeTool === "highlight") {
      el = { ...base, type: "highlight", color: highlightColor };
    } else if (activeTool === "rect") {
      el = { ...base, type: "rect", strokeColor: shapeSettings.strokeColor, fillColor: shapeSettings.fillColor, strokeWidth: shapeSettings.strokeWidth };
    } else if (activeTool === "circle") {
      el = { ...base, type: "circle", strokeColor: shapeSettings.strokeColor, fillColor: shapeSettings.fillColor, strokeWidth: shapeSettings.strokeWidth };
    } else if (activeTool === "line") {
      el = { ...base, type: "line", height: 4, strokeColor: shapeSettings.strokeColor, strokeWidth: shapeSettings.strokeWidth };
    }

    if (el) { onAddElement(el); onSelectElement(id); }
    setDrawing(null);
  }, [drawing, activeTool, pageIndex, highlightColor, shapeSettings, onAddElement, onSelectElement]);

  // ── Element body click → only select (drag is via the move handle) ──────
  const handleElementPointerDown = useCallback(
    (e: React.PointerEvent, id: string) => {
      e.stopPropagation(); // prevent overlay from creating a new element
      onSelectElement(id);
      // Intentionally do NOT start a drag here — pointer capture is never set
      // from the body, so the page scroll container remains free to scroll.
      // Dragging is handled exclusively by the move-handle button in ElementOverlay.
    },
    [onSelectElement]
  );

  // ── Resize element ────────────────────────────────────────────────────────
  const handleResizePointerDown = useCallback(
    (e: React.PointerEvent, id: string) => {
      e.stopPropagation();
      const el = elements.find((el) => el.id === id);
      if (!el) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      const lockAspect = el.type === "image" || el.type === "signature";
      resizeState.current = {
        id,
        startX: e.clientX, startY: e.clientY,
        origW: el.width, origH: el.height,
        lockAspect,
        aspect: el.width / Math.max(el.height, 1),
      };
    },
    [elements]
  );

  const handleResizePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!resizeState.current) return;
      const { id, origW, origH, lockAspect, aspect } = resizeState.current;
      const dx = e.clientX - resizeState.current.startX;
      const dy = e.clientY - resizeState.current.startY;

      if (lockAspect) {
        // Scale proportionally using whichever axis moved more
        const delta = Math.abs(dx) >= Math.abs(dy) ? dx : dy;
        const newW = Math.max(30, origW + delta);
        const newH = Math.max(30, newW / aspect);
        onUpdateElement(id, { width: newW, height: newH });
      } else {
        onUpdateElement(id, {
          width: Math.max(20, origW + dx),
          height: Math.max(16, origH + dy),
        });
      }
    },
    [onUpdateElement]
  );

  const handleResizePointerUp = useCallback(() => {
    resizeState.current = null;
  }, []);

  const drawCursor = useMemo(() => ({
    select: "default",
    text: "text",
    image: "default",
    signature: "default",
    whiteout: "crosshair",
    highlight: "crosshair",
    rect: "crosshair",
    circle: "crosshair",
    line: "crosshair",
  }[activeTool] ?? "default"), [activeTool]);

  return (
    <div
      style={{
        position: "relative",
        display: "inline-block",
        boxShadow: "0 2px 16px rgba(0,0,0,0.15)",
        background: "white",
        lineHeight: 0,
      }}
    >
      <canvas ref={canvasRef} style={{ display: "block" }} />

      {/* Interactive overlay */}
      <div
        ref={overlayRef}
        style={{ position: "absolute", inset: 0, cursor: drawCursor }}
        onPointerDown={handleOverlayPointerDown}
        onPointerMove={handleOverlayPointerMove}
        onPointerUp={handleOverlayPointerUp}
        onPointerLeave={() => setHoveredLineIdx(null)}
      >
        {/* ── Text line hit areas (visible when text tool active) ── */}
        {activeTool === "text" &&
          textLines.map((line, idx) => (
            <div
              key={idx}
              title={`Edit: "${line.str.slice(0, 40)}${line.str.length > 40 ? "…" : ""}"`}
              style={{
                position: "absolute",
                left: line.canvasX - 2,
                top: line.canvasY - 2,
                width: line.canvasWidth + 4,
                height: line.canvasHeight + 4,
                borderRadius: "2px",
                boxSizing: "border-box",
                pointerEvents: "none",
                transition: "background 0.1s, border-color 0.1s",
                background:
                  hoveredLineIdx === idx
                    ? "rgba(59,130,246,0.12)"
                    : "transparent",
                border:
                  hoveredLineIdx === idx
                    ? "1.5px solid rgba(59,130,246,0.6)"
                    : "1px dashed rgba(59,130,246,0.25)",
              }}
            />
          ))}

        {/* ── Existing edit elements ── */}
        {elements.map((el) => (
          <ElementOverlay
            key={el.id}
            element={el}
            isSelected={selectedId === el.id}
            renderScale={RENDER_SCALE}
            onPointerDown={(e) => handleElementPointerDown(e, el.id)}
            onResizeDown={(e) => handleResizePointerDown(e, el.id)}
            onResizeMove={handleResizePointerMove}
            onResizeUp={handleResizePointerUp}
            onDelete={() => { onDeleteElement(el.id); onSelectElement(null); }}
            onUpdate={(updates) => onUpdateElement(el.id, updates)}
            onDeselect={() => onSelectElement(null)}
          />
        ))}

        {/* ── Live draw preview ── */}
        {drawing && (
          <DrawPreview
            activeTool={activeTool}
            drawing={drawing}
            highlightColor={highlightColor}
            shapeSettings={shapeSettings}
          />
        )}
      </div>
    </div>
  );
}

// ─── Single edit element overlay ────────────────────────────────────────────
interface ElementOverlayProps {
  element: EditElement;
  isSelected: boolean;
  renderScale: number;
  onPointerDown: (e: React.PointerEvent) => void;
  onResizeDown: (e: React.PointerEvent) => void;
  onResizeMove: (e: React.PointerEvent) => void;
  onResizeUp: (e: React.PointerEvent) => void;
  onDelete: () => void;
  onUpdate: (updates: Partial<EditElement>) => void;
  /** Called when the user finishes editing (clicks / tabs away) */
  onDeselect: () => void;
}

function ElementOverlay({
  element: el,
  isSelected,
  renderScale,
  onPointerDown,
  onResizeDown,
  onResizeMove,
  onResizeUp,
  onDelete,
  onUpdate,
  onDeselect,
}: ElementOverlayProps) {
  const textareaRef  = useRef<HTMLTextAreaElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  // Keep a stable ref to onDeselect so the document listener never becomes stale
  const onDeselectRef = useRef(onDeselect);
  useEffect(() => { onDeselectRef.current = onDeselect; });

  // ── Move handle drag (smooth: CSS transform during drag, commit on drop) ──
  const moveHandleState = useRef<{
    startX: number; startY: number; origX: number; origY: number;
  } | null>(null);

  const handleMovePointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    moveHandleState.current = {
      startX: e.clientX, startY: e.clientY,
      origX: el.x, origY: el.y,
    };
    if (containerRef.current) {
      containerRef.current.style.willChange = "transform";
      containerRef.current.style.transition = "none";
    }
  };

  const handleMovePointerMove = (e: React.PointerEvent) => {
    if (!moveHandleState.current || !containerRef.current) return;
    const dx = e.clientX - moveHandleState.current.startX;
    const dy = e.clientY - moveHandleState.current.startY;
    // Move element via CSS transform — zero React re-renders during drag
    containerRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
  };

  const handleMovePointerUp = (e: React.PointerEvent) => {
    if (!moveHandleState.current || !containerRef.current) return;
    const dx = e.clientX - moveHandleState.current.startX;
    const dy = e.clientY - moveHandleState.current.startY;
    // Reset visual transform before committing to React state
    containerRef.current.style.transform = "";
    containerRef.current.style.willChange = "auto";
    // Commit final position
    onUpdate({
      x: Math.max(0, moveHandleState.current.origX + dx),
      y: Math.max(0, moveHandleState.current.origY + dy),
    } as Partial<EditElement>);
    moveHandleState.current = null;
  };

  // Auto-focus the textarea whenever this element becomes selected
  useEffect(() => {
    if (isSelected && el.type === "text" && textareaRef.current) {
      textareaRef.current.focus();
      const len = textareaRef.current.value.length;
      textareaRef.current.setSelectionRange(len, len);
    }
  }, [isSelected, el.type]);

  // Deselect when user clicks outside this element (including toolbar).
  // Uses capture phase so it fires before any stopPropagation in children,
  // and avoids the onBlur race condition entirely.
  useEffect(() => {
    if (!isSelected) return;
    const handle = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onDeselectRef.current();
      }
    };
    document.addEventListener("pointerdown", handle, true);
    return () => document.removeEventListener("pointerdown", handle, true);
  }, [isSelected]);

  const borderColor = isSelected ? "#3b82f6" : "transparent";

  // Shared font style used by both the editable textarea and the settled div
  const fontFamily =
    el.type === "text"
      ? el.fontFamily === "Courier"
        ? "Courier New, monospace"
        : el.fontFamily === "Times-Roman"
        ? "Times New Roman, serif"
        : "Helvetica Neue, Helvetica, Arial, sans-serif"
      : "inherit";

  const sharedTextStyle: React.CSSProperties =
    el.type === "text"
      ? {
          fontSize: `${el.fontSize * renderScale}px`,
          fontFamily,
          color: el.color,
          fontWeight: el.bold ? "bold" : "normal",
          fontStyle: el.italic ? "italic" : "normal",
          lineHeight: 1.4,
          padding: "1px 2px",
          boxSizing: "border-box",
        }
      : {};

  return (
    <div
      ref={containerRef}
      style={{
        position: "absolute",
        left: el.x,
        top: el.y,
        width: el.width,
        height: el.height,
        border: `2px solid ${borderColor}`,
        borderRadius: "2px",
        // Text cursor when editing; move cursor otherwise
        cursor: isSelected && el.type === "text" ? "text" : "move",
        userSelect: "none",
        boxSizing: "border-box",
      }}
      onPointerDown={onPointerDown}
    >
      {/* ── Content ─────────────────────────────────────────────────────── */}
      {el.type === "whiteout" && (
        <div style={{ width: "100%", height: "100%", background: "white" }} />
      )}

      {el.type === "highlight" && (
        <div style={{ width: "100%", height: "100%", background: el.color, opacity: 0.4 }} />
      )}

      {el.type === "rect" && (
        <div style={{
          width: "100%", height: "100%",
          background: el.fillColor === "transparent" ? "transparent" : el.fillColor,
          border: el.strokeColor === "transparent" ? "none" : `${el.strokeWidth}px solid ${el.strokeColor}`,
          boxSizing: "border-box",
        }} />
      )}

      {el.type === "circle" && (
        <div style={{
          width: "100%", height: "100%",
          background: el.fillColor === "transparent" ? "transparent" : el.fillColor,
          border: el.strokeColor === "transparent" ? "none" : `${el.strokeWidth}px solid ${el.strokeColor}`,
          borderRadius: "50%", boxSizing: "border-box",
        }} />
      )}

      {el.type === "line" && (
        <div style={{
          width: "100%", height: el.strokeWidth,
          background: el.strokeColor,
          position: "absolute", top: "50%", transform: "translateY(-50%)",
        }} />
      )}

      {(el.type === "image" || el.type === "signature") && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={el.src}
          alt=""
          style={{
            display: "block",
            width: "100%",
            height: "100%",
            // "fill" matches the PDF output exactly (image drawn at el.width × el.height).
            // Aspect ratio is preserved by the proportional resize lock, so no distortion.
            objectFit: "fill",
            // High-quality downscaling — avoids blurry appearance when element
            // is smaller than the source image's natural resolution.
            imageRendering: "auto",
          }}
        />
      )}

      {el.type === "text" && (
        <>
          {/*
           * Tight white mask — covers ONLY the original text bounds so it
           * doesn't disturb adjacent lines.  Always rendered (editing or not)
           * so the original PDF text stays hidden once an element is placed.
           */}
          {el.replaceOriginal && (
            <div
              style={{
                position: "absolute",
                left: el.replaceOriginal.x - el.x,
                top:  el.replaceOriginal.y - el.y,
                width:  el.replaceOriginal.width,
                height: el.replaceOriginal.height,
                background: "white",
                pointerEvents: "none",
              }}
            />
          )}

          {isSelected ? (
            /*
             * EDITING MODE — controlled textarea, fully transparent so the
             * white mask above is the only thing covering the original text.
             * The textarea sits above the mask via z-index so text is visible.
             */
            <textarea
              ref={textareaRef}
              value={el.content}
              onChange={(e) => onUpdate({ content: e.target.value } as Partial<EditElement>)}
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              style={{
                ...sharedTextStyle,
                display: "block",
                position: "relative",
                zIndex: 1,
                width: "100%",
                height: "100%",
                border: "none",
                outline: "none",
                resize: "none",
                overflow: "hidden",
                background: "transparent",
                cursor: "text",
              }}
            />
          ) : (
            /*
             * SETTLED MODE — plain div matching the textarea's exact styling.
             * Looks like the text is embedded in the PDF; no editing chrome.
             */
            <div
              style={{
                ...sharedTextStyle,
                position: "relative",
                zIndex: 1,
                width: "100%",
                height: "100%",
                overflow: "hidden",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                pointerEvents: "none",
              }}
            >
              {el.content}
            </div>
          )}
        </>
      )}

      {/* ── Controls when selected ───────────────────────────────────────── */}
      {isSelected && (
        <>
          {/* Rich formatting toolbar for text elements */}
          {el.type === "text" && (
            <TextToolbar el={el} onUpdate={onUpdate} onDelete={onDelete} />
          )}

          {/* Move + Delete buttons for all elements */}
          <div
            style={{
              position: "absolute",
              top: "-32px",
              left: el.type === "text" ? undefined : "50%",
              right: el.type === "text" ? "28px" : undefined,
              transform: el.type === "text" ? undefined : "translateX(-50%)",
              display: "flex",
              gap: "4px",
              zIndex: 210,
            }}
          >
            {/* Move handle — drag this to reposition the element */}
            <div
              title="Drag to move"
              onPointerDown={handleMovePointerDown}
              onPointerMove={handleMovePointerMove}
              onPointerUp={handleMovePointerUp}
              style={{
                background: "#3b82f6",
                border: "none",
                borderRadius: "4px",
                width: "24px",
                height: "24px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "grab",
                color: "white",
                zIndex: 10,
                touchAction: "none",
              }}
            >
              <Move size={12} />
            </div>

            {/* Delete */}
            <div
              title="Delete"
              onPointerDown={(e) => { e.stopPropagation(); onDelete(); }}
              style={{
                background: "#ef4444",
                border: "none",
                borderRadius: "4px",
                width: "24px",
                height: "24px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                color: "white",
                zIndex: 10,
              }}
            >
              <Trash2 size={12} />
            </div>
          </div>

          {/* Resize handle */}
          <div
            onPointerDown={(e) => { e.stopPropagation(); onResizeDown(e); }}
            onPointerMove={onResizeMove}
            onPointerUp={onResizeUp}
            style={{
              position: "absolute", bottom: "-6px", right: "-6px",
              width: "12px", height: "12px",
              background: "#3b82f6", borderRadius: "2px",
              cursor: "se-resize", zIndex: 10,
              touchAction: "none",
            }}
          />
        </>
      )}
    </div>
  );
}

// ─── Floating rich-text toolbar ─────────────────────────────────────────────
const PRESET_COLORS = [
  "#000000", "#374151", "#ef4444", "#f97316",
  "#eab308", "#22c55e", "#3b82f6", "#8b5cf6", "#ffffff",
];

const FONT_OPTIONS: { value: "Helvetica" | "Times-Roman" | "Courier"; label: string; css: string }[] = [
  { value: "Helvetica",   label: "Helvetica",        css: "Helvetica Neue, Helvetica, Arial, sans-serif" },
  { value: "Times-Roman", label: "Times New Roman",  css: "Times New Roman, Times, serif" },
  { value: "Courier",     label: "Courier",           css: "Courier New, Courier, monospace" },
];

import type { TextElement } from "@/lib/editor/types";

function TextToolbar({
  el,
  onUpdate,
  onDelete,
}: {
  el: TextElement;
  onUpdate: (u: Partial<EditElement>) => void;
  onDelete: () => void;
}) {
  const [fontMenuOpen, setFontMenuOpen] = useState(false);

  /* Every interactive element uses onMouseDown e.preventDefault() so the
     textarea never loses focus (and never triggers blur-deselect). */
  const prevent = (e: React.MouseEvent) => e.preventDefault();

  const tbBtn = (
    content: React.ReactNode,
    action: () => void,
    opts?: { active?: boolean; title?: string; danger?: boolean; minW?: number }
  ) => (
    <button
      title={opts?.title}
      onMouseDown={(e) => { prevent(e); action(); }}
      style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        minWidth: opts?.minW ?? 28, height: 28,
        padding: "0 5px",
        border: "none", borderRadius: 5,
        background: opts?.active ? "rgba(59,130,246,0.15)" : "transparent",
        color: opts?.danger ? "#ef4444" : opts?.active ? "#2563eb" : "#1e293b",
        fontWeight: opts?.active ? 700 : 500,
        fontSize: 13,
        cursor: "pointer",
      }}
    >
      {content}
    </button>
  );

  const sep = () => (
    <div style={{ width: 1, height: 20, background: "rgba(0,0,0,0.1)", margin: "0 2px", flexShrink: 0 }} />
  );

  const currentFont = FONT_OPTIONS.find((f) => f.value === el.fontFamily) ?? FONT_OPTIONS[0];

  return (
    <div
      // Stop propagation so toolbar clicks don't bubble to the element
      // container and accidentally start a drag.
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        position: "absolute",
        bottom: "calc(100% + 10px)",
        left: "50%",
        transform: "translateX(-50%)",
        display: "flex", alignItems: "center", gap: 1,
        background: "white",
        border: "1px solid rgba(0,0,0,0.13)",
        borderRadius: 10,
        padding: "3px 6px",
        boxShadow: "0 4px 20px rgba(0,0,0,0.18)",
        zIndex: 200,
        whiteSpace: "nowrap",
        userSelect: "none",
      }}
    >
      {/* Bold */}
      {tbBtn(<b style={{ fontFamily: "Georgia, serif", fontSize: 14 }}>B</b>,
        () => onUpdate({ bold: !el.bold } as Partial<EditElement>),
        { active: el.bold, title: "Bold" })}

      {/* Italic */}
      {tbBtn(<i style={{ fontFamily: "Georgia, serif", fontSize: 14 }}>I</i>,
        () => onUpdate({ italic: !el.italic } as Partial<EditElement>),
        { active: el.italic, title: "Italic" })}

      {sep()}

      {/* Font size – */}
      {tbBtn(<span style={{ fontSize: 12, fontWeight: 700, letterSpacing: "-1px" }}>A−</span>,
        () => onUpdate({ fontSize: Math.max(6, el.fontSize - 1) } as Partial<EditElement>),
        { title: "Decrease size" })}

      {/* Size display */}
      <span style={{
        fontSize: 12, color: "#475569", minWidth: 24, textAlign: "center",
        display: "inline-block", lineHeight: "28px",
      }}>
        {Math.round(el.fontSize)}
      </span>

      {/* Font size + */}
      {tbBtn(<span style={{ fontSize: 12, fontWeight: 700 }}>A+</span>,
        () => onUpdate({ fontSize: Math.min(96, el.fontSize + 1) } as Partial<EditElement>),
        { title: "Increase size" })}

      {sep()}

      {/* Font family picker */}
      <div style={{ position: "relative" }}>
        <button
          title="Font family"
          onMouseDown={(e) => { prevent(e); setFontMenuOpen((v) => !v); }}
          style={{
            display: "flex", alignItems: "center", gap: 4,
            height: 28, padding: "0 8px",
            border: "none", borderRadius: 5, background: "transparent",
            color: "#1e293b", fontSize: 12, cursor: "pointer",
            fontFamily: currentFont.css,
          }}
        >
          Aa
          <svg width="8" height="5" viewBox="0 0 8 5" fill="none" style={{ opacity: 0.45 }}>
            <path d="M1 1l3 3 3-3" stroke="#1e293b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>

        {fontMenuOpen && (
          <div
            style={{
              position: "absolute",
              top: "calc(100% + 6px)",
              left: "50%",
              transform: "translateX(-50%)",
              background: "white",
              border: "1px solid rgba(0,0,0,0.12)",
              borderRadius: 8,
              boxShadow: "0 8px 24px rgba(0,0,0,0.15)",
              zIndex: 300,
              minWidth: 160,
              overflow: "hidden",
            }}
          >
            {FONT_OPTIONS.map((f) => (
              <button
                key={f.value}
                onMouseDown={(e) => {
                  prevent(e);
                  onUpdate({ fontFamily: f.value } as Partial<EditElement>);
                  setFontMenuOpen(false);
                }}
                style={{
                  display: "block", width: "100%",
                  padding: "9px 14px",
                  border: "none",
                  background: el.fontFamily === f.value ? "rgba(59,130,246,0.08)" : "transparent",
                  color: "#1e293b", textAlign: "left", cursor: "pointer",
                  fontSize: 13, fontFamily: f.css,
                  fontWeight: el.fontFamily === f.value ? 600 : 400,
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {sep()}

      {/* Color swatches */}
      <div style={{ display: "flex", alignItems: "center", gap: 3, padding: "0 2px" }}>
        {PRESET_COLORS.map((c) => (
          <div
            key={c}
            title={c}
            onMouseDown={(e) => {
              prevent(e);
              onUpdate({ color: c } as Partial<EditElement>);
            }}
            style={{
              width: 16, height: 16, borderRadius: "50%",
              background: c,
              border: el.color === c
                ? "2px solid #3b82f6"
                : c === "#ffffff"
                ? "1.5px solid rgba(0,0,0,0.2)"
                : "1.5px solid transparent",
              cursor: "pointer",
              flexShrink: 0,
              transition: "transform 0.1s",
              boxSizing: "border-box",
            }}
          />
        ))}
      </div>

      {sep()}

      {/* Delete */}
      {tbBtn(<Trash2 size={13} />, onDelete, { danger: true, title: "Delete element" })}
    </div>
  );
}

// ─── Live draw preview ───────────────────────────────────────────────────────
function DrawPreview({
  activeTool,
  drawing,
  highlightColor,
  shapeSettings,
}: {
  activeTool: Tool;
  drawing: DrawState;
  highlightColor: string;
  shapeSettings: ShapeSettings;
}) {
  const x = Math.min(drawing.startX, drawing.currentX);
  const y = Math.min(drawing.startY, drawing.currentY);
  const w = Math.abs(drawing.currentX - drawing.startX);
  const h = Math.abs(drawing.currentY - drawing.startY);

  const base: React.CSSProperties = {
    position: "absolute", left: x, top: y,
    width: w, height: h, pointerEvents: "none",
  };

  if (activeTool === "whiteout")
    return <div style={{ ...base, background: "white", border: "2px dashed #3b82f6" }} />;
  if (activeTool === "highlight")
    return <div style={{ ...base, background: highlightColor, opacity: 0.4, border: "1px dashed #888" }} />;
  if (activeTool === "rect")
    return (
      <div style={{
        ...base,
        background: shapeSettings.fillColor === "transparent" ? "transparent" : shapeSettings.fillColor,
        border: `${shapeSettings.strokeWidth}px solid ${shapeSettings.strokeColor}`,
        boxSizing: "border-box",
      }} />
    );
  if (activeTool === "circle")
    return (
      <div style={{
        ...base,
        background: shapeSettings.fillColor === "transparent" ? "transparent" : shapeSettings.fillColor,
        border: `${shapeSettings.strokeWidth}px solid ${shapeSettings.strokeColor}`,
        borderRadius: "50%", boxSizing: "border-box",
      }} />
    );
  if (activeTool === "line")
    return (
      <div style={{
        ...base, height: shapeSettings.strokeWidth,
        background: shapeSettings.strokeColor, top: drawing.startY,
      }} />
    );
  return null;
}
