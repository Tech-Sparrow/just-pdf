"use client";
import { useState, useCallback } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { LayoutGrid, Download, RefreshCw, Trash2, GripVertical } from "lucide-react";
import { PDFDocument } from "pdf-lib";
import ToolLayout from "@/components/ToolLayout";
import FileDropzone from "@/components/FileDropzone";
import { fileToArrayBuffer, downloadBlob, uint8ArrayToBlob } from "@/lib/utils";

interface PageItem {
  id: string;
  originalIndex: number;
  label: number;
}

function SortablePage({
  item,
  onDelete,
  isSelected,
  onToggle,
}: {
  item: PageItem;
  onDelete: (id: string) => void;
  isSelected: boolean;
  onToggle: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 100 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={{
        ...style,
        borderRadius: "0.5rem",
        border: `2px solid ${isSelected ? "var(--primary)" : "var(--border)"}`,
        background: isSelected ? "#fff5f5" : "white",
        padding: "0.5rem",
        position: "relative",
        boxShadow: isDragging ? "0 8px 24px rgba(0,0,0,0.15)" : isSelected ? "0 0 0 3px rgba(229,62,62,0.15)" : "none",
        cursor: "default",
      }}
    >
      {/* Drag handle */}
      <div
        {...attributes}
        {...listeners}
        style={{
          position: "absolute",
          top: "4px",
          left: "4px",
          color: "var(--muted-foreground)",
          cursor: "grab",
          padding: "2px",
        }}
      >
        <GripVertical size={12} />
      </div>

      {/* Delete */}
      <button
        onClick={() => onDelete(item.id)}
        style={{
          position: "absolute",
          top: "4px",
          right: "4px",
          background: "#fff5f5",
          border: "1px solid #fed7d7",
          borderRadius: "3px",
          padding: "2px",
          cursor: "pointer",
          display: "flex",
          color: "var(--primary)",
        }}
      >
        <Trash2 size={10} />
      </button>

      {/* Page preview */}
      <div
        onClick={() => onToggle(item.id)}
        style={{
          width: "100%",
          aspectRatio: "0.707",
          background: "#f8fafc",
          border: "1px solid var(--border)",
          borderRadius: "3px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          marginTop: "0.25rem",
          cursor: "pointer",
        }}
      >
        <span style={{ fontSize: "0.55rem", color: "var(--muted-foreground)", fontWeight: 500 }}>
          p.{item.originalIndex + 1}
        </span>
      </div>

      <p style={{ fontSize: "0.7rem", textAlign: "center", marginTop: "0.25rem", color: "var(--muted-foreground)" }}>
        {item.label}
      </p>
    </div>
  );
}

export default function OrganizePage() {
  const [files, setFiles] = useState<File[]>([]);
  const [pages, setPages] = useState<PageItem[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [processing, setProcessing] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const file = files[0] || null;

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleFileChange = async (newFiles: File[]) => {
    setFiles(newFiles);
    setDone(false);
    setError("");
    setSelected(new Set());

    if (newFiles[0]) {
      try {
        const buf = await fileToArrayBuffer(newFiles[0]);
        const pdf = await PDFDocument.load(buf);
        const count = pdf.getPageCount();
        setPages(
          Array.from({ length: count }, (_, i) => ({
            id: `page-${i}`,
            originalIndex: i,
            label: i + 1,
          }))
        );
      } catch {
        setError("Could not read the PDF.");
      }
    }
  };

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (over && active.id !== over.id) {
        setPages((prev) => {
          const oldIndex = prev.findIndex((p) => p.id === active.id);
          const newIndex = prev.findIndex((p) => p.id === over.id);
          const moved = arrayMove(prev, oldIndex, newIndex);
          return moved.map((p, i) => ({ ...p, label: i + 1 }));
        });
      }
    },
    []
  );

  const deletePage = (id: string) => {
    setPages((prev) => {
      const filtered = prev.filter((p) => p.id !== id);
      return filtered.map((p, i) => ({ ...p, label: i + 1 }));
    });
    setSelected((prev) => { const next = new Set(prev); next.delete(id); return next; });
  };

  const deleteSelected = () => {
    setPages((prev) => {
      const filtered = prev.filter((p) => !selected.has(p.id));
      return filtered.map((p, i) => ({ ...p, label: i + 1 }));
    });
    setSelected(new Set());
  };

  const togglePage = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const applyOrganize = async () => {
    if (!file || pages.length === 0) return;
    setProcessing(true);
    setError("");
    setDone(false);

    try {
      const buf = await fileToArrayBuffer(file);
      const srcPdf = await PDFDocument.load(buf);
      const newPdf = await PDFDocument.create();

      const indices = pages.map((p) => p.originalIndex);
      const copied = await newPdf.copyPages(srcPdf, indices);
      copied.forEach((p) => newPdf.addPage(p));

      const bytes = await newPdf.save();
      const blob = uint8ArrayToBlob(bytes);
      const baseName = file.name.replace(/\.pdf$/i, "");
      downloadBlob(blob, `${baseName}_organized.pdf`);
      setDone(true);
    } catch (e) {
      setError("Failed to organize PDF.");
      console.error(e);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <ToolLayout
      title="Organize Pages"
      description="Drag and drop to reorder PDF pages, or delete pages you don't need."
      icon={<LayoutGrid size={22} color="var(--primary)" />}
    >
      <FileDropzone files={files} onFilesChange={handleFileChange} />

      {pages.length > 0 && (
        <>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.75rem",
              marginTop: "1.25rem",
              flexWrap: "wrap",
            }}
          >
            <span style={{ fontSize: "0.875rem", color: "var(--muted-foreground)" }}>
              {pages.length} page{pages.length !== 1 ? "s" : ""}
              {selected.size > 0 && ` · ${selected.size} selected`}
            </span>
            {selected.size > 0 && (
              <button
                onClick={deleteSelected}
                style={{
                  padding: "0.375rem 0.75rem",
                  background: "#fff5f5",
                  border: "1px solid #fed7d7",
                  borderRadius: "0.375rem",
                  color: "var(--primary)",
                  fontSize: "0.8rem",
                  fontWeight: 500,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.375rem",
                }}
              >
                <Trash2 size={13} />
                Delete selected
              </button>
            )}
          </div>

          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={pages.map((p) => p.id)} strategy={rectSortingStrategy}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(90px, 1fr))",
                  gap: "0.75rem",
                  marginTop: "1rem",
                }}
              >
                {pages.map((item) => (
                  <SortablePage
                    key={item.id}
                    item={item}
                    onDelete={deletePage}
                    isSelected={selected.has(item.id)}
                    onToggle={togglePage}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </>
      )}

      {error && (
        <div style={{ marginTop: "1rem", padding: "0.75rem 1rem", background: "#fff5f5", border: "1px solid #fed7d7", borderRadius: "0.5rem", color: "#c53030", fontSize: "0.875rem" }}>
          {error}
        </div>
      )}

      {done && (
        <div style={{ marginTop: "1rem", padding: "0.75rem 1rem", background: "#f0fff4", border: "1px solid #9ae6b4", borderRadius: "0.5rem", color: "#276749", fontSize: "0.875rem", fontWeight: 500 }}>
          Organized PDF downloaded successfully!
        </div>
      )}

      <div style={{ display: "flex", gap: "0.75rem", marginTop: "1.5rem" }}>
        <button className="btn-primary" onClick={applyOrganize} disabled={processing || pages.length === 0}>
          {processing ? <><span className="spinner" />Saving...</> : <><Download size={16} />Save & Download</>}
        </button>
        {file && (
          <button className="btn-secondary" onClick={() => { setFiles([]); setDone(false); setError(""); setPages([]); setSelected(new Set()); }}>
            <RefreshCw size={16} />Reset
          </button>
        )}
      </div>
    </ToolLayout>
  );
}
