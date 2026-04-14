"use client";
import Link from "next/link";
import { FileText } from "lucide-react";

export default function Navbar() {
  return (
    <nav
      style={{
        background: "#fff",
        borderBottom: "1px solid var(--border)",
        padding: "0 2rem",
        height: "60px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        position: "sticky",
        top: 0,
        zIndex: 100,
        boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
      }}
    >
      <Link
        href="/"
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.5rem",
          textDecoration: "none",
          color: "var(--foreground)",
        }}
      >
        <div
          style={{
            background: "var(--primary)",
            borderRadius: "8px",
            padding: "6px",
            display: "flex",
          }}
        >
          <FileText size={20} color="white" />
        </div>
        <span style={{ fontWeight: 700, fontSize: "1.25rem", color: "var(--primary)" }}>
          JustPDF
        </span>
      </Link>

      <div style={{ display: "flex", alignItems: "center", gap: "1.25rem" }}>
        <Link href="/" style={{ color: "var(--muted-foreground)", textDecoration: "none", fontSize: "0.875rem", fontWeight: 500 }}>
          All Tools
        </Link>
        <Link href="/tools/edit" style={{ color: "#2563eb", textDecoration: "none", fontSize: "0.875rem", fontWeight: 600, background: "#eff6ff", padding: "4px 10px", borderRadius: "6px" }}>
          Edit PDF
        </Link>
        <Link href="/tools/merge" style={{ color: "var(--muted-foreground)", textDecoration: "none", fontSize: "0.875rem", fontWeight: 500 }}>
          Merge
        </Link>
        <Link href="/tools/split" style={{ color: "var(--muted-foreground)", textDecoration: "none", fontSize: "0.875rem", fontWeight: 500 }}>
          Split
        </Link>
        <Link href="/tools/compress" style={{ color: "var(--muted-foreground)", textDecoration: "none", fontSize: "0.875rem", fontWeight: 500 }}>
          Compress
        </Link>
      </div>
    </nav>
  );
}
