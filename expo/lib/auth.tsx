// Who is signed in, and the few things that change it.
import { QueryClient, useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { adoptSession, ApiError, dropSession, loadStored, onSignedOut, refreshSession } from "./api/client";
import * as gym from "./api/endpoints";
import type { AuthResponse, User } from "./api/types";
import type { UnitSystem } from "./units";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: (count, error) => count < 1 && error instanceof ApiError && (error.status === 0 || error.status >= 500),
    },
  },
});

type Status = "loading" | "signedOut" | "signedIn" | "unreachable";
interface AuthValue {
  status: Status;
  user: User | null;
  units: UnitSystem;
  signIn: (email: string, password: string) => Promise<void>;
  register: (input: { email: string; password: string; display_name: string; unit_system: UnitSystem }) => Promise<void>;
  signOut: () => Promise<void>;
  signOutEverywhere: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  /** After a password change the service issues a fresh session. */
  adopt: (auth: AuthResponse) => Promise<void>;
  setUser: (user: User) => void;
  retry: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setStatus("loading");
    (async () => {
      const { hasSession } = await loadStored();
      if (!hasSession) return live && setStatus("signedOut");
      try {
        const auth = await refreshSession();
        if (!live) return;
        setUser(auth.user);
        setStatus("signedIn");
      } catch (e) {
        if (!live) return;
        setStatus(e instanceof ApiError && e.status === 401 ? "signedOut" : "unreachable");
      }
    })();
    return () => {
      live = false;
    };
  }, [attempt]);

  useEffect(
    () =>
      onSignedOut(() => {
        setUser(null);
        setStatus("signedOut");
        client.clear();
      }),
    [client],
  );

  const adopt = useCallback(async (auth: AuthResponse) => {
    await adoptSession(auth);
    setUser(auth.user);
    setStatus("signedIn");
  }, []);

  const leave = useCallback(async () => {
    await dropSession(false);
    setUser(null);
    setStatus("signedOut");
    client.clear();
  }, [client]);

  const value = useMemo<AuthValue>(
    () => ({
      status,
      user,
      units: user?.unit_system ?? "metric",
      signIn: async (email, password) => adopt(await gym.auth.login({ email: email.trim(), password })),
      register: async (input) => adopt(await gym.auth.register({ ...input, email: input.email.trim(), display_name: input.display_name.trim() })),
      signOut: async () => {
        // Leaving works even when the server can't be reached.
        await gym.auth.logout().catch(() => undefined);
        await leave();
      },
      signOutEverywhere: async () => {
        await gym.auth.logoutAll();
        await leave();
      },
      deleteAccount: async () => {
        await gym.account.remove();
        await leave();
      },
      adopt,
      setUser,
      retry: () => setAttempt((n) => n + 1),
    }),
    [status, user, adopt, leave],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const v = useContext(AuthContext);
  if (!v) throw new Error("useAuth outside AuthProvider");
  return v;
}
