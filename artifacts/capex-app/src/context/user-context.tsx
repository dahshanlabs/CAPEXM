import { createContext, useContext, useState, useEffect, type ReactNode } from "react";

export interface ActiveUser {
  id: number;
  name: string;
  role: string;
  department: string | null;
}

interface UserContextValue {
  activeUser: ActiveUser | null;
  setActiveUser: (user: ActiveUser) => void;
  isDepartment: boolean;
  isBudgetController: boolean;
  isFinance: boolean;
  isOwner: boolean;
}

const UserContext = createContext<UserContextValue>({
  activeUser: null,
  setActiveUser: () => {},
  isDepartment: false,
  isBudgetController: false,
  isFinance: false,
  isOwner: false,
});

const STORAGE_KEY = "capex_active_user";

export function UserProvider({ children }: { children: ReactNode }) {
  const [activeUser, setActiveUserState] = useState<ActiveUser | null>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  function setActiveUser(user: ActiveUser) {
    setActiveUserState(user);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
  }

  const role = activeUser?.role ?? "owner";

  return (
    <UserContext.Provider
      value={{
        activeUser,
        setActiveUser,
        isDepartment: role === "department",
        isBudgetController: role === "budget_controller" || role === "owner",
        isFinance: role === "finance" || role === "owner",
        isOwner: role === "owner",
      }}
    >
      {children}
    </UserContext.Provider>
  );
}

export function useActiveUser() {
  return useContext(UserContext);
}
