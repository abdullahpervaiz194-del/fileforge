"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { AuthModal } from "./AuthModal";

export interface ClientUser {
  id: string;
  email: string;
  name: string;
  role: "admin" | "user";
  provider?: "credentials" | "google";
  avatar?: string;
}

interface AuthContextValue {
  user: ClientUser | null;
  loading: boolean;
  googleConfigured: boolean;
  openAuthModal: (tab?: "signin" | "signup") => void;
  closeAuthModal: () => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ClientUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [googleConfigured, setGoogleConfigured] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<"signin" | "signup">("signin");

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user ?? null);
        setGoogleConfigured(Boolean(data.providers?.google));
      }
    } catch {
      // ignore network error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const openAuthModal = useCallback((tab: "signin" | "signup" = "signin") => {
    setModalTab(tab);
    setModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setModalOpen(false);
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth", { method: "DELETE" });
    setUser(null);
    window.location.reload();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        googleConfigured,
        openAuthModal,
        closeAuthModal,
        refreshUser,
        logout,
      }}
    >
      {children}
      {modalOpen && (
        <AuthModal
          initialTab={modalTab}
          googleConfigured={googleConfigured}
          onClose={closeAuthModal}
          onSuccess={async () => {
            await refreshUser();
            setModalOpen(false);
          }}
        />
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
