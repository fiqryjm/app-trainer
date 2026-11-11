"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

async function fetchInstructors() {
  const r = await fetch("/api/instructors");
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.error || `Gagal mengambil data (${r.status})`);
  }
  return r.json();
}

export default function Dashboard() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["instructors"],
    queryFn: fetchInstructors,
    staleTime: 60 * 1000,
  });
  const list = Array.isArray(data) ? data : [];
  const total = list.length;
  const comps = new Set<string>();
  const available = list.filter((i: any) => i.availability?.toLowerCase() === "available").length;
  list.forEach((i: any) => (i.competencies || []).forEach((c: any) => comps.add(c.competency.name)));

  const stats = [
    {
      icon: "👥",
      label: "Total Instruktur",
      value: isLoading ? "…" : total,
      color: "#6366f1",
      bg: "rgba(99,102,241,.08)",
      link: "/instructors",
      linkLabel: "Lihat semua →",
    },
    {
      icon: "🧠",
      label: "Kompetensi Terdaftar",
      value: isLoading ? "…" : comps.size,
      color: "#10b981",
      bg: "rgba(16,185,129,.08)",
      link: "/instructors",
      linkLabel: "Lihat daftar →",
    },
    {
      icon: "✅",
      label: "Instruktur Tersedia",
      value: isLoading ? "…" : available,
      color: "#f59e0b",
      bg: "rgba(245,158,11,.08)",
      link: "/match",
      linkLabel: "Cari instruktur →",
    },
  ];

  return (
    <div style={{ animation: "fadeInUp .3s ease" }}>
      {/* Header */}
      <div className="page-header">
        <h1>Dashboard</h1>
        <p>Selamat datang di FJM Instructor Database — kelola dan temukan instruktur terbaik</p>
      </div>

      {/* Stat Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px,1fr))", gap: 16, marginBottom: 32 }}>
        {stats.map((s) => (
          <div key={s.label} className="stat-card">
            <div className="stat-card-icon" style={{ background: s.bg }}>
              <span style={{ fontSize: 22 }}>{s.icon}</span>
            </div>
            <div className="stat-card-label">{s.label}</div>
            <div className="stat-card-value" style={{ color: s.color }}>{s.value}</div>
            <Link href={s.link} style={{ fontSize: 12, color: s.color, textDecoration: "none", fontWeight: 500, marginTop: 12, display: "inline-block" }}>
              {s.linkLabel}
            </Link>
          </div>
        ))}
      </div>

      {/* Quick actions */}
      <div className="card" style={{ marginBottom: 24 }}>
        <div className="card-header">
          <h2>⚡ Quick Actions</h2>
        </div>
        <div className="card-body" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <Link href="/instructors" className="btn btn-primary">
            📄 Upload CV Instruktur Baru
          </Link>
          <Link href="/match" className="btn btn-success">
            🤖 Cari Instruktur untuk Training
          </Link>
        </div>
      </div>

      {/* Error state */}
      {isError && (
        <div className="card" style={{ borderColor: "rgba(239,68,68,0.3)", background: "rgba(239,68,68,0.04)", marginBottom: 24 }}>
          <div className="card-body" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 20 }}>⚠️</span>
              <div>
                <strong style={{ color: "#ef4444" }}>Gagal memuat data</strong>
                <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
                  {(error as Error)?.message || "Koneksi ke database sedang lambat atau terputus."}
                </p>
              </div>
            </div>
            <button onClick={() => refetch()} className="btn btn-outline" style={{ fontSize: 13, padding: "6px 14px" }}>
              🔄 Coba Lagi
            </button>
          </div>
        </div>
      )}

      {/* Loading state */}
      {isLoading && (
        <div className="card">
          <div className="card-body" style={{ textAlign: "center", padding: "40px 20px" }}>
            <div className="spinner spinner-dark" style={{ margin: "0 auto 12px" }} />
            <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: 14 }}>
              Memuat data instruktur…
            </p>
          </div>
        </div>
      )}

      {/* Recent instructors */}
      {!isLoading && !isError && list.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h2>👥 Instruktur Terbaru</h2>
            <Link href="/instructors" className="btn btn-outline" style={{ padding: "6px 14px", fontSize: 12 }}>
              Lihat Semua
            </Link>
          </div>
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Nama</th>
                  <th>Kompetensi Unggulan</th>
                  <th>Pengalaman</th>
                  <th>Label</th>
                </tr>
              </thead>
              <tbody>
                {list.slice(0, 5).map((i: any) => {
                  const avail = i.availability?.toLowerCase();
                  const dotClass = avail === "available" ? "avail-available" : avail === "booked" ? "avail-booked" : "avail-part";
                  return (
                    <tr key={i.id}>
                      <td style={{ fontWeight: 600 }}>{i.name}</td>
                      <td>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                          {(i.competencies || []).slice(0, 3).map((c: any) => (
                            <span key={c.competency.name} className="badge badge-purple">{c.competency.name}</span>
                          ))}
                          {(i.competencies || []).length > 3 && (
                            <span className="badge badge-gray">+{(i.competencies || []).length - 3}</span>
                          )}
                        </div>
                      </td>
                      <td style={{ color: "var(--text-secondary)" }}>{i.years_exp ? `${i.years_exp} thn` : "—"}</td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <div className={`avail-dot ${dotClass}`} />
                          <span style={{ fontSize: 13 }}>{i.availability || "—"}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!isLoading && !isError && list.length === 0 && (
        <div className="card">
          <div className="empty-state">
            <div className="empty-state-icon">📂</div>
            <h3>Belum ada instruktur</h3>
            <p>Mulai dengan mengupload CV instruktur pertama Anda</p>
            <Link href="/instructors" className="btn btn-primary" style={{ marginTop: 16 }}>
              📄 Upload CV Pertama
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
