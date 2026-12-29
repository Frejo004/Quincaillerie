import { trpc } from "@/lib/trpc";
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
  const [counted, setCounted] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const open = trpc.cash.open.useMutation({ onSuccess: async () => { await utils.shop.mine.invalidate(); toast.success("Caisse ouverte."); }, onError: error => toast.error(error.message) });
  const close = trpc.cash.close.useMutation({ onSuccess: async result => { await utils.shop.mine.invalidate(); toast.success(`Caisse clôturée. Écart : ${fmt(Math.abs(result.differenceFcfa))}${result.differenceFcfa < 0 ? " en moins" : result.differenceFcfa > 0 ? " en plus" : ""}.`); }, onError: error => toast.error(error.message) });
  const paidCash = summary.data?.find(item => item.method === "cash")?.amountFcfa ?? 0;
  const expectedCash = (session?.openingCashFcfa ?? 0) + paidCash;
  const allPayments = summary.data?.reduce((total, line) => total + line.amountFcfa, 0) ?? 0;
  const submitOpen = (event: FormEvent) => { event.preventDefault(); open.mutate({ openingCashFcfa: Math.round(opening) }); };
  const submitClose = (event: FormEvent) => { event.preventDefault(); close.mutate({ sessionId: session!.id, countedCashFcfa: Math.round(counted ?? 0), differenceReason: reason.trim() || undefined }); };

  const difference = counted === null ? 0 : counted - expectedCash;
  const figure = (label: string, value: number, className = "") => <div className={`figure ${className}`}><span>{label}</span><span className="number">{new Intl.NumberFormat("fr-FR").format(value)} <small>FCFA</small></span></div>;

  if (!session) return <section className="page">
    <div className="page-heading"><div><h1>Ouvrir la caisse</h1><p>Comptez les espèces présentes au départ. Les ventes s’ajouteront à cette session jusqu’à la clôture.</p></div></div>
    <form className="stack" style={{ maxWidth: 420 }} onSubmit={submitOpen}>
      <label className="field">Espèces de départ (FCFA)<input type="number" min="0" step="1" autoFocus value={opening} onChange={event => setOpening(Math.max(0, Number(event.target.value) || 0))} /><small>Laissez 0 si le tiroir est vide.</small></label>
      <button className="button button-primary" disabled={open.isPending}>{open.isPending ? "Ouverture…" : "Ouvrir la caisse"}</button>
    </form>
  </section>;

  return <section className="page">
    <div className="page-heading"><div><h1>Caisse</h1><p>Ouverte le {new Date(session.openedAt).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" })}</p></div></div>
    <div className="figures">{figure("Espèces attendues dans le tiroir", expectedCash, "strong")}{figure("Fond de départ", session.openingCashFcfa)}{figure("Total encaissé, tous modes", allPayments)}</div>
    <div className="columns">
      <div><div className="section-heading"><h2>Encaissé par mode de paiement</h2></div>
        {summary.data?.length ? summary.data.map(row => <div className="pair" key={row.method}><span>{methods[row.method] ?? row.method}</span><span className="number">{fmt(row.amountFcfa)}</span></div>) : <div className="empty"><p>Aucun paiement dans cette session pour le moment.</p></div>}</div>
      <form className="stack" onSubmit={submitClose}>
        <div className="section-heading"><h2>Clôturer la caisse</h2></div>
        <label className="field">Espèces comptées (FCFA)<input type="number" min="0" step="1" required value={counted ?? ""} onChange={event => setCounted(event.target.value === "" ? null : Math.max(0, Number(event.target.value) || 0))} /></label>
        {counted !== null && <div className="pair"><span>Écart</span><span className={`number ${difference ? "alert-text" : "ok-text"}`}>{difference > 0 ? "+" : ""}{fmt(difference)}</span></div>}
        {difference !== 0 && <label className="field">Motif de l’écart<textarea required maxLength={500} value={reason} onChange={event => setReason(event.target.value)} placeholder="Ex. erreur de rendu de monnaie" /></label>}
        <button className="button button-primary" disabled={close.isPending || summary.isLoading}>{close.isPending ? "Clôture…" : "Clôturer la caisse"}</button>
      </form>
    </div>
  </section>;
}
