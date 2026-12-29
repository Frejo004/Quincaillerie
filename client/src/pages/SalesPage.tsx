import { useAuth } from "@/_core/hooks/useAuth";
import Modal from "@/components/Modal";
import QuantityInput from "@/components/QuantityInput";
import { emptyDraft, newTender, useSaleDraft, type CartItem, type SalePayload, type Tender } from "@/hooks/useSaleDraft";
import { trpc } from "@/lib/trpc";
import { resolveScan, searchProducts } from "@shared/text";
import { ChevronDown, Minus, Plus, Search, Trash2 } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Link } from "wouter";

const fmt = (value: number) => `${new Intl.NumberFormat("fr-FR").format(value)} FCFA`;
const qty = (value: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(value);
const METHODS: [Tender["method"], string][] = [["cash", "Espèces"], ["mobile_money", "Mobile Money"], ["bank_transfer", "Virement"], ["cheque", "Chèque"]];
const UNDO_TOAST = "panier-annuler";
const sameLine = (a: CartItem, b: CartItem) => a.productId === b.productId && a.unitId === b.unitId;

type Receipt = { receiptNo: string; totalFcfa: number; paidFcfa: number; creditFcfa: number };

function devicePrefix() {
  const key = "quincaillerie-device-prefix";
  let value = localStorage.getItem(key);
  if (!value) { value = `WEB-${crypto.randomUUID().slice(0, 4).toUpperCase()}`; localStorage.setItem(key, value); }
  return value;
}

export default function SalesPage() {
  const utils = trpc.useUtils();
  const { user } = useAuth();
  const workspace = trpc.shop.mine.useQuery();
  const products = workspace.data?.products ?? [];
  type Product = (typeof products)[number];
  const searchInput = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [showOptions, setShowOptions] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<Receipt | null>(null);
  const { draft, setDraft, patch } = useSaleDraft(user?.id ?? 0);
  const { cart, customerName, creditOnly, tenders, pending } = draft;

  const sale = trpc.sales.create.useMutation({
    onSuccess: async result => {
      setDraft(emptyDraft());
      setShowOptions(false);
      setLastReceipt(result);
      if (result.replayed) toast.success("Vente déjà enregistrée, aucun doublon créé.");
      await utils.shop.mine.invalidate();
    },
    onError: error => {
      // Sans réponse du serveur, la vente est peut-être enregistrée : on la garde figée pour la renvoyer à l'identique.
      if (!error.data) return;
      patch({ pending: null });
      toast.error(error.message);
    },
  });

  const found = useMemo(() => searchProducts(products, search), [products, search]);
  const matches = found.slice(0, 24);
  const subtotal = cart.reduce((sum, item) => sum + Math.round(item.quantity * item.unitPriceFcfa), 0);
  const discountFcfa = Math.min(draft.discountFcfa, subtotal);
  const total = subtotal - discountFcfa;
  // Un paiement unique sans montant saisi couvre tout le total.
  const amountOf = (tender: Tender) => tender.amountFcfa ?? (tenders.length === 1 ? total : 0);
  const tenderTotal = creditOnly ? 0 : tenders.reduce((sum, tender) => sum + amountOf(tender), 0);
  const credit = total - tenderTotal;
  const sessionOpen = Boolean(workspace.data?.cashSession);
  const optionsInUse = discountFcfa > 0 || Boolean(customerName) || creditOnly || tenders.length > 1 || credit > 0;
  // Une dette sans nom ne pourrait pas être réclamée.
  const missingCustomer = cart.length > 0 && credit > 0 && !customerName.trim();
  const optionsVisible = showOptions || optionsInUse;
  const locked = Boolean(pending);

  const setCart = (update: (cart: CartItem[]) => CartItem[]) => setDraft(current => ({ ...current, cart: update(current.cart) }));
  const updateLine = (line: CartItem, quantity: number) =>
    setCart(current => current.map(item => sameLine(item, line) ? { ...item, quantity: Number(quantity.toFixed(3)) } : item));
  const removeLines = (removed: CartItem[], message: string) => {
    setCart(current => current.filter(item => !removed.some(line => sameLine(line, item))));
    toast(message, {
      id: UNDO_TOAST, duration: 8000,
      action: { label: "Annuler", onClick: () => setCart(current => [...current, ...removed.filter(line => !current.some(item => sameLine(line, item)))]) },
    });
  };
  const updateTender = (key: string, values: Partial<Tender>) =>
    patch({ tenders: tenders.map(tender => tender.idempotencyKey === key ? { ...tender, ...values } : tender) });

  const addItem = (product: Product) => {
    if (locked) return;
    const unit = product.units.find(entry => entry.defaultForSale) ?? product.units[0];
    const line: CartItem = {
      productId: product.id, name: product.name, quantity: 1, unitId: unit?.id, unitName: unit?.unitName ?? product.baseUnit,
      baseQtyPerUnit: Number(unit?.baseQtyPerUnit ?? 1), unitPriceFcfa: product.salePriceFcfa,
    };
    setCart(current => current.some(item => sameLine(item, line))
      ? current.map(item => sameLine(item, line) ? { ...item, quantity: Number((item.quantity + 1).toFixed(3)) } : item)
      : [...current, line]);
    setSearch("");
    searchInput.current?.focus();
  };
  // Un lecteur de code-barres tape le code puis la touche Entrée.
  const submitSearch = () => {
    if (!search.trim()) return;
    const product = resolveScan(products, search);
    if (product) return addItem(product);
    searchInput.current?.select();
    toast.error(matches.length ? "Plusieurs articles correspondent : touchez le bon." : `Aucun article pour « ${search.trim()} ».`);
  };

  const send = (payload: SalePayload) => { toast.dismiss(UNDO_TOAST); patch({ pending: payload }); sale.mutate(payload); };
  const submitSale = () => send({
    idempotencyKey: draft.idempotencyKey,
    receiptNo: `${devicePrefix()}-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${draft.idempotencyKey.slice(0, 6).toUpperCase()}`,
    customerName: customerName.trim() || undefined, discountFcfa,
    items: cart.map(item => ({ productId: item.productId, quantity: String(item.quantity), unitId: item.unitId, unitPriceFcfa: item.unitPriceFcfa })),
    payments: creditOnly ? [] : tenders.map(tender => ({ ...tender, amountFcfa: amountOf(tender), reference: tender.reference.trim() || undefined })).filter(payment => payment.amountFcfa > 0),
  });
  const closeReceipt = () => { setLastReceipt(null); setTimeout(() => searchInput.current?.focus()); };
  const shareReceipt = (receipt: Receipt) => {
    const text = `Reçu non fiscal ${receipt.receiptNo}\nTotal : ${fmt(receipt.totalFcfa)}\nPayé : ${fmt(receipt.paidFcfa)}\nCrédit restant : ${fmt(receipt.creditFcfa)}\n${workspace.data?.shop.name ?? ""}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  const single = !creditOnly && tenders.length === 1 ? tenders[0] : null;
  const reference = (tender: Tender) => tender.method === "mobile_money" && <input className="control" aria-label="Référence Mobile Money" placeholder="Référence Mobile Money (obligatoire)" maxLength={120} value={tender.reference} onChange={event => updateTender(tender.idempotencyKey, { reference: event.target.value })} />;
  const amount = (tender: Tender) => <input className="control" aria-label="Montant encaissé" type="number" min="0" step="1" value={amountOf(tender)} onChange={event => updateTender(tender.idempotencyKey, { amountFcfa: Math.max(0, Math.round(Number(event.target.value) || 0)) })} />;
  const totalText = new Intl.NumberFormat("fr-FR").format(total);

  return <section className="sale">
    <div className="sale-search">
      <h1 className="sr-only">Vente</h1>
      {locked && !sale.isPending && <div className="notice notice-warning" role="alert"><div><strong>Le serveur n’a pas confirmé la vente</strong><span>Renvoyez-la : si elle est déjà enregistrée, aucun doublon ne sera créé.</span></div><button className="button button-primary" onClick={() => send(pending!)}>Renvoyer la vente</button></div>}
      {!sessionOpen && <div className="notice notice-warning"><div><strong>Ouvrez la caisse avant de vendre</strong><span>Votre panier est conservé pendant ce temps.</span></div><Link className="button button-primary" href="/cash">Ouvrir la caisse</Link></div>}
      <form className="search" onSubmit={event => { event.preventDefault(); submitSearch(); }}>
        <Search size={24} aria-hidden />
        <input id="sale-search" ref={searchInput} autoFocus autoComplete="off" value={search} onChange={event => setSearch(event.target.value)} placeholder="Nom ou code-barres" aria-label="Rechercher ou scanner un article" />
        <small>Entrée pour ajouter</small>
      </form>
    </div>

    <aside className="sale-ticket" aria-label="Ticket"><fieldset disabled={locked}>
      <div className="total"><div><span>À payer</span><button className="text-button" disabled={!cart.length} onClick={() => removeLines(cart, "Panier vidé.")}>Vider</button></div>
        <span className={`number ${totalText.length > 8 ? "long" : ""}`} aria-live="polite">{totalText}<small>FCFA</small></span></div>
      <div className="ticket-lines">{!cart.length ? <div className="empty"><p>Scannez ou touchez un article pour commencer.</p></div> : cart.map(item => {
        const stock = products.find(product => product.id === item.productId)?.stockQty ?? 0;
        const lineTotal = Math.round(item.quantity * item.unitPriceFcfa);
        const remove = () => removeLines([item], `${item.name} retiré du panier.`);
        return <div className="ticket-line" key={`${item.productId}-${item.unitId}`}>
          <div>
            <div className="name"><strong>{item.name}</strong><small>{fmt(item.unitPriceFcfa)} / {item.unitName}</small></div>
            <div className="stepper">
              <button aria-label={item.quantity <= 1 ? `Retirer ${item.name}` : `Diminuer ${item.name}`} onClick={() => item.quantity <= 1 ? remove() : updateLine(item, item.quantity - 1)}>{item.quantity <= 1 ? <Trash2 size={19} /> : <Minus size={20} />}</button>
              <QuantityInput label={`Quantité de ${item.name}`} value={item.quantity} onChange={quantity => updateLine(item, quantity)} />
              <button aria-label={`Augmenter ${item.name}`} onClick={() => updateLine(item, item.quantity + 1)}><Plus size={20} /></button>
            </div>
            <span className="number value-flash" key={lineTotal}>{new Intl.NumberFormat("fr-FR").format(lineTotal)}</span>
          </div>
          {item.quantity * item.baseQtyPerUnit > stock && <p className="alert-text">Stock enregistré : {qty(stock)}. Vérifiez la quantité.</p>}
        </div>;
      })}</div>

      <div className="checkout">
        {single && <>
          <div className="methods" role="group" aria-label="Mode de paiement">{METHODS.map(([method, label]) => <button key={method} aria-pressed={single.method === method} onClick={() => updateTender(single.idempotencyKey, { method })}>{label}</button>)}</div>
          {reference(single)}
        </>}
        {!creditOnly && !single && tenders.map(tender => <div className="split" key={tender.idempotencyKey}>
          <select className="control" aria-label="Mode de paiement" value={tender.method} onChange={event => updateTender(tender.idempotencyKey, { method: event.target.value as Tender["method"] })}>{METHODS.map(([method, label]) => <option key={method} value={method}>{label}</option>)}</select>
          {amount(tender)}
          <button className="icon-button" aria-label="Retirer le paiement" onClick={() => patch({ tenders: tenders.filter(entry => entry !== tender) })}><Trash2 size={19} /></button>
          {reference(tender)}
        </div>)}

        {!optionsInUse && <button className="toggle" aria-expanded={optionsVisible} onClick={() => setShowOptions(value => !value)}>Client, remise, acompte ou crédit <ChevronDown size={20} className={optionsVisible ? "flipped" : ""} aria-hidden /></button>}
        {optionsVisible && <>
          <label className="field">Client ou chantier<input value={customerName} maxLength={180} aria-invalid={missingCustomer} onChange={event => patch({ customerName: event.target.value })} placeholder={credit > 0 ? "Obligatoire pour un crédit" : "Facultatif"} /></label>
          <label className="amount">Remise (FCFA)<input className="control" type="number" min="0" step="1" value={discountFcfa} onChange={event => patch({ discountFcfa: Math.max(0, Math.min(subtotal, Math.round(Number(event.target.value) || 0))) })} /></label>
          {single && <div className="amount"><span>Montant encaissé</span>{amount(single)}</div>}
          {!creditOnly && tenders.length < 8 && <button className="text-button" style={{ alignSelf: "flex-start" }} onClick={() => patch({ tenders: [...tenders.map(tender => ({ ...tender, amountFcfa: amountOf(tender) })), newTender("mobile_money", Math.max(0, credit))] })}><Plus size={18} /> Ajouter un autre paiement</button>}
          <label className="check"><input type="checkbox" checked={creditOnly} onChange={event => patch({ creditOnly: event.target.checked, tenders: [newTender()] })} />Toute la vente à crédit</label>
        </>}

        {credit > 0 && <div className="pair"><span>Reste à crédit</span><span className="number">{fmt(credit)}</span></div>}
        {missingCustomer && <p className="hint alert-text" role="alert">Indiquez le client qui doit ce montant.</p>}
        {credit < 0 && <p className="hint alert-text" role="alert">Les paiements dépassent le total de {fmt(-credit)}.</p>}
        <button className="button button-pay" disabled={!cart.length || !sessionOpen || sale.isPending || credit < 0 || missingCustomer} onClick={submitSale}>{sale.isPending ? "Enregistrement…" : credit > 0 ? "Enregistrer à crédit" : "Encaisser"}</button>
      </div>
    </fieldset></aside>

    <div className="sale-catalog">
      {matches.length ? <div className="tiles">{matches.map(product => {
        const inCart = cart.filter(item => item.productId === product.id).reduce((sum, item) => sum + item.quantity, 0);
        const low = product.stockQty <= product.stockAlertQty;
        return <button key={product.id} className="tile" disabled={locked} aria-label={`Ajouter ${product.name}`} onClick={() => addItem(product)}>
          <strong>{product.name}</strong>
          <span><span className="number">{new Intl.NumberFormat("fr-FR").format(product.salePriceFcfa)}</span><small className={low ? "alert-text" : ""}>{low ? "Reste " : ""}{qty(product.stockQty)} {product.baseUnit}</small></span>
          {inCart > 0 && <i className="value-flash" key={inCart}>{qty(inCart)}</i>}
        </button>;
      })}</div> : products.length ? <div className="empty"><strong>Aucun article pour « {search.trim()} »</strong><p>Vérifiez l’orthographe ou essayez le code de l’article.</p></div>
        : <div className="empty"><strong>Aucun article à vendre</strong><p>Ajoutez d’abord vos produits au catalogue.</p><Link className="button button-primary" href="/stock">Aller au stock</Link></div>}
      {found.length > matches.length && <p className="muted">{matches.length} articles affichés sur {found.length}. Recherchez pour trouver les autres.</p>}
    </div>

    {lastReceipt && <Modal label="Vente enregistrée" onClose={closeReceipt}><div className="modal-card receipt">
      <div className="total"><div><h2>Vente enregistrée</h2></div><span className={`number ${lastReceipt.totalFcfa > 999999 ? "long" : ""}`}>{new Intl.NumberFormat("fr-FR").format(lastReceipt.totalFcfa)}<small>FCFA</small></span></div>
      <div className="body">
        {lastReceipt.creditFcfa > 0 && <div className="pair"><span>Reste à crédit</span><span className="number">{fmt(lastReceipt.creditFcfa)}</span></div>}
        <div className="pair"><span>Reçu non fiscal</span><span>{lastReceipt.receiptNo}</span></div>
        <div className="actions"><button className="button button-secondary" onClick={() => shareReceipt(lastReceipt)}>Partager WhatsApp</button><button className="button button-primary" autoFocus onClick={closeReceipt}>Nouvelle vente</button></div>
      </div>
    </div></Modal>}
  </section>;
}
