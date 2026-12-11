"use client";

import { createContext, useContext, useCallback, useEffect, useState, ReactNode } from "react";
import { User, login, logout, register, getSession } from "@/lib/auth";

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  register: (
    nama: string,
    email: string,
    password: string,
    nomorTelepon?: string
  ) => Promise<{ success: boolean; error?: string }>;
  login: (
    email: string,
    password: string
  ) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Hydration-safe: only read localStorage after mount (client-side).
  // Server and initial client render both start with user=null, isLoading=true,
  // so there is no hydration mismatch.
  useEffect(() => {
    const sessionUser = getSession();
    setUser(sessionUser);
    setIsLoading(false);
  }, []);

  const handleRegister = useCallback(
    async (
      nama: string,
      email: string,
      password: string,
      nomorTelepon?: string
    ) => {
      const result = await register(nama, email, password, nomorTelepon);
      if (result.success && result.user) {
        setUser(result.user);
        try {
          localStorage.setItem(
            "temubalik_session",
            JSON.stringify({ user: result.user })
          );
        } catch {
          // Silently ignore storage quota errors
        }
      }
      return result;
    },
    []
  );

  const handleLogin = useCallback(
    async (email: string, password: string) => {
      const result = await login(email, password);
      if (result.success && result.user) {
        setUser(result.user);
      }
      return result;
    },
    []
  );

  const handleLogout = useCallback(() => {
    logout();
    setUser(null);
  }, []);

  const value: AuthContextType = {
    user,
    isLoading,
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
