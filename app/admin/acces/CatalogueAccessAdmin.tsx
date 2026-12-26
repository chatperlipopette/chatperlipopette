"use client";

import { useEffect, useState } from "react";

type Role = { id: string; code: string; label: string; can_view_unavailable: boolean; can_request_unavailable: boolean };
type Access = { email: string; role_id: string; expires_at: string | null };
type Data = { roles: Role[]; access: Access[]; customers: string[] };

export default function CatalogueAccessAdmin() {
  const [data, setData] = useState<Data>({ roles: [], access: [], customers: [] });
  const [email, setEmail] = useState("");
  const [roleId, setRoleId] = useState("");
  const [expires, setExpires] = useState("");
  const [roleCode, setRoleCode] = useState("");
  const [roleLabel, setRoleLabel] = useState("");
  const [view, setView] = useState(true);
  const [request, setRequest] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function load() {
    setError("");
    const response = await fetch("/api/admin/catalogue-access", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Chargement impossible.");
    const next = result as Data;
    setData(next);
    if (!roleId && next.roles[0]) setRoleId(next.roles[0].id);
  }

  useEffect(() => { void load().catch(e => setError(e instanceof Error ? e.message : "Erreur.")); }, []);

  async function send(payload: Record<string, unknown>) {
    setBusy(true); setError(""); setSuccess("");
    try {
      const response = await fetch("/api/admin/catalogue-access", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Enregistrement impossible.");
      await load();
      setSuccess("Modification enregistrée.");
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Une erreur est survenue.");
      return false;
    } finally { setBusy(false); }
  }

  async function assign(event: React.FormEvent) {
    event.preventDefault();
    if (await send({ email, role_id: roleId, expires_at: expires ? new Date(expires + "T23:59:59").toISOString() : null })) {
      setEmail(""); setExpires("");
    }
  }

  async function createRole(event: React.FormEvent) {
    event.preventDefault();
    if (await send({ action: "create_role", code: roleCode, label: roleLabel, can_view_unavailable: view, can_request_unavailable: request })) {
      setRoleCode(""); setRoleLabel("");
    }
  }

  async function remove(emailToRemove: string) {
    if (!window.confirm(`Retirer le statut privilégié de ${emailToRemove} ?`)) return;
    setBusy(true); setError(""); setSuccess("");
    try {
      const response = await fetch("/api/admin/catalogue-access", {
        method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: emailToRemove }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Suppression impossible.");
      await load(); setSuccess("Accès privilégié retiré.");
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur."); }
    finally { setBusy(false); }
  }

  const roleName = (id: string) => data.roles.find(r => r.id === id)?.label || "Statut inconnu";

  return (
    <div className="mt-7 space-y-7">
      {error && <p role="alert" className="rounded-xl bg-red-100 p-4 text-red-800">{error}</p>}
      {success && <p role="status" className="rounded-xl bg-green-100 p-4 text-green-800">{success}</p>}

      <section className="rounded-2xl border border-[#EADCB9] bg-white p-5 shadow-sm">
        <h2 className="text-xl font-black">Attribuer un statut à un client</h2>
        <p className="mt-2 text-sm text-gray-600">Saisis l’adresse e-mail utilisée par le client pour se connecter à son compte.</p>
        <form onSubmit={assign} className="mt-4 grid gap-4 md:grid-cols-3">
          <label className="text-sm font-bold">Adresse e-mail du client
            <input required type="email" list="known-customers" value={email} onChange={e => setEmail(e.target.value)} placeholder="client@exemple.fr" className="mt-1 w-full rounded-xl border p-3 font-normal" />
            <datalist id="known-customers">{data.customers.map(value => <option key={value} value={value} />)}</datalist>
          </label>
          <label className="text-sm font-bold">Statut
            <select required value={roleId} onChange={e => setRoleId(e.target.value)} className="mt-1 w-full rounded-xl border p-3 font-normal">
              {data.roles.map(role => <option key={role.id} value={role.id}>{role.label}{role.can_view_unavailable ? " — accès aux jeux indisponibles" : ""}</option>)}
            </select>
          </label>
          <label className="text-sm font-bold">Expiration (facultatif)
            <input type="date" value={expires} onChange={e => setExpires(e.target.value)} className="mt-1 w-full rounded-xl border p-3 font-normal" />
          </label>
          <div className="md:col-span-3"><button disabled={busy || !roleId} className="rounded-xl bg-[#24211B] px-5 py-3 font-bold text-white disabled:opacity-50">{busy ? "Enregistrement…" : "Attribuer le statut"}</button></div>
        </form>
        <p className="mt-3 text-xs text-gray-500">Les adresses proposées proviennent des réservations existantes. Tu peux aussi saisir directement l’adresse d’un client qui n’a pas encore réservé.</p>
      </section>

      <section className="rounded-2xl border border-[#EADCB9] bg-white p-5 shadow-sm">
        <h2 className="text-xl font-black">Créer un statut personnalisé</h2>
        <form onSubmit={createRole} className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="text-sm font-bold">Nom du statut
            <input required value={roleLabel} onChange={e => setRoleLabel(e.target.value)} placeholder="Ex. Ambassadeur" className="mt-1 w-full rounded-xl border p-3 font-normal" />
          </label>
          <label className="text-sm font-bold">Identifiant (sans espace, sans accent)
            <input required pattern="[a-z0-9_-]{2,40}" value={roleCode} onChange={e => setRoleCode(e.target.value.toLowerCase())} placeholder="ambassadeur" className="mt-1 w-full rounded-xl border p-3 font-normal" />
          </label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={view} onChange={e => setView(e.target.checked)} /> Peut voir les jeux indisponibles</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={request} onChange={e => setRequest(e.target.checked)} /> Peut demander leur réservation</label>
          <div className="md:col-span-2"><button disabled={busy} className="rounded-xl border border-[#24211B] px-5 py-3 font-bold disabled:opacity-50">Créer ce statut</button></div>
        </form>
      </section>

      <section>
        <h2 className="text-xl font-black">Clients avec un accès privilégié ({data.access.length})</h2>
        {data.access.length === 0 ? <p className="mt-3 rounded-xl bg-white p-5">Aucun client n’a encore de statut privilégié.</p> : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {data.access.map(item => (
              <article key={item.email} className="rounded-2xl border border-[#EADCB9] bg-white p-4">
                <p className="font-bold">{item.email}</p>
                <p className="mt-1 text-sm text-gray-600">{roleName(item.role_id)}</p>
                <p className="mt-1 text-xs text-gray-500">{item.expires_at ? `Expire le ${new Date(item.expires_at).toLocaleDateString("fr-FR")}` : "Sans date d’expiration"}</p>
                <button disabled={busy} onClick={() => void remove(item.email)} className="mt-3 rounded-lg border border-red-200 px-3 py-2 text-sm font-bold text-red-700 disabled:opacity-50">Retirer l’accès</button>
              </article>
            ))}
          </div>
        )}
      </section>
      <section className="rounded-xl bg-blue-50 p-4 text-sm text-blue-900">
        <strong>Fonctionnement :</strong> après attribution du statut, le client doit se connecter au catalogue avec cette même adresse e-mail. S’il est déjà connecté, il doit actualiser la page. Les droits « voir » et « demander » sont contrôlés par le serveur.
      </section>
    </div>
  );
}
