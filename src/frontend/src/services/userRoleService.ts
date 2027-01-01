import { api } from "./api";

export const accountRoles = ["Admin", "Mod", "User"] as const;
export type AccountRole = (typeof accountRoles)[number];

export interface ManagedAccount {
  id: string;
  userName: string | null;
  email: string | null;
  role: AccountRole;
}

export async function listPrivilegedAccounts(): Promise<ManagedAccount[]> {
  const response = await api.get("/user-roles");
  return response.data;
}

export async function getManagedAccount(accountId: string): Promise<ManagedAccount> {
  const response = await api.get(`/user-roles/${encodeURIComponent(accountId)}`);
  return response.data;
}

export async function changeAccountRole(
  accountId: string,
  role: AccountRole,
  confirmSelfDemotion: boolean,
): Promise<ManagedAccount> {
  const response = await api.put(`/user-roles/${encodeURIComponent(accountId)}`, {
    role,
    confirmSelfDemotion,
  });
  return response.data;
}
