import { trpc } from "@/lib/trpc";
import { ArrowLeft, Check, ClipboardCheck, ClipboardList, Plus, RefreshCw } from "lucide-react";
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
  if (role === "seller") return <section className="page-stack"><div className="page-heading"><div><p className="eyebrow">STOCK & CONTRÔLE</p><h1>Inventaires</h1></div></div><div className="notice notice-neutral"><ClipboardList size={20}/><div><strong>Validation réservée au gérant</strong><span>Un gérant peut démarrer, compter et valider un inventaire. Demandez-lui l’accès à cette fonction.</span></div></div></section>;

  if (selectedId && detail.isLoading) return <section className="page-stack" role="status" aria-label="Chargement de l’inventaire">
    <div className="skeleton" style={{ height: 62, maxWidth: 340 }} /><div className="skeleton" style={{ height: 72 }} /><div className="skeleton" style={{ height: 320 }} />
  </section>;

  if (selectedId && detail.data) {
    const session = detail.data.session;
    const missingCount = detail.data.lines.filter(line => line.countedQtyBase === null).length;
    return <section className="page-stack">
      <div className="page-heading"><div><button className="back-button" onClick={() => setSelectedId(null)}><ArrowLeft size={16}/> Retour aux inventaires</button><p className="eyebrow">COMPTAGE PHYSIQUE</p><h1>Inventaire</h1><p className="muted">Le stock théorique est celui du début du comptage. Saisissez le nombre réellement présent.</p></div><span className={`status-badge ${session.status === "validated" ? "status-green" : "status-amber"}`}><i/>{statusLabel[session.status]}</span></div>
      <div className="inventory-summary"><div><span>Articles à compter</span><strong>{detail.data.lines.length}</strong></div><div><span>Comptages manquants</span><strong className={missingCount ? "text-amber" : "text-green"}>{missingCount}</strong></div><div><span>Démarré le</span><strong>{new Date(session.startedAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}</strong></div></div>
      <div className="progress-track" role="progressbar" aria-label="Articles comptés" aria-valuemin={0} aria-valuemax={detail.data.lines.length} aria-valuenow={detail.data.lines.length - missingCount}><i style={{ transform: `scaleX(${1 - missingCount / Math.max(1, detail.data.lines.length)})` }} /></div>
      <div className="panel"><div className="panel-heading"><div><p className="eyebrow">SAISIE DES QUANTITÉS</p><h2>Articles de la boutique</h2></div><span className="subtle-label">{detail.data.lines.length} lignes</span></div><div className="inventory-list">{detail.data.lines.map(line => <InventoryLineRow key={line.id} line={line} inventoryId={selectedId} readOnly={session.status !== "counting"} />)}</div></div>
      {session.status === "counting" && <div className="sticky-action-bar"><span>{missingCount ? `${missingCount} article(s) restent à compter` : "Tous les articles sont comptés"}</span><button className="button button-primary" disabled={missingCount > 0 || validate.isPending} onClick={() => { if (window.confirm("Valider cet inventaire et enregistrer tous les ajustements de stock ?")) validate.mutate({ inventoryId: selectedId }); }}><ClipboardCheck size={17}/>{validate.isPending ? "Validation…" : "Valider l’inventaire"}</button></div>}
    </section>;
  }
  const inventories = workspace.data?.inventories ?? [];
  return <section className="page-stack">
    <div className="page-heading"><div><p className="eyebrow">STOCK & CONTRÔLE</p><h1>Inventaires</h1><p className="muted">Comptez le stock physique, expliquez les écarts et validez les corrections.</p></div>{role === "manager" && <button className="button button-primary" onClick={() => start.mutate({})} disabled={start.isPending}><Plus size={17}/>{start.isPending ? "Démarrage…" : "Nouvel inventaire"}</button>}</div>
    <div className="notice notice-neutral"><ClipboardCheck size={19}/><div><strong>Le stock n’est ajusté qu’à la validation</strong><span>Chaque écart validé devient un mouvement daté et attribué au gérant. Le comptage peut être enregistré progressivement.</span></div></div>
    <div className="panel"><div className="panel-heading"><div><p className="eyebrow">HISTORIQUE</p><h2>Inventaires récents</h2></div><button className="icon-button" onClick={() => workspace.refetch()} aria-label="Actualiser"><RefreshCw size={16}/></button></div>{inventories.length ? <div className="inventory-history">{inventories.map(inventory => <button className="history-card" key={inventory.id} onClick={() => setSelectedId(inventory.id)}><div className="history-icon"><ClipboardList size={19}/></div><div className="history-copy"><strong>Inventaire du {new Date(inventory.startedAt).toLocaleDateString("fr-FR", { dateStyle: "long" })}</strong><small>{inventory.note || "Comptage général"} · {new Date(inventory.startedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</small></div><span className={`status-badge ${inventory.status === "validated" ? "status-green" : "status-amber"}`}><i/>{statusLabel[inventory.status]}</span></button>)}</div> : <div className="empty-state"><div className="empty-icon"><ClipboardList size={25}/></div><strong>Aucun inventaire pour le moment</strong><p>Démarrez un inventaire pour comparer vos quantités physiques au stock enregistré.</p>{role === "manager" && <button className="button button-primary" onClick={() => start.mutate({})} disabled={start.isPending}><Plus size={16}/> Démarrer le premier inventaire</button>}</div>}</div>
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
  return <form className="inventory-line" onSubmit={submit}><div className="inventory-line-product"><div className="product-initial">{line.productName.slice(0, 1).toUpperCase()}</div><div><strong>{line.productName}</strong><small>Stock théorique : {qty(line.expectedQtyBase)} {line.unit}</small></div></div><div className="count-entry"><label>Quantité comptée<div className="count-input-wrap"><input type="number" min="0" step="0.001" value={count} disabled={readOnly} onChange={event => setCount(event.target.value)} placeholder="0"/><span>{line.unit}</span></div></label></div>{!readOnly && <label className="reason-entry">Motif si écart<input value={reason} onChange={event => setReason(event.target.value)} placeholder="Optionnel"/></label>}<div className="difference-box"><small>Écart</small><strong className={difference === null ? "muted" : difference < 0 ? "text-red" : difference > 0 ? "text-green" : "text-muted"}>{difference === null ? "—" : `${difference > 0 ? "+" : ""}${qty(difference)}`}</strong></div>{!readOnly && <button className="button button-secondary save-count" disabled={!count || !dirty || save.isPending}>{save.isPending ? "…" : <><Check size={15}/> {dirty || !count ? "Enregistrer" : "Enregistré"}</>}</button>}</form>;
}
