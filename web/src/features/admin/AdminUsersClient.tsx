"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import {
  createUser,
  listUsers,
  resetPassword,
  setUserActive,
  type DirectoryUser,
} from "@/lib/api";
import { newUserSchema } from "@/lib/schemas/auth";
import { ModalDialog } from "@/components/ModalDialog";
import { useI18n } from "@/lib/i18n";

interface Props {
  initialUsers: DirectoryUser[];
}

export function AdminUsersClient({ initialUsers }: Props) {
  const { lang, tError } = useI18n();
  const [users, setUsers] = useState<DirectoryUser[]>(initialUsers);
  const [showNew, setShowNew] = useState(false);
  const [tempCode, setTempCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<"engineer" | "supervisor">("engineer");

  async function refresh() {
    setUsers(await listUsers());
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const parsed = newUserSchema.safeParse({ id, name, role });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Datos inválidos.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const temporary = await createUser(parsed.data);
      setTempCode(temporary);
      setShowNew(false);
      setId("");
      setName("");
      await refresh();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleReset(userId: string) {
    setBusy(true);
    setError(null);
    try {
      const temporary = await resetPassword(userId);
      setTempCode(temporary);
      await refresh();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive(userId: string, active: boolean) {
    setBusy(true);
    setError(null);
    try {
      const temporary = await setUserActive(userId, active);
      if (temporary) setTempCode(temporary);
      await refresh();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="work-heading flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow">RBAC · {lang === "es" ? "Solo Administrador" : "Admin Only"}</p>
          <h3 className="text-xl font-extrabold">
            {lang === "es" ? "Directorio de Usuarios" : "User Directory"}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setShowNew(true)}
          className="btn-primary flex items-center gap-1.5"
        >
          <Plus size={15} aria-hidden="true" />
          {lang === "es" ? "Nuevo Usuario" : "New User"}
        </button>
      </div>

      {tempCode && (
        <div className="flex flex-wrap items-center justify-between gap-2 border border-kmx-lime bg-kmx-lime-tint p-3 text-xs">
          <span>
            {lang === "es"
              ? "Contraseña temporal generada (vigencia 24h):"
              : "Generated temporary password (24h TTL):"}{" "}
            <strong className="font-mono text-sm">{tempCode}</strong>
          </span>
          <button
            type="button"
            onClick={() => setTempCode(null)}
            className="action px-2 py-1"
          >
            {lang === "es" ? "Ocultar" : "Hide"}
          </button>
        </div>
      )}

      {error !== null && (
        <p role="alert" className="border border-kmx-red bg-kmx-red-tint p-3 text-xs text-kmx-red">
          {tError(error)}
        </p>
      )}

      <div className="border border-kmx-gray-300 bg-white overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="border-b border-kmx-gray-300 bg-kmx-gray-50 text-kmx-gray-600">
            <tr>
              <th className="p-3">ID</th>
              <th className="p-3">{lang === "es" ? "Nombre" : "Name"}</th>
              <th className="p-3">{lang === "es" ? "Rol" : "Role"}</th>
              <th className="p-3">{lang === "es" ? "Estado" : "Status"}</th>
              <th className="p-3 text-right">{lang === "es" ? "Acciones" : "Actions"}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-kmx-gray-300">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-kmx-gray-50">
                <td className="p-3 font-mono font-bold">{u.id}</td>
                <td className="p-3">{u.name}</td>
                <td className="p-3 uppercase">{u.role}</td>
                <td className="p-3 font-semibold">{u.status}</td>
                <td className="p-3 text-right">
                  {u.role === "admin" ? (
                    <span className="text-kmx-gray-600">
                      {lang === "es" ? "Protegido" : "Protected"}
                    </span>
                  ) : (
                    <div className="inline-flex gap-3">
                      {u.status === "active" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleReset(u.id)}
                          className="font-semibold underline"
                        >
                          {lang === "es" ? "Emitir temporal" : "Reset password"}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void handleToggleActive(u.id, u.status !== "active")
                        }
                        className="font-semibold text-kmx-red underline"
                      >
                        {u.status === "active"
                          ? lang === "es"
                            ? "Desactivar"
                            : "Deactivate"
                          : lang === "es"
                            ? "Reactivar"
                            : "Reactivate"}
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ModalDialog
        open={showNew}
        title={lang === "es" ? "Nuevo Usuario" : "Create User"}
        onClose={() => setShowNew(false)}
      >
        <form onSubmit={handleCreate} className="space-y-3">
          <label className="field">
            ID EasyFAB
            <input
              required
              value={id}
              onChange={(e) => setId(e.target.value)}
              placeholder="asantacruz"
            />
          </label>
          <label className="field">
            {lang === "es" ? "Nombre" : "Name"}
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="field">
            {lang === "es" ? "Rol" : "Role"}
            <select
              value={role}
              onChange={(e) =>
                setRole(e.target.value as "engineer" | "supervisor")
              }
            >
              <option value="engineer">Engineer</option>
              <option value="supervisor">Supervisor</option>
            </select>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowNew(false)}
              className="action"
            >
              {lang === "es" ? "Cancelar" : "Cancel"}
            </button>
            <button type="submit" disabled={busy} className="btn-primary">
              {lang === "es" ? "Crear Usuario" : "Create User"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
