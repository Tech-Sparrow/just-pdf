import Link from "next/link";
import {
  Layers,
  Scissors,
  Archive,
  RotateCw,
  LayoutGrid,
  Stamp,
  FileText,
  ArrowRight,
  FileEdit,
} from "lucide-react";
import Navbar from "@/components/Navbar";

const tools = [
  {
    href: "/tools/edit",
    icon: FileEdit,
    title: "Edit PDF",
    description: "Add text, images, signatures, shapes, whiteout — full visual editor.",
    color: "#2563eb",
    bg: "#eff6ff",
    featured: true,
  },
  {
    href: "/tools/merge",
    icon: Layers,
    title: "Merge PDFs",
    description: "Combine multiple PDF files into one document in any order.",
    color: "#4f46e5",
    bg: "#eef2ff",
  },
  {
    href: "/tools/split",
    icon: Scissors,
    title: "Split PDF",
    description: "Split by page range, every N pages, or extract specific pages.",
    color: "#0891b2",
    bg: "#ecfeff",
  },
  {
    href: "/tools/compress",
    icon: Archive,
    title: "Compress PDF",
    description: "Reduce PDF file size while keeping acceptable quality.",
    color: "#16a34a",
    bg: "#f0fdf4",
  },
  {
    href: "/tools/rotate",
    icon: RotateCw,
    title: "Rotate Pages",
    description: "Rotate individual or all pages by 90°, 180°, or 270°.",
    color: "#d97706",
    bg: "#fffbeb",
  },
  {
    href: "/tools/organize",
    icon: LayoutGrid,
    title: "Organize Pages",
    description: "Reorder pages by drag & drop, or delete unwanted pages.",
    color: "#7c3aed",
    bg: "#f5f3ff",
  },
  {
    href: "/tools/watermark",
    icon: Stamp,
    title: "Add Watermark",
    description: "Stamp text watermarks with custom position, size, and opacity.",
    color: "#e53e3e",
    bg: "#fff5f5",
  },
] as const;

export default function HomePage() {
  return (
    <div style={{ minHeight: "100vh", background: "var(--muted)", display: "flex", flexDirection: "column" }}>
      <Navbar />

      {/* Hero */}
      <section
        style={{
          background: "white",
          borderBottom: "1px solid var(--border)",
          padding: "4rem 1rem",
          textAlign: "center",
        }}
      >
        <div style={{ maxWidth: "640px", margin: "0 auto" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.5rem",
              background: "#fff5f5",
              border: "1px solid #fed7d7",
              borderRadius: "2rem",
              padding: "0.375rem 1rem",
              marginBottom: "1.5rem",
              fontSize: "0.8rem",
              fontWeight: 600,
              color: "var(--primary)",
            }}
          >
            <FileText size={14} />
            Free PDF Tools — No sign-up required
          </div>
          <h1
            style={{
              fontSize: "clamp(2rem, 5vw, 3rem)",
              fontWeight: 800,
              lineHeight: 1.15,
              color: "var(--foreground)",
              marginBottom: "1rem",
            }}
          >
            Edit PDFs the{" "}
            <span style={{ color: "var(--primary)" }}>easy way</span>
          </h1>
          <p
            style={{
              fontSize: "1.1rem",
              color: "var(--muted-foreground)",
              lineHeight: 1.6,
              marginBottom: "2rem",
            }}
          >
            Merge, split, compress, rotate, and organize your PDFs — all in your browser.
            No uploads to servers. Your files stay on your device.
          </p>
          <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap" }}>
            <Link href="/tools/merge" className="btn-primary" style={{ textDecoration: "none" }}>
              Start with Merge
              <ArrowRight size={16} />
            </Link>
            <a href="#tools" className="btn-secondary" style={{ textDecoration: "none" }}>
              See all tools
            </a>
          </div>
        </div>
      </section>

      {/* Features bar */}
      <div
        style={{
          background: "#fff5f5",
          borderBottom: "1px solid #fed7d7",
          padding: "0.75rem 2rem",
          display: "flex",
          justifyContent: "center",
          gap: "2.5rem",
          flexWrap: "wrap",
        }}
      >
        {["100% Free", "Works in your browser", "No file size limit", "No sign-up needed"].map((feat) => (
          <span key={feat} style={{ fontSize: "0.8rem", fontWeight: 600, color: "var(--primary)", display: "flex", alignItems: "center", gap: "0.375rem" }}>
            ✓ {feat}
          </span>
        ))}
      </div>

      {/* Tools grid */}
      <section id="tools" style={{ padding: "3rem 1rem", maxWidth: "1100px", margin: "0 auto", width: "100%" }}>
        <h2 style={{ fontSize: "1.5rem", fontWeight: 700, textAlign: "center", marginBottom: "2rem", color: "var(--foreground)" }}>
          All PDF Tools
        </h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "1.25rem" }}>
          {tools.map((tool) => {
            const Icon = tool.icon;
            const isFeatured = "featured" in tool && tool.featured;
            return (
              <Link
                key={tool.href}
                href={tool.href}
                style={{ textDecoration: "none", gridColumn: isFeatured ? "1 / -1" : undefined }}
              >
                <div
                  className="tool-card"
                  style={{
                    padding: isFeatured ? "1.75rem" : "1.5rem",
                    display: "flex",
                    gap: "1rem",
                    alignItems: isFeatured ? "center" : "flex-start",
                    background: isFeatured ? "#eff6ff" : "white",
                    border: isFeatured ? "2px solid #bfdbfe" : "1px solid var(--border)",
                  }}
                >
                  <div
                    style={{
                      width: isFeatured ? "52px" : "44px",
                      height: isFeatured ? "52px" : "44px",
                      background: tool.bg,
                      borderRadius: "12px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <Icon size={isFeatured ? 26 : 22} color={tool.color} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                      <h3 style={{ fontWeight: 700, fontSize: isFeatured ? "1.125rem" : "1rem", color: "var(--foreground)" }}>{tool.title}</h3>
                      {isFeatured && (
                        <span style={{ fontSize: "0.7rem", fontWeight: 700, background: "#2563eb", color: "white", padding: "2px 8px", borderRadius: "2rem" }}>
                          EDITOR
                        </span>
                      )}
                    </div>
                    <p style={{ color: "var(--muted-foreground)", fontSize: "0.875rem", marginTop: "0.375rem", lineHeight: 1.5 }}>
                      {tool.description}
                    </p>
                  </div>
                  <ArrowRight size={16} color={tool.color} />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* How it works */}
      <section style={{ background: "white", borderTop: "1px solid var(--border)", padding: "3rem 1rem" }}>
        <div style={{ maxWidth: "800px", margin: "0 auto", textAlign: "center" }}>
          <h2 style={{ fontSize: "1.5rem", fontWeight: 700, marginBottom: "2rem" }}>How it works</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "1.5rem" }}>
            {[
              { step: "1", title: "Select a tool", desc: "Choose from merge, split, compress, and more." },
              { step: "2", title: "Upload your PDF", desc: "Drag & drop or click to select your file." },
              { step: "3", title: "Customize & Download", desc: "Set your options and download the result instantly." },
            ].map((item) => (
              <div key={item.step} style={{ padding: "1.5rem", background: "var(--muted)", borderRadius: "0.75rem" }}>
                <div
                  style={{
                    width: "36px",
                    height: "36px",
                    background: "var(--primary)",
                    color: "white",
                    borderRadius: "50%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 800,
                    fontSize: "0.9rem",
                    margin: "0 auto 1rem",
                  }}
                >
                  {item.step}
                </div>
                <h3 style={{ fontWeight: 700, marginBottom: "0.375rem" }}>{item.title}</h3>
                <p style={{ color: "var(--muted-foreground)", fontSize: "0.875rem" }}>{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer
        style={{
          borderTop: "1px solid var(--border)",
          padding: "1.5rem",
          textAlign: "center",
          color: "var(--muted-foreground)",
          fontSize: "0.8rem",
          background: "white",
          marginTop: "auto",
        }}
      >
        <span style={{ fontWeight: 700, color: "var(--primary)" }}>JustPDF</span> — Free online PDF tools. Files are processed locally in your browser.
      </footer>
    </div>
  );
}
