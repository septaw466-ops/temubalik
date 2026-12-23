"use client";

import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useState,
  useRef,
  ReactNode,
} from "react";
import type { User } from "@/lib/auth";
import { getSession } from "@/lib/auth";
import {
  registerSupabase,
  loginSupabase,
  logoutSupabase,
  getSupabaseUser,
  getProfileUsername,
  syncIdentityAfterSupabaseLogin,
  updateProfileAvatar,
  deleteProfileAvatar,
} from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/client";
import {
  setActiveIdentity,
  setIdentityReady,
  getActiveIdentity,
  clearActiveIdentity,
} from "@/lib/identityStore";
import { getStoredIdentityMap } from "@/lib/data";

// Module-scoped generation guard (bukan useRef per-instance)
// agar tetap berlaku setelah AuthProvider remount (StrictMode/HMR).
let currentGeneration = 0;

type SupabaseSessionUser = {
  id: string;
  email?: string | null;
  email_confirmed_at?: string | null;
  created_at: string;
  user_metadata?: Record<string, unknown> | null;
};

function mapSupabaseSessionUser(u: SupabaseSessionUser): User {
  const metadata = u.user_metadata ?? {};
  const email = u.email ?? "";
  return {
    id: u.id,
    nama:
      typeof metadata.nama === "string" && metadata.nama.trim() !== ""
        ? metadata.nama.trim()
        : email,
    email,
    nomorTelepon:
      typeof metadata.nomor_telepon === "string" &&
      metadata.nomor_telepon.trim() !== ""
        ? metadata.nomor_telepon.trim()
        : undefined,
    createdAt: u.created_at,
    emailConfirmedAt: u.email_confirmed_at ?? undefined,
  };
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isEmailVerified: boolean;
  isSupabaseUser: boolean;
  sessionReady: boolean;
  identityReady: boolean;
  register: (
    nama: string,
    username: string,
    email: string,
    password: string,
    nomorTelepon?: string
  ) => Promise<{
    success: boolean;
    emailVerified?: boolean;
    requiresVerification?: boolean;
    user?: User;
    error?: string;
  }>;
  login: (
    email: string,
    password: string
  ) => Promise<{
    success: boolean;
    emailVerified?: boolean;
    user?: User;
    error?: string;
  }>;
  loginSupabase: (
    email: string,
    password: string
  ) => Promise<{
    success: boolean;
    emailVerified?: boolean;
    user?: User;
    error?: string;
  }>;
  registerSupabase: (
    nama: string,
    username: string,
    email: string,
    password: string,
    nomorTelepon?: string
  ) => Promise<{
    success: boolean;
    emailVerified?: boolean;
    requiresVerification?: boolean;
    user?: User;
    error?: string;
  }>;
  logout: () => Promise<void>;
  updateUserNama: (nama: string) => void;
  updateUserUsername: (username: string | undefined) => void;
  updateUserAvatar: (avatarUrl: string | undefined) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [isSupabaseUser, setIsSupabaseUser] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [identityReady, setIdentityReadyState] = useState(false);

  const mountedRef = useRef(false);
  const activeSupabaseUUIDRef = useRef<string | null>(null);
  const sessionReadyRef = useRef(false);

  const loadProfileAndSetUser = async (mapped: User) => {
    let username: string | undefined;
    let avatarUrl = mapped.avatarUrl;
    let usernameError = false;
    let avatarError = false;

    try {
      const profileUsername = await getProfileUsername(mapped.id);
      if (profileUsername) {
        username = profileUsername;
      }
    } catch {
      usernameError = true;
    }

    try {
      const supabase = createClient();
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("avatar_url")
        .eq("id", mapped.id)
        .single();

      if (profileError) {
        avatarError = true;
      } else if (profile && profile.avatar_url) {
        avatarUrl = profile.avatar_url;
      } else if (profile) {
        avatarUrl = undefined;
      }
    } catch {
      avatarError = true;
    }

    if (!mountedRef.current) return;

    // Pertahankan avatar yang sudah ada jika query gagal.
    // Jangan pernah menggunakan email, UUID, atau nama lengkap privat sebagai fallback publik.
    const finalUsername = usernameError ? mapped.username : username;
    const finalAvatarUrl = avatarError ? mapped.avatarUrl : avatarUrl;
    setUser({ ...mapped, username: finalUsername, avatarUrl: finalAvatarUrl });
    setIsEmailVerified(true);
    setIsSupabaseUser(true);
  };

  const updateUserNama = useCallback((nama: string) => {
    setUser((prev) => (prev ? { ...prev, nama } : prev));
  }, []);

  const updateUserUsername = useCallback((username: string | undefined) => {
    setUser((prev) => (prev ? { ...prev, username } : prev));
  }, []);

  const updateUserAvatar = useCallback((avatarUrl: string | undefined) => {
    setUser((prev) => (prev ? { ...prev, avatarUrl } : prev));
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    const supabase = createClient();
    const { data: subscription } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (!mountedRef.current) return;

        const ALLOWED_EVENTS = [
          "INITIAL_SESSION",
          "SIGNED_IN",
          "USER_UPDATED",
          "SIGNED_OUT",
        ];
        if (!ALLOWED_EVENTS.includes(event)) return;

        const capturedUUID = session?.user?.id ?? null;
        const capturedEmail = session?.user?.email ?? null;
        const capturedEmailConfirmedAt =
          session?.user?.email_confirmed_at ?? null;
        const capturedCreatedAt = session?.user?.created_at ?? null;

        if (event === "SIGNED_OUT") {
          // Urutan: generation dulu (batalkan resolver yang berjalan),
          // lalu ref, lalu store.
          currentGeneration++;
          activeSupabaseUUIDRef.current = null;
          clearActiveIdentity();
          setUser(null);
          setIsEmailVerified(false);
          setIsSupabaseUser(false);
          sessionReadyRef.current = false;
          return;
        }

        // Pemulihan legacy-only: INITIAL_SESSION tanpa sesi Supabase.
        // Seluruh jalur ini SINKRON — tidak ada await.
        if (event === "INITIAL_SESSION" && !capturedUUID) {
          currentGeneration++;
          const capturedGeneration = currentGeneration;
          activeSupabaseUUIDRef.current = null;
          clearActiveIdentity();
          sessionReadyRef.current = true;
          setSessionReady(true);

          const legacyUser = getSession();

          if (capturedGeneration !== currentGeneration) return;

          if (legacyUser && legacyUser.id) {
            // Legacy valid: uuid tetap null (legacy ID BUKAN UUID Supabase).
            setActiveIdentity(null, legacyUser.id);
          }
          // Legacy tidak valid: activeUserIds tetap [] dari clearActiveIdentity().
          // Resolusi selesai pada kedua kasus.
          setIdentityReady(true);
          setIdentityReadyState(true);
          return;
        }

        // Setiap event baru: increment generation dulu, baru capture generation
        currentGeneration++;
        const capturedGeneration = currentGeneration;

        // Ambil UUID aktif sebelumnya SEBELUM activeSupabaseUUIDRef diperbarui.
        const previousUUID = activeSupabaseUUIDRef.current;

        const isAccountTransition =
          previousUUID !== null &&
          capturedUUID !== null &&
          previousUUID !== capturedUUID;

        // Tetapkan UUID aktif baru setelah perbandingan selesai.
        activeSupabaseUUIDRef.current = capturedUUID;
        sessionReadyRef.current = true;
        setSessionReady(true);

        // Pemeriksaan kepemilikan identitas: store hanya boleh dipertahankan jika
        // uuid pemilik sama dengan UUID sesi saat ini dan identityReady === true.
        const active = getActiveIdentity();
        const ownerMatches =
          capturedUUID !== null &&
          active.uuid === capturedUUID &&
          active.identityReady === true;

        if (capturedUUID === null) {
          // UUID A → null: tidak ada UUID baru. Bersihkan identitas lama, tanpa resolver.
          clearActiveIdentity();
          setUser(null);
          setIsEmailVerified(false);
          setIsSupabaseUser(false);
          return;
        }

        if (!capturedEmailConfirmedAt) {
          // Sesi Supabase ada tetapi email belum terverifikasi: tidak ada identitas
          // yang boleh dipakai CRUD. Legacy-only TIDAK dipakai selama sesi Supabase ada.
          clearActiveIdentity();
          setIdentityReady(true); // resolusi selesai; activeUserIds tetap []
          setIdentityReadyState(true);
          setUser(null);
          setIsEmailVerified(false);
          setIsSupabaseUser(false);
          return;
        }

        if (
          !isAccountTransition &&
          previousUUID === capturedUUID &&
          ownerMatches
        ) {
          // UUID sama dan store dimiliki UUID yang sama: metadata berubah (USER_UPDATED).
          // Identitas tetap valid. Tidak ada pembersihan, tidak ada resolver.
          // Sinkronkan state user React dengan metadata terbaru dari sesi Supabase
          // agar useAuth().user konsisten dengan identityStore (tidak menjadi null
          // saat identitas masih valid dan siap).
          const mapped = mapSupabaseSessionUser(
            session?.user as SupabaseSessionUser
          );
          setUser((previousUser) => ({
            ...mapped,
            username:
              previousUser?.id === mapped.id
                ? previousUser.username
                : undefined,
          }));
          setIsEmailVerified(true);
          setIsSupabaseUser(true);
          return;
        }

        // Semua kasus lain (A → B, null → B, UUID sama tetapi pemilik tidak cocok
        // atau belum siap): bersihkan identitas lama lalu jadwalkan resolver baru.
        clearActiveIdentity();
        queueMicrotask(() =>
          resolveIdentity(
            capturedGeneration,
            capturedUUID,
            capturedEmail,
            capturedEmailConfirmedAt,
            capturedCreatedAt
          )
        );
      }
    );

    setIsLoading(false);

    return () => {
      mountedRef.current = false;
      subscription?.subscription.unsubscribe();
    };
  }, []);

  async function resolveIdentity(
    generationAtStart: number,
    uuid: string,
    email: string | null,
    emailConfirmedAt: string | null,
    createdAt: string | null
  ) {
    // Generation Guard #1 — sebelum operasi async.
    if (generationAtStart !== currentGeneration) return;

    try {
      await syncIdentityAfterSupabaseLogin({
        id: uuid,
        email: email,
        email_confirmed_at: emailConfirmedAt,
        created_at: createdAt ?? "",
      });
    } catch (error) {
      console.warn('[resolveIdentity] syncIdentityAfterSupabaseLogin gagal:', error);
    }

    // Generation Guard #2 — setelah operasi async selesai.
    if (generationAtStart !== currentGeneration) return;

    const entry = getStoredIdentityMap().find((e) => e.uuid === uuid) ?? null;
    const legacyId = entry?.legacyId ?? null;

    setActiveIdentity(uuid, legacyId);
    setIdentityReady(true);
    setIdentityReadyState(true);

    if (mountedRef.current) {
      loadProfileAndSetUser({
        id: uuid,
        nama: "",
        email: email ?? "",
        createdAt: createdAt ?? "",
        emailConfirmedAt: emailConfirmedAt ?? undefined,
      });
    }
  }

  const handleRegister = useCallback(
    async (
      nama: string,
      username: string,
      email: string,
      password: string,
      nomorTelepon?: string
    ) => {
      const result = await registerSupabase(
        nama,
        username,
        email,
        password,
        nomorTelepon
      );
      if (!result.success) {
        return result;
      }

      if (!result.session || !result.user) {
        return {
          success: true,
          emailVerified: false,
          requiresVerification: true,
          user: result.user,
        };
      }

      const verified = !!result.user.emailConfirmedAt;
      if (!verified) {
        return {
          success: true,
          emailVerified: false,
          requiresVerification: true,
          user: result.user,
        };
      }

      if (mountedRef.current && result.session && result.user) {
        loadProfileAndSetUser(result.user);
      }

      return {
        success: true,
        emailVerified: true,
        requiresVerification: false,
        user: result.user,
      };
    },
    []
  );

  const handleLogin = useCallback(
    async (email: string, password: string) => {
      const result = await loginSupabase(email, password);
      if (!result.success || !result.user) {
        return result;
      }

      const verified = !!result.user.emailConfirmedAt;
      if (!verified) {
        return {
          success: false,
          error: "Email belum terverifikasi. Silakan cek inbox email Anda.",
        };
      }

      if (mountedRef.current && result.user) {
        loadProfileAndSetUser(result.user);
      }

      return {
        success: true,
        emailVerified: true,
        user: result.user,
      };
    },
    []
  );

  const handleLogout = useCallback(async () => {
    // Menaikkan generation dan mengosongkan activeSupabaseUUIDRef SEBELUM await
    // untuk mencegah resolver yang sedang berjalan menulis identitas kembali.
    currentGeneration++;
    activeSupabaseUUIDRef.current = null;

    let logoutError: Error | null = null;
    try {
      await logoutSupabase();
    } catch (err) {
      logoutError = err instanceof Error ? err : new Error("Logout gagal.");
    } finally {
      if (mountedRef.current) {
        clearActiveIdentity();
        setUser(null);
        setIsEmailVerified(false);
        setIsSupabaseUser(false);
        sessionReadyRef.current = false;
        try {
          localStorage.removeItem("temubalik_active_user_ids");
        } catch {
          // abaikan storage quota
        }
      }
    }
    if (logoutError) throw logoutError;
  }, []);

  const handleLoginSupabase = useCallback(
    async (email: string, password: string) => {
      const result = await loginSupabase(email, password);
      if (!result.success || !result.user) {
        return { success: false, error: result.error ?? "Gagal masuk." };
      }

      const verified = !!result.user.emailConfirmedAt;
      if (!verified) {
        return {
          success: false,
          error: "Email belum terverifikasi. Silakan cek inbox email Anda.",
        };
      }

      if (mountedRef.current && result.user) {
        loadProfileAndSetUser(result.user);
      }

      return {
        success: true,
        emailVerified: true,
        user: result.user,
      };
    },
    []
  );

  const handleRegisterSupabase = useCallback(
    async (
      nama: string,
      username: string,
      email: string,
      password: string,
      nomorTelepon?: string
    ) => {
      const result = await registerSupabase(
        nama,
        username,
        email,
        password,
        nomorTelepon
      );
      if (!result.success) {
        return { success: false, error: result.error ?? "Gagal mendaftar." };
      }

      if (!result.session || !result.user) {
        return {
          success: true,
          emailVerified: false,
          requiresVerification: true,
          user: result.user,
        };
      }

      const verified = !!result.user.emailConfirmedAt;
      if (!verified) {
        return {
          success: true,
          emailVerified: false,
          requiresVerification: true,
          user: result.user,
        };
      }

      if (mountedRef.current && result.session && result.user) {
        loadProfileAndSetUser(result.user);
      }

      return {
        success: true,
        emailVerified: true,
        requiresVerification: false,
        user: result.user,
      };
    },
    []
  );

  const value: AuthContextType = {
    user,
    isLoading,
    isEmailVerified,
    isSupabaseUser,
    sessionReady,
    identityReady,
    register: handleRegister,
    login: handleLogin,
    loginSupabase: handleLoginSupabase,
    registerSupabase: handleRegisterSupabase,
    logout: handleLogout,
    updateUserNama,
    updateUserUsername,
    updateUserAvatar,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
