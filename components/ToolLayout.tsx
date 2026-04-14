"use client";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import Navbar from "./Navbar";

interface ToolLayoutProps {
  title: string;
  description: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}

export default function ToolLayout({ title, description, icon, children }: ToolLayoutProps) {
  return (
    <div style={{ minHeight: "100vh", background: "var(--muted)", display: "flex", flexDirection: "column" }}>
      <Navbar />
      <div style={{ maxWidth: "860px", margin: "0 auto", width: "100%", padding: "2rem 1rem", flex: 1 }}>
        <Link
          href="/"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "0.375rem",
            color: "var(--muted-foreground)",
            textDecoration: "none",
            fontSize: "0.875rem",
            marginBottom: "1.5rem",
          }}
        >
          <ChevronLeft size={16} />
          All Tools
        </Link>

        <div
          style={{
            background: "white",
            borderRadius: "1rem",
            padding: "2rem",
            border: "1px solid var(--border)",
            boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "1rem", marginBottom: "0.5rem" }}>
            <div
              style={{
                width: "44px",
                height: "44px",
                background: "#fff5f5",
                borderRadius: "10px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              {icon}
            </div>
            <div>
              <h1 style={{ fontWeight: 700, fontSize: "1.5rem", color: "var(--foreground)" }}>{title}</h1>
              <p style={{ color: "var(--muted-foreground)", fontSize: "0.9rem" }}>{description}</p>
            </div>
          </div>

          <hr style={{ border: "none", borderTop: "1px solid var(--border)", margin: "1.5rem 0" }} />

          {children}
        </div>
      </div>
    </div>
  );
}
