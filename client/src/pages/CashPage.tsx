import { trpc } from "@/lib/trpc";
import { ArrowDownLeft, Banknote, Check, CircleDollarSign, Clock3, LockKeyhole, Wallet } from "lucide-react";
import { FormEvent, useState } from "react";
import { toast } from "sonner";

const fmt = (value: number) => `${new Intl.NumberFormat("fr-FR").format(value)} FCFA`;
const methods: Record<string, string> = { cash: "Espèces", mobile_money: "Mobile Money", bank_transfer: "Virement", cheque: "Chèque" };

export default function CashPage() {
  const utils = trpc.useUtils();
  const workspace = trpc.shop.mine.useQuery();
  const session = workspace.data?.cashSession;
  const summary = trpc.cash.summary.useQuery({ sessionId: session?.id ?? "00000000-0000-4000-8000-000000000000" }, { enabled: Boolean(session) });
  const [opening, setOpening] = useState(0);
  const [counted, setCounted] = useState(0);
  const [reason, setReason] = useState("");
  const open = trpc.cash.open.useMutation({ onSuccess: async () => { await utils.shop.mine.invalidate(); toast.success("Caisse ouverte."); }, onError: error => toast.error(error.message) });
  const close = trpc.cash.close.useMutation({ onSuccess: async result => { await utils.shop.mine.invalidate(); toast.success(`Caisse clôturée. Écart : ${fmt(Math.abs(result.differenceFcfa))}${result.differenceFcfa < 0 ? " en moins" : result.differenceFcfa > 0 ? " en plus" : ""}.`); }, onError: error => toast.error(error.message) });
  const paidCash = summary.data?.find(item => item.method === "cash")?.amountFcfa ?? 0;
  const expectedCash = (session?.openingCashFcfa ?? 0) + paidCash;
  const allPayments = summary.data?.reduce((total, line) => total + line.amountFcfa, 0) ?? 0;
  const submitOpen = (event: FormEvent) => { event.preventDefault(); open.mutate({ openingCashFcfa: Math.round(opening) }); };
  const submitClose = (event: FormEvent) => { event.preventDefault(); close.mutate({ sessionId: session!.id, countedCashFcfa: Math.round(counted), differenceReason: reason.trim() || undefined }); };

  return <section className="page-stack">
    <div className="page-heading"><div><p className="eyebrow">SUIVI DES ENCAISSEMENTS</p><h1>Caisse</h1><p className="muted">Une session de caisse est suivie séparément pour chaque utilisateur.</p></div>{session && <span className="status-badge status-green"><i/> Session ouverte</span>}</div>
    {!session ? <div className="cash-open-layout"><div className="cash-intro-card"><div className="cash-large-icon"><Wallet size={25}/></div><p className="eyebrow">NOUVELLE SESSION</p><h2>Préparez votre caisse</h2><p>Indiquez les espèces présentes au départ. Les encaissements des ventes seront ajoutés à cette session et totalisés à la clôture.</p><div className="cash-note"><Clock3 size={17}/><span>Ouverture et clôture sont horodatées et associées à votre compte.</span></div></div><form className="panel cash-open-form" onSubmit={submitOpen}><div className="panel-heading"><div><p className="eyebrow">OUVERTURE</p><h2>Fond de caisse</h2></div><Banknote size={22} className="brand-orange"/></div><label className="form-field"><span>Espèces de départ (FCFA)</span><input type="number" min="0" step="1" value={opening} onChange={event => setOpening(Math.max(0, Number(event.target.value) || 0))}/></label><p className="muted">Entrez 0 si la caisse démarre sans espèces.</p><button className="button button-primary full" disabled={open.isPending}><Wallet size={17}/>{open.isPending ? "Ouverture…" : "Ouvrir la caisse"}</button></form></div> : <>
      <div className="cash-summary-grid"><div className="cash-summary-card"><span><Banknote size={16}/> Fond de caisse</span><strong>{fmt(session.openingCashFcfa)}</strong><small>À l’ouverture de la session</small></div><div className="cash-summary-card"><span><ArrowDownLeft size={16}/> Espèces encaissées</span><strong>{fmt(paidCash)}</strong><small>Ventes liées à cette caisse</small></div><div className="cash-summary-card cash-total-card"><span><CircleDollarSign size={16}/> Espèces attendues</span><strong>{fmt(expectedCash)}</strong><small>Fond + espèces encaissées</small></div><div className="cash-summary-card"><span><Wallet size={16}/> Tous paiements</span><strong>{fmt(allPayments)}</strong><small>Espèces, Mobile Money, virement, chèque</small></div></div>
      <div className="cash-lower-grid"><div className="panel"><div className="panel-heading"><div><p className="eyebrow">RÉCAPITULATIF</p><h2>Total encaissé par mode</h2></div></div>{summary.data?.length ? <div className="cash-mode-list">{summary.data.map(row => <div className="cash-mode-row" key={row.method}><span>{methods[row.method] ?? row.method}</span><strong>{fmt(row.amountFcfa)}</strong></div>)}</div> : <div className="compact-empty">Aucun paiement enregistré dans cette session pour le moment.</div>}<div className="cash-mode-row cash-mode-total"><span>Espèces attendues en tiroir</span><strong>{fmt(expectedCash)}</strong></div></div>
        <form className="panel close-cash-form" onSubmit={submitClose}><div className="panel-heading"><div><p className="eyebrow">FIN DE SESSION</p><h2>Clôturer la caisse</h2></div><LockKeyhole size={21} className="brand-orange"/></div><label className="form-field"><span>Espèces réellement comptées (FCFA)</span><input type="number" min="0" step="1" value={counted} onChange={event => setCounted(Math.max(0, Number(event.target.value) || 0))}/></label><div className="expected-note"><span>Montant espèces attendu</span><strong>{fmt(expectedCash)}</strong></div>{counted !== expectedCash && <label className="form-field"><span>Motif de l’écart *</span><textarea required maxLength={500} value={reason} onChange={event => setReason(event.target.value)} placeholder="Ex. monnaie rendue, erreur de comptage…"/></label>}<button className="button button-primary full" disabled={close.isPending}><Check size={17}/>{close.isPending ? "Clôture…" : "Clôturer la caisse"}</button><p className="muted small-copy">La clôture de cette session ne supprime ni la caisse ni les opérations.</p></form></div>
      <div className="notice notice-neutral"><Clock3 size={18}/><div><strong>Session ouverte depuis {new Date(session.openedAt).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })}</strong><span>Les ventes créées pendant cette session y sont rattachées.</span></div></div>
    </>}
  </section>;
}
