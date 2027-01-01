import { useEffect, useId, useState } from "react";
import BaseModal from "./BaseModal";
import { useUser } from "../../contexts/UserContext";
import {
  accountRoles,
  changeAccountRole,
  getManagedAccount,
  type AccountRole,
  type ManagedAccount,
} from "../../services/userRoleService";
import {
  generateProblemDetailsErrorToast,
  generateSuccessToast,
} from "../../utils/toastGenerator";

interface Props {
  accountId: string;
  account?: ManagedAccount;
  onSaved?: () => void;
}

export default function ManageUserRoleModal({ accountId, account, onSaved }: Props) {
  const { user, applyAccountRole } = useUser();
  const [isOpen, setIsOpen] = useState(false);
  const [profileAccount, setProfileAccount] = useState<ManagedAccount>();
  const [role, setRole] = useState<AccountRole>();
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const roleFieldId = useId();
  const current = account ?? profileAccount;
  const selfDemotion = user?.nameid === accountId && current?.role === "Admin" && role !== "Admin";

  useEffect(() => {
    if (account) return;
    let active = true;
    getManagedAccount(accountId).then(
      (data) => { if (active) setProfileAccount(data); },
      () => { if (active) setLoadError(true); },
    );
    return () => { active = false; };
  }, [account, accountId, attempt]);

  async function save() {
    if (!current || !role || role === current.role || (selfDemotion && !confirmed) || saving) return;

    setSaving(true);
    try {
      const updated = await changeAccountRole(accountId, role, selfDemotion && confirmed);
      if (!account) setProfileAccount(updated);
      applyAccountRole(updated.id, updated.role);
      generateSuccessToast(`Role changed to ${updated.role}.`);
      setIsOpen(false);
      onSaved?.();
    } catch (error) {
      generateProblemDetailsErrorToast(error, "Could not change the user's role.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <BaseModal
      blurBackground
      title={current?.userName ? `Manage role for ${current.userName}` : "Manage role"}
      openButtonContent={account ? "Manage role" : `Manage role${current ? ` · ${current.role}` : ""}`}
      openButtonClassname="cursor-pointer rounded-lg border border-neutral-700 px-3 py-2 text-sm hover:bg-neutral-800"
      isOpen={isOpen}
      setIsOpen={(open) => {
        if (saving) return;
        setRole(current?.role);
        setConfirmed(false);
        setIsOpen(open);
      }}
      footerButtons={current && (
        <button
          type="button"
          disabled={saving || !role || role === current.role || (selfDemotion && !confirmed)}
          onClick={() => void save()}
          className="rounded-2xl bg-sky-700 px-3 py-2 text-white enabled:cursor-pointer enabled:hover:bg-sky-600 disabled:opacity-50"
        >
          {saving ? "Saving…" : "Confirm role change"}
        </button>
      )}
    >
      {current ? (
        <div className="space-y-3 text-left">
          <p>Current role <strong className="ml-2">{current.role}</strong></p>
          <label htmlFor={roleFieldId} className="block text-sm">New role</label>
          <select
            id={roleFieldId}
            value={role ?? current.role}
            disabled={saving}
            onChange={(event) => {
              setRole(accountRoles.find((option) => option === event.target.value));
              setConfirmed(false);
            }}
            className="w-full rounded-lg border border-neutral-600 bg-neutral-800 p-2"
          >
            {accountRoles.map((option) => <option key={option}>{option}</option>)}
          </select>
          {selfDemotion && role && (
            <label className="flex items-start gap-2 rounded-lg bg-amber-950 p-3 text-sm text-amber-100">
              <input type="checkbox" checked={confirmed} disabled={saving}
                onChange={(event) => setConfirmed(event.target.checked)} />
              I understand that this removes my administrator access.
            </label>
          )}
        </div>
      ) : loadError ? (
        <div role="alert">
          <p>Could not load the current role.</p>
          <button className="cursor-pointer underline" onClick={() => {
            setLoadError(false);
            setAttempt((value) => value + 1);
          }}>Try again</button>
        </div>
      ) : <p role="status">Loading role…</p>}
    </BaseModal>
  );
}
