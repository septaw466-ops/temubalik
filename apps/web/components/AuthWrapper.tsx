"use client";

import { AuthProvider } from "@/components/AuthProvider";
import { ReactNode } from "react";

export function AuthWrapper({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}
