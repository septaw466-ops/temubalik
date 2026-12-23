"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false);
  const router = useRouter();
  const { user, logout, isLoading } = useAuth();

  const navLinks = [
    { href: "/", label: "Beranda" },
    { href: "/#laporan", label: "Laporan Terbaru" },
    { href: "/#kategori", label: "Kategori" },
    { href: "#tentang", label: "Tentang", placeholder: true },
  ];

  const closeMenu = () => setIsOpen(false);

  const handleLogout = () => {
    logout();
    router.push("/");
  };

  const rememberProfileOrigin = () => {
    if (typeof window === "undefined") return;

    const currentPath =
      window.location.pathname + window.location.search + window.location.hash;

    if (currentPath !== "/profil") {
      sessionStorage.setItem("from_profil", currentPath);
    }
  };

  // While hydration is in progress, show the logged-out state to avoid mismatch.
  const isLoggedIn = !isLoading && !!user;

  return (
    <nav className="sticky top-0 z-50 w-full border-b border-[#E5E7EB] bg-[#FAFBFC]">
      <div className="flex items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        {/* Logo */}
        <div
          onClick={closeMenu}
          className="flex items-center gap-2 cursor-pointer"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              closeMenu();
            }
          }}
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#13527D] text-white font-bold text-lg shadow-sm">
            T
          </div>
          <span className="text-xl font-extrabold text-[#13527D] tracking-tight">
            TEMUBALIK
          </span>
        </div>

        {/* Desktop menu */}
        <div className="hidden md:flex items-center gap-8 ml-10">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`text-sm font-medium transition-colors ${
                link.placeholder
                  ? "text-[#9CA3AF] cursor-not-allowed opacity-50"
                  : "text-[#374151] hover:text-[#13527D]"
              }`}
            >
              {link.label}
            </Link>
          ))}
          <div className="flex items-center gap-3">
            {isLoggedIn ? (
              <>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    {user.avatarUrl ? (
                      <img
                        src={user.avatarUrl}
                        alt="Foto profil"
                        className="w-7 h-7 rounded-full border border-[#E5E7EB] object-cover"
                      />
                    ) : (
                      <div className="w-7 h-7 rounded-full border border-[#E5E7EB] bg-[#F3F4F6] flex items-center justify-center text-[#9CA3AF] text-xs">
                        ?
                      </div>
                    )}
                    <span className="text-sm font-medium text-[#6B7280] hidden md:inline">
                      Halo, {user.username ?? "Pengguna TEMUBALIK"}
                    </span>
                  </div>
                  <Link
                    href="/profil"
                    onPointerDown={rememberProfileOrigin}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        rememberProfileOrigin();
                      }
                    }}
                    className="inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-[#13527D] bg-white border border-[#E5E7EB] rounded-lg hover:bg-[#F3F4F6] transition-colors"
                  >
                    Profil
                  </Link>
                  <Link
                    href="/dashboard"
                    className="inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-[#13527D] bg-white border border-[#E5E7EB] rounded-lg hover:bg-[#F3F4F6] transition-colors"
                  >
                    Dashboard
                  </Link>
                  <button
                    onClick={handleLogout}
                    className="inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white bg-[#C2410C] rounded-lg hover:bg-[#9B2226] transition-colors"
                  >
                    Keluar
                  </button>
                </div>
              </>
            ) : (
              <>
                <a
                  href="/masuk"
                  className="text-sm font-medium text-[#374151] hover:text-[#13527D] transition-colors"
                >
                  Masuk
                </a>
                <a
                  href="/daftar"
                  className="inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white bg-[#13527D] rounded-lg hover:bg-[#0e3f62] transition-colors"
                >
                  Daftar
                </a>
              </>
            )}
            <Link
              href="/laporan/baru"
              className="inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white bg-[#13527D] rounded-lg hover:bg-[#0e3f62] transition-colors"
            >
              Lapor Barang
            </Link>
          </div>
        </div>

        {/* Mobile menu button — selalu tampil, baik login maupun logout */}
        <div className="flex items-center gap-3 md:hidden">
          <button
            className="inline-flex items-center justify-center p-2 text-[#13527D] rounded-lg hover:bg-[#13527D]/10 transition-colors"
            aria-label="Buka menu"
            onClick={() => setIsOpen((prev) => !prev)}
          >
            <svg
              className="w-6 h-6"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={2}
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 6h16M4 12h16m-7 6h7"
              />
            </svg>
          </button>
          {isLoggedIn ? (
            <button
              onClick={handleLogout}
              className="w-full text-center px-4 py-2 text-sm font-semibold text-white bg-[#C2410C] rounded-lg hover:bg-[#9B2226] transition-colors shadow-sm"
            >
              Keluar
            </button>
          ) : (
            <Link
              href="/masuk"
              className="text-sm font-medium text-[#374151] hover:text-[#13527D] transition-colors"
            >
              Masuk
            </Link>
          )}
        </div>
      </div>

      {/* Mobile menu panel */}
      {isOpen && (
        <div className="md:hidden border-t border-[#E5E7EB] bg-[#F7F9FC]">
          <div className="px-4 py-4 space-y-4">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={`block px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
                  link.placeholder
                    ? "text-[#9CA3AF] cursor-not-allowed opacity-50"
                    : "text-[#374151] hover:bg-[#13527D]/10 hover:text-[#13527D]"
                }`}
              >
                {link.label}
              </Link>
            ))}
            <div className="pt-2">
              {isLoggedIn ? (
                <>
                  <p className="block px-3 py-2 text-sm font-medium text-[#6B7280]">
                    Halo, {user.username ?? "Pengguna TEMUBALIK"}
                  </p>
                  <Link
                    href="/profil"
                    onPointerDown={rememberProfileOrigin}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        rememberProfileOrigin();
                      }
                    }}
                    className="mt-2 block w-full text-center px-4 py-2 text-sm font-semibold text-[#13527D] border border-[#E5E7EB] rounded-lg hover:bg-[#F3F4F6] transition-colors"
                  >
                    Profil
                  </Link>
                  <Link
                    href="/dashboard"
                    className="mt-2 block w-full text-center px-4 py-2 text-sm font-semibold text-[#13527D] border border-[#E5E7EB] rounded-lg hover:bg-[#F3F4F6] transition-colors"
                  >
                    Dashboard
                  </Link>
                  <button
                    onClick={handleLogout}
                    className="mt-2 block w-full text-center px-4 py-2 text-sm font-semibold text-white bg-[#C2410C] rounded-lg hover:bg-[#9B2226] transition-colors"
                  >
                    Keluar
                  </button>
                </>
              ) : (
                <>
                  <a
                    href="/masuk"
                    className="block px-3 py-2 text-sm font-medium text-[#374151] hover:bg-[#13527D]/10 hover:text-[#13527D] rounded-lg transition-colors"
                  >
                    Masuk
                  </a>
                  <a
                    href="/daftar"
                    className="mt-2 block w-full text-center px-4 py-2 text-sm font-semibold text-white bg-[#13527D] rounded-lg hover:bg-[#0e3f62] transition-colors"
                  >
                    Daftar
                  </a>
                </>
              )}
              <Link
                href="/laporan/baru"
                className="mt-2 block w-full text-center px-4 py-2 text-sm font-semibold text-white bg-[#13527D] rounded-lg hover:bg-[#0e3f62] transition-colors"
              >
                Lapor Barang
              </Link>
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}
