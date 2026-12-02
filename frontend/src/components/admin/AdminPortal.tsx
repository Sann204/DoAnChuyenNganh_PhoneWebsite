"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import BusinessDashboard from "@/components/admin/BusinessDashboard";
import AdminDashboardClient from "@/components/admin/AdminDashboardClient";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "";

interface AdminSession {
  userId: string;
  fullName: string;
  email: string;
  role: "ADMIN";
  token: string;
}

export default function AdminPortal({ section }: { section?: "business" }) {
  const [adminSession, setAdminSession] = useState<AdminSession | null>(
    null
  );
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [authError, setAuthError] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("phone_store_admin_session");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.role === "ADMIN" && parsed?.token) {
          fetch(`${API_BASE_URL}/api/v1/auth/me`, { headers: { Authorization: `Bearer ${parsed.token}` } })
            .then((res) => res.ok ? res.json() : null)
            .then((account) => {
              if (account?.role === "ADMIN") setAdminSession(parsed);
              else localStorage.removeItem("phone_store_admin_session");
            }).catch(() => {});
        }
      }
    } catch (e) {
      console.warn(e);
    }
  }, []);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const d = await res.json();
      if (!res.ok) {
        setAuthError(d.detail || "Đăng nhập thất bại");
        return;
      }

      if (d.user?.role !== "ADMIN") {
        setAuthError(
          `Truy cập bị từ chối (403 Forbidden): Tài khoản "${d.user?.email}" có vai trò ${d.user?.role}, không có quyền truy cập trang Quản trị viên (/admin)!`
        );
        return;
      }

      const nextAdmin: AdminSession = {
        userId: d.user.id,
        fullName: d.user.full_name,
        email: d.user.email,
        role: "ADMIN",
        token: d.access_token,
      };
      setAdminSession(nextAdmin);
      localStorage.setItem(
        "phone_store_admin_session",
        JSON.stringify(nextAdmin)
      );
    } catch {
      setAuthError("Không thể kết nối máy chủ xác thực");
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setAdminSession(null);
    localStorage.removeItem("phone_store_admin_session");
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-100">
      {/* Dedicated Admin Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950 text-white shadow-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 font-black text-slate-950 shadow-sm">
              AD
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-black tracking-tight">
                  PhoneStore Admin Center
                </span>
                <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-extrabold text-emerald-300">
                  /admin
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Trang Quản trị độc lập — Đơn hàng • Sản phẩm • Người dùng • AI
                Engine
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {adminSession && <Link href={section === "business" ? "/admin" : "/admin/kinh-doanh"} className="rounded-xl bg-emerald-500 px-3.5 py-2 text-sm font-bold text-slate-950 hover:bg-emerald-400">{section === "business" ? "Quản lý cửa hàng" : "Tổng quan kinh doanh"}</Link>}
            <Link
              href="/"
              className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
            >
              🏪 Mở Trang Người Dùng (/) →
            </Link>

            {adminSession && (
              <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs">
                <div>
                  <div className="font-bold text-white leading-none">
                    {adminSession.fullName}
                  </div>
                  <div className="mt-0.5 text-[10px] font-semibold text-emerald-400">
                    {adminSession.email}
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  className="ml-2 rounded-lg bg-rose-600/20 px-2.5 py-1 text-[11px] font-bold text-rose-300 hover:bg-rose-600/30"
                >
                  Đăng xuất
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content: Either Admin Login Gate or Admin Dashboard */}
      <main className="flex-1">
        {!adminSession ? (
          <div className="mx-auto max-w-md px-4 py-16">
            <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-xl space-y-5">
              <div className="text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900 text-xl font-black text-emerald-400">
                  🛡️
                </div>
                <h1 className="mt-4 text-xl font-extrabold text-slate-900">
                  Đăng nhập Hệ thống Quản trị
                </h1>
                <p className="mt-1 text-xs text-slate-500">
                  Chỉ dành cho tài khoản có vai trò Quản trị viên (ADMIN)
                </p>
              </div>

              {authError && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-bold text-rose-600">
                  {authError}
                </div>
              )}

              <form onSubmit={handleAdminLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Email Quản trị viên
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Mật khẩu
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-slate-900 py-3 text-xs font-extrabold text-white shadow-sm hover:bg-slate-800"
                >
                  {loading
                    ? "Đang xác thực..."
                    : "Đăng nhập vào Admin Portal"}
                </button>
              </form>
            </div>
          </div>
        ) : section === "business" ? (
          <BusinessDashboard token={adminSession.token} />
        ) : (
          <AdminDashboardClient
            jwtAdminToken={adminSession.token}
            adminName={adminSession.fullName}
            adminEmail={adminSession.email}
            onLogout={handleLogout}
          />
        )}
      </main>
    </div>
  );
}

