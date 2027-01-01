import { useEffect, useState } from "react";
import { Link } from "react-router";
import ManageUserRoleModal from "../components/modals/ManageUserRoleModal";
import { listPrivilegedAccounts, type ManagedAccount } from "../services/userRoleService";
import { useUser } from "../contexts/UserContext";

const roleStyles = {
  Admin: "bg-violet-950 text-violet-200",
  Mod: "bg-sky-950 text-sky-200",
  User: "bg-neutral-800 text-neutral-200",
};

export default function UserManagementPage() {
  const { user } = useUser();
  const [accounts, setAccounts] = useState<ManagedAccount[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (user?.role !== "Admin") return;
    let active = true;
    setStatus("loading");
    listPrivilegedAccounts().then(
      (data) => {
        if (!active) return;
        setAccounts(data);
        setStatus("ready");
      },
      () => { if (active) setStatus("error"); },
    );
    return () => { active = false; };
  }, [revision, user?.role]);

  const reload = () => setRevision((value) => value + 1);

  return (
    <section className="mx-auto w-full max-w-5xl space-y-5 p-4 sm:p-8">
      <h1 className="text-2xl font-semibold">User management</h1>
      {status === "loading" && <p role="status">Loading privileged users…</p>}
      {status === "error" && (
        <div role="alert" className="space-y-2">
          <p>Could not load privileged users.</p>
          <button type="button" onClick={reload} className="cursor-pointer underline">Try again</button>
        </div>
      )}
      {status === "ready" && (accounts.length === 0 ? <p>No privileged users found.</p> : (
        <div className="overflow-x-auto rounded-xl border border-neutral-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-neutral-900 text-neutral-300">
              <tr>
                <th scope="col" className="px-4 py-3">Username</th>
                <th scope="col" className="px-4 py-3">Email</th>
                <th scope="col" className="px-4 py-3">Role</th>
                <th scope="col" className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800">
              {accounts.map((account) => (
                <tr key={account.id}>
                  <td className="px-4 py-3 font-medium">
                    {account.id === user?.nameid
                      ? <>{account.userName ?? account.id} <span className="text-neutral-400">(you)</span></>
                      : <Link className="hover:underline" to={`/profile/${account.id}`}>{account.userName ?? account.id}</Link>}
                  </td>
                  <td className="px-4 py-3 text-neutral-300">{account.email ?? "Unavailable"}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-1 font-medium ${roleStyles[account.role]}`}>{account.role}</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <ManageUserRoleModal accountId={account.id} account={account} onSaved={reload} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </section>
  );
}
