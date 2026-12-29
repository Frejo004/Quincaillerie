import { trpc } from "@/lib/trpc";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { FormEvent, useState } from "react";
import { toast } from "sonner";

const qty = (value: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(value);
const statusLabel: Record<string, string> = { counting: "En cours", draft: "Brouillon", validated: "Validé", cancelled: "Annulé" };

export default function InventoryPage() {
  const utils = trpc.useUtils();
  const workspace = trpc.shop.mine.useQuery();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const detail = trpc.inventory.details.useQuery({ inventoryId: selectedId ?? "00000000-0000-4000-8000-000000000000" }, { enabled: Boolean(selectedId) });
  const start = trpc.inventory.start.useMutation({
    onSuccess: async result => { setSelectedId(result.inventoryId); await utils.shop.mine.invalidate(); toast.success("Inventaire démarré. Le stock théorique a été photographié."); },
    onError: error => toast.error(error.message),
  });
  const validate = trpc.inventory.validate.useMutation({
    onSuccess: async result => { await Promise.all([utils.shop.mine.invalidate(), utils.inventory.details.invalidate()]); toast.success(result.alreadyValidated ? "Cet inventaire était déjà validé." : `Inventaire validé. ${result.adjustedLines} ajustement(s) de stock enregistré(s).`); },
    onError: error => toast.error(error.message),
  });
  const role = workspace.data?.shop.role;
  if (role === "seller") return <section className="page"><h1>Inventaires</h1><div className="notice"><div><strong>Réservé au gérant</strong><span>Seul un gérant peut démarrer, compter et valider un inventaire.</span></div></div></section>;

  if (selectedId && detail.isLoading) return <section className="page" role="status" aria-label="Chargement de l’inventaire">
    <div className="skeleton" style={{ height: 62, maxWidth: 340 }} /><div className="skeleton" style={{ height: 72 }} /><div className="skeleton" style={{ height: 320 }} />
  </section>;

  if (selectedId && detail.data) {
    const session = detail.data.session;
    const missingCount = detail.data.lines.filter(line => line.countedQtyBase === null).length;
    const lineCount = detail.data.lines.length;
    return <section className="page">
      <div><button className="text-button" onClick={() => setSelectedId(null)}><ArrowLeft size={18} aria-hidden /> Tous les inventaires</button>
        <div className="page-heading"><div><h1>Inventaire du {new Date(session.startedAt).toLocaleDateString("fr-FR", { dateStyle: "long" })}</h1><p>Le stock attendu est celui du début du comptage. Saisissez ce qui est réellement présent.</p></div><span className={session.status === "validated" ? "ok-text" : "muted"}>{statusLabel[session.status]}</span></div></div>
      <div className="progress"><span>{lineCount - missingCount} article{lineCount - missingCount > 1 ? "s" : ""} compté{lineCount - missingCount > 1 ? "s" : ""} sur {lineCount}</span><div role="progressbar" aria-label="Articles comptés" aria-valuemin={0} aria-valuemax={lineCount} aria-valuenow={lineCount - missingCount}><i style={{ transform: `scaleX(${1 - missingCount / Math.max(1, lineCount)})` }} /></div></div>
      <div>{detail.data.lines.map(line => <InventoryLineRow key={line.id} line={line} inventoryId={selectedId} readOnly={session.status !== "counting"} />)}</div>
      {session.status === "counting" && <div className="action-bar"><span>{missingCount ? `Il reste ${missingCount} article${missingCount > 1 ? "s" : ""} à compter` : "Tout est compté"}</span><button className="button button-primary" disabled={missingCount > 0 || validate.isPending} onClick={() => { if (window.confirm("Valider cet inventaire ? Le stock sera corrigé pour tous les écarts.")) validate.mutate({ inventoryId: selectedId }); }}>{validate.isPending ? "Validation…" : "Valider l’inventaire"}</button></div>}
    </section>;
  }
  const inventories = workspace.data?.inventories ?? [];
  return <section className="page">
    <div className="page-heading"><div><h1>Inventaires</h1><p>Comptez le stock présent, puis validez. Le stock n’est corrigé qu’à la validation.</p></div>{role === "manager" && <button className="button button-primary" onClick={() => start.mutate({})} disabled={start.isPending}>{start.isPending ? "Démarrage…" : "Nouvel inventaire"}</button>}</div>
    {inventories.length ? <div>{inventories.map(inventory => <button className="row-link" key={inventory.id} onClick={() => setSelectedId(inventory.id)}><span><strong>{new Date(inventory.startedAt).toLocaleDateString("fr-FR", { dateStyle: "long" })}</strong><small>Démarré à {new Date(inventory.startedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}{inventory.note ? `, ${inventory.note}` : ""}</small></span><span className="account"><span className={inventory.status === "validated" ? "ok-text" : ""}>{statusLabel[inventory.status]}</span><ChevronRight size={20} aria-hidden /></span></button>)}</div>
      : <div className="empty"><strong>Aucun inventaire pour le moment</strong><p>Le premier comptage comparera vos quantités réelles au stock enregistré.</p></div>}
  </section>;
}

function InventoryLineRow({ line, inventoryId, readOnly }: { line: any; inventoryId: string; readOnly: boolean }) {
  const utils = trpc.useUtils();
  const [count, setCount] = useState(line.countedQtyBase === null ? "" : String(line.countedQtyBase));
  const [reason, setReason] = useState(line.reason ?? "");
  const save = trpc.inventory.count.useMutation({ onSuccess: async result => { await utils.inventory.details.invalidate(); toast.success(`Comptage enregistré · écart ${result.differenceQtyBase > 0 ? "+" : ""}${qty(result.differenceQtyBase)} ${line.unit}`); }, onError: error => toast.error(error.message) });
  const dirty = count !== (line.countedQtyBase === null ? "" : String(line.countedQtyBase)) || reason !== (line.reason ?? "");
  const submit = (event: FormEvent) => { event.preventDefault(); if (count && dirty && !save.isPending) save.mutate({ inventoryId, lineId: line.id, countedQty: Number(count), reason }); };
  const difference = line.countedQtyBase === null ? null : line.differenceQtyBase;
  return <form className="count-row" onSubmit={submit}>
    <div><strong>{line.productName}</strong><small>Attendu : {qty(line.expectedQtyBase)} {line.unit}</small></div>
    <label className="field">Compté<span className="with-unit"><input type="number" min="0" step="0.001" value={count} disabled={readOnly} onChange={event => setCount(event.target.value)} /><span>{line.unit}</span></span></label>
    <label className="field reason">Motif si écart<input value={reason} maxLength={500} disabled={readOnly} onChange={event => setReason(event.target.value)} /></label>
    <div><small style={{ textAlign: "right" }}>Écart</small><span className={`number ${difference ? "alert-text" : ""}`} style={{ display: "block" }}>{difference === null ? "—" : `${difference > 0 ? "+" : ""}${qty(difference)}`}</span></div>
    {!readOnly && <button className="button button-secondary" disabled={!count || !dirty || save.isPending}>{save.isPending ? "…" : dirty || !count ? "Enregistrer" : "Enregistré"}</button>}
  </form>;
}
