// src/context/UserContext.tsx
import { jwtDecode } from "jwt-decode";
import {
  createContext,
  useContext,
  useCallback,
  useState,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { useSignalR } from "../hooks/useSignalR";
import { accountRoles, type AccountRole } from "../services/userRoleService";
import { refreshToken } from "../services/accountService";

export interface User {
  nameid: string;
  name: string;
  email: string;
  role: AccountRole;
  picture?: string;
}

interface DecodedToken extends User {
  exp: number;
}

interface UserContextType {
  user: User | null;
  setAccountUser: (token: string) => void;
  setJwt: (token: string) => void;
  refreshUser: (token: string) => void;
  applyAccountRole: (accountId: string, role: AccountRole) => void;
  loading: boolean;
  logout: () => void;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

export const UserProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const { connection } = useSignalR();
  const refreshing = useRef(false);

  const setAccountUser = useCallback((token: string) => {
    const decoded = jwtDecode<DecodedToken>(token);
    setUser({
      nameid: decoded.nameid,
      name: decoded.name,
      email: decoded.email,
      role: decoded.role,
      picture: decoded.picture,
    });
    localStorage.setItem("jwt", token);
  }, []);

  const refreshSession = useCallback(async (onlyNearExpiry: boolean) => {
    const token = localStorage.getItem("jwt");
    if (!token || refreshing.current) return;
    let secondsLeft: number;
    try {
      secondsLeft = jwtDecode<DecodedToken>(token).exp - Date.now() / 1000;
    } catch {
      return;
    }
    if (onlyNearExpiry && secondsLeft > 60) return;

    refreshing.current = true;
    try {
      const response = await refreshToken();
      if (localStorage.getItem("jwt") === token) setAccountUser(response.token);
    } catch {
      if (secondsLeft <= 0 && localStorage.getItem("jwt") === token) {
        localStorage.removeItem("jwt");
        setUser(null);
      }
    } finally {
      refreshing.current = false;
    }
  }, [setAccountUser]);

  useEffect(() => {
    const storedToken = localStorage.getItem("jwt");
    if (storedToken) {
      try {
        setAccountUser(storedToken);
      } catch {
        localStorage.removeItem("jwt");
      }
    }
    setLoading(false);

    void refreshSession(true);
    const intervalId = window.setInterval(() => void refreshSession(true), 10_000);
    return () => clearInterval(intervalId);
  }, [refreshSession, setAccountUser]);

  const applyAccountRole = (accountId: string, role: AccountRole) => {
    setUser((current) => current?.nameid === accountId ? { ...current, role } : current);
  };

  useEffect(() => {
    if (!connection || !user?.nameid) return;
    const accountId = user.nameid;
    const handleRoleChanged = (role: AccountRole) => {
      if (!accountRoles.includes(role)) return;
      applyAccountRole(accountId, role);
      void refreshSession(false);
    };
    connection.on("AccountRoleChanged", handleRoleChanged);
    return () => connection.off("AccountRoleChanged", handleRoleChanged);
  }, [connection, refreshSession, user?.nameid]);

  const setJwt = (token: string) => {
    localStorage.setItem("jwt", token);
  };

  const logout = () => {
    localStorage.removeItem("jwt");
    setUser(null);
  };

  return (
    <UserContext.Provider
      value={{ user, setAccountUser, refreshUser: setAccountUser, applyAccountRole, loading, setJwt, logout }}
    >
      {children}
    </UserContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useUser = () => {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error("useUser debe usarse dentro de un UserProvider");
  }
  return context;
};
