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
import {
  registerSupabase,
  loginSupabase,
  logoutSupabase,
  getSupabaseUser,
  getProfileUsername,
} from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/client";

const ACTIVE_USER_IDS_KEY = "temubalik_active_user_ids";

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
  logout: () => Promise<void>;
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

  const mountedRef = useRef(false);
  const sessionSeqRef = useRef(0);

  const setActiveUserIdsSingle = (userId: string) => {
    try {
      localStorage.setItem(
        ACTIVE_USER_IDS_KEY,
        JSON.stringify([userId])
      );
    } catch {
      // abaikan error storage quota
    }
  };

  const loadProfileAndSetUser = async (
    mapped: User,
    seq: number
  ) => {
    let username: string | undefined;
    try {
      const profileUsername = await getProfileUsername(mapped.id);
      if (profileUsername) {
        username = profileUsername;
      }
    } catch {
      // Abaikan error pengambilan profil, username tetap undefined
    }
    if (!mountedRef.current || seq !== sessionSeqRef.current) return;
    setUser({ ...mapped, username });
    setIsEmailVerified(true);
    setIsSupabaseUser(true);
    setActiveUserIdsSingle(mapped.id);
  };

  useEffect(() => {
    mountedRef.current = true;

    const init = async () => {
      const mySeq = ++sessionSeqRef.current;
      try {
        const supabaseUser = await getSupabaseUser();
        if (!mountedRef.current) return;
        if (mySeq !== sessionSeqRef.current) {
          setIsLoading(false);
          return;
        }
        const verified = !!supabaseUser?.emailConfirmedAt;
        if (verified && supabaseUser) {
          loadProfileAndSetUser(supabaseUser, mySeq);
        } else {
          setUser(null);
          setIsEmailVerified(false);
          setIsSupabaseUser(false);
          try {
            localStorage.removeItem(ACTIVE_USER_IDS_KEY);
          } catch {
            // abaikan
          }
        }
      } catch {
        if (!mountedRef.current || mySeq !== sessionSeqRef.current) {
          setIsLoading(false);
          return;
        }
        setUser(null);
        setIsEmailVerified(false);
        setIsSupabaseUser(false);
        try {
          localStorage.removeItem(ACTIVE_USER_IDS_KEY);
        } catch {
          // abaikan
        }
      } finally {
        if (mountedRef.current && mySeq === sessionSeqRef.current) {
          setIsLoading(false);
        }
      }
    };

    init();

    const { data } = createClient().auth.onAuthStateChange((event, session) => {
      if (!mountedRef.current) return;
      if (event === "INITIAL_SESSION") return;

      const mySeq = ++sessionSeqRef.current;

      switch (event) {
        case "SIGNED_IN":
        case "TOKEN_REFRESHED":
        case "USER_UPDATED":
          if (session?.user && mySeq === sessionSeqRef.current) {
            const emailConfirmedAt = session.user.email_confirmed_at;
            if (!emailConfirmedAt) {
              setUser(null);
              setIsEmailVerified(false);
              setIsSupabaseUser(false);
              try {
                localStorage.removeItem(ACTIVE_USER_IDS_KEY);
              } catch {
                // abaikan
              }
              break;
            }
            const mapped = mapSupabaseSessionUser(
              session.user as SupabaseSessionUser
            );
            loadProfileAndSetUser(mapped, mySeq);
          }
          break;
        case "SIGNED_OUT":
          if (mySeq === sessionSeqRef.current) {
            setUser(null);
            setIsEmailVerified(false);
            setIsSupabaseUser(false);
            try {
              localStorage.removeItem(ACTIVE_USER_IDS_KEY);
            } catch {
              // abaikan
            }
          }
          break;
      }
    });

    return () => {
      mountedRef.current = false;
      data?.subscription.unsubscribe();
    };
  }, []);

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
        loadProfileAndSetUser(result.user, sessionSeqRef.current);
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
        loadProfileAndSetUser(result.user, sessionSeqRef.current);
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
    let logoutError: Error | null = null;
    try {
      await logoutSupabase();
    } catch (err) {
      logoutError = err instanceof Error ? err : new Error("Logout gagal.");
    } finally {
      if (mountedRef.current) {
        setUser(null);
        setIsEmailVerified(false);
        setIsSupabaseUser(false);
        try {
          localStorage.removeItem(ACTIVE_USER_IDS_KEY);
        } catch {
          // abaikan storage quota
        }
      }
    }
    if (logoutError) throw logoutError;
  }, []);

  const value: AuthContextType = {
    user,
    isLoading,
    isEmailVerified,
    isSupabaseUser,
    register: handleRegister,
    login: handleLogin,
    logout: handleLogout,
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
