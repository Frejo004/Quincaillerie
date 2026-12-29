import { useAuth } from "@/_core/hooks/useAuth";
import Modal from "@/components/Modal";
import QuantityInput from "@/components/QuantityInput";
import { emptyDraft, newTender, useSaleDraft, type CartItem, type SalePayload, type Tender } from "@/hooks/useSaleDraft";
import { trpc } from "@/lib/trpc";
import { resolveScan, searchProducts } from "@shared/text";
import { ArrowRight, Barcode, Check, ChevronDown, Minus, Plus, RefreshCw, Search, ShoppingBasket, Trash2, WalletCards } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Link } from "wouter";

const fmt = (value: number) => `${new Intl.NumberFormat("fr-FR").format(value)} FCFA`;
const qty = (value: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(value);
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

  const matches = useMemo(() => searchProducts(products, search).slice(0, 7), [products, search]);
  const subtotal = cart.reduce((sum, item) => sum + Math.round(item.quantity * item.unitPriceFcfa), 0);
  const discountFcfa = Math.min(draft.discountFcfa, subtotal);
  const total = subtotal - discountFcfa;
  // Un paiement unique sans montant saisi couvre tout le total.
  const amountOf = (tender: Tender) => tender.amountFcfa ?? (tenders.length === 1 ? total : 0);
  const tenderTotal = creditOnly ? 0 : tenders.reduce((sum, tender) => sum + amountOf(tender), 0);
  const credit = total - tenderTotal;
  const sessionOpen = Boolean(workspace.data?.cashSession);
  const optionsInUse = discountFcfa > 0 || Boolean(customerName) || creditOnly || tenders.length > 1;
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
    toast.error(matches.length ? "Plusieurs articles correspondent : choisissez dans la liste." : `Aucun article pour « ${search.trim()} ».`);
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

  return <section className="page-stack sales-page">
    <div className="page-heading">
      <div><p className="eyebrow">ENCAISSEMENT</p><h1>Vente rapide</h1><p className="muted">Recherchez ou scannez, ajoutez au panier, encaissez.</p></div>
      <span className={`status-badge ${sessionOpen ? "status-green" : "status-amber"}`}><i />{sessionOpen ? "Caisse ouverte" : "Caisse fermée"}</span>
    </div>
    {!sessionOpen && <div className="notice notice-warning"><WalletCards size={19} /><div><strong>Ouvrez la caisse avant de vendre</strong><span>Votre panier est conservé pendant ce temps.</span></div><Link className="button button-secondary compact" href="/cash">Ouvrir la caisse <ArrowRight size={15} /></Link></div>}
    {locked && !sale.isPending && <div className="notice notice-warning" role="alert"><RefreshCw size={19} /><div><strong>Le serveur n’a pas confirmé la vente</strong><span>Renvoyez-la : si elle est déjà enregistrée, aucun doublon ne sera créé.</span></div><button className="button button-primary" onClick={() => send(pending!)}>Renvoyer la vente</button></div>}
    <div className="sales-layout">
      <div className="sales-products">
        <div className="panel search-panel">
          <form className="search-box sales-search" onSubmit={event => { event.preventDefault(); submitSearch(); }}>
            <Search size={19} />
            <input id="sale-search" ref={searchInput} autoFocus autoComplete="off" value={search} onChange={event => setSearch(event.target.value)} placeholder="Rechercher un article ou scanner son code…" aria-label="Rechercher article" />
            <span className="scan-hint"><Barcode size={18} /> Entrée pour ajouter</span>
          </form>
          {search.trim() && <div className="search-results">{matches.length ? matches.map(product => <button key={product.id} className="search-result" disabled={locked} onClick={() => addItem(product)}>
            <div className="product-initial">{product.name.slice(0, 1)}</div>
            <div className="movement-main"><strong>{product.name}</strong><small>{product.sku || product.category} · Stock {qty(product.stockQty)} {product.baseUnit}</small></div>
            <strong>{fmt(product.salePriceFcfa)}</strong><Plus size={17} />
          </button>) : <div className="compact-empty">Aucun article correspondant dans le catalogue.</div>}</div>}
        </div>
        <div className="panel favorites-panel">
          <div className="panel-heading"><div><p className="eyebrow">CATALOGUE</p><h2>Articles disponibles</h2></div><span className="subtle-label">{products.length > 12 ? `12 sur ${products.length} · recherchez les autres` : `${products.length} article(s)`}</span></div>
          {products.length ? <div className="quick-products">{products.slice(0, 12).map(product => <button key={product.id} className="quick-product" disabled={locked} onClick={() => addItem(product)}>
            <span className="quick-product-icon">{product.name.slice(0, 1).toUpperCase()}</span><strong>{product.name}</strong>
            <small>{qty(product.stockQty)} {product.baseUnit} en stock</small><b>{fmt(product.salePriceFcfa)}</b><span className="quick-add"><Plus size={18} /></span>
          </button>)}</div> : <div className="empty-state"><div className="empty-icon"><ShoppingBasket size={25} /></div><strong>Aucun article à vendre</strong><p>Ajoutez vos premiers produits dans le catalogue de stock.</p><Link className="button button-secondary" href="/stock">Aller au stock</Link></div>}
        </div>
      </div>

      <aside className="panel sale-checkout"><fieldset className="checkout-fields" disabled={locked}>
        <div className="checkout-heading"><div><p className="eyebrow">TICKET EN COURS</p><h2>Panier <span className="cart-count value-flash" key={cart.length}>{cart.length}</span></h2></div><button className="text-button" disabled={!cart.length} onClick={() => removeLines(cart, "Panier vidé.")}>Vider</button></div>
        {!cart.length ? <div className="cart-empty"><div className="empty-icon"><ShoppingBasket size={25} /></div><strong>Le panier est vide</strong><span>Ajoutez un article pour commencer la vente.</span></div> : <div className="cart-lines">{cart.map(item => {
          const stock = products.find(product => product.id === item.productId)?.stockQty ?? 0;
          const lineTotal = Math.round(item.quantity * item.unitPriceFcfa);
          const remove = () => removeLines([item], `${item.name} retiré du panier.`);
          return <div className="cart-line" key={`${item.productId}-${item.unitId}`}>
            <div className="cart-line-top"><div><strong>{item.name}</strong><small>{fmt(item.unitPriceFcfa)} / {item.unitName}</small></div><button className="icon-button delete-line" onClick={remove} aria-label={`Retirer ${item.name}`}><Trash2 size={17} /></button></div>
            <div className="cart-line-controls">
              <div className="quantity-control">
                <button aria-label={`Diminuer ${item.name}`} onClick={() => item.quantity <= 1 ? remove() : updateLine(item, item.quantity - 1)}><Minus size={17} /></button>
                <QuantityInput label={`Quantité de ${item.name}`} value={item.quantity} onChange={quantity => updateLine(item, quantity)} />
                <button aria-label={`Augmenter ${item.name}`} onClick={() => updateLine(item, item.quantity + 1)}><Plus size={17} /></button>
              </div>
              <strong className="value-flash" key={lineTotal}>{fmt(lineTotal)}</strong>
            </div>
            {item.quantity * item.baseQtyPerUnit > stock && <p className="line-warning">Stock enregistré : {qty(stock)}. Vérifiez la quantité.</p>}
          </div>;
        })}</div>}

        <div className="payment-box">
          {creditOnly ? <div className="credit-balance"><span>Vente entièrement à crédit</span><strong>{fmt(total)}</strong></div> : tenders.map(tender => <div className="tender-row" key={tender.idempotencyKey}>
            <select aria-label="Mode de paiement" value={tender.method} onChange={event => updateTender(tender.idempotencyKey, { method: event.target.value as Tender["method"] })}><option value="cash">Espèces</option><option value="mobile_money">Mobile Money</option><option value="bank_transfer">Virement</option><option value="cheque">Chèque</option></select>
            <input aria-label="Montant encaissé" type="number" min="0" step="1" value={amountOf(tender)} onChange={event => updateTender(tender.idempotencyKey, { amountFcfa: Math.max(0, Math.round(Number(event.target.value) || 0)) })} />
            {tenders.length > 1 && <button className="icon-button" aria-label="Retirer le paiement" onClick={() => patch({ tenders: tenders.filter(entry => entry !== tender) })}><Trash2 size={17} /></button>}
            {tender.method === "mobile_money" && <input className="reference-input" aria-label="Référence Mobile Money" placeholder="Référence Mobile Money obligatoire" value={tender.reference} onChange={event => updateTender(tender.idempotencyKey, { reference: event.target.value })} />}
          </div>)}
          {credit > 0 && !creditOnly && <div className="credit-balance"><span>Reste en crédit</span><strong>{fmt(credit)}</strong></div>}
          {credit < 0 && <p className="line-warning" role="alert">Les paiements dépassent le total de {fmt(-credit)}.</p>}
        </div>

        {!optionsInUse && <button className="options-toggle" aria-expanded={optionsVisible} onClick={() => setShowOptions(value => !value)}>Client, remise, crédit, paiement mixte <ChevronDown size={16} className={optionsVisible ? "flipped" : ""} /></button>}
        {optionsVisible && <div className="checkout-options">
          <label className="checkout-label">Client ou chantier <input value={customerName} maxLength={180} onChange={event => patch({ customerName: event.target.value })} placeholder="Client comptant (facultatif)" /></label>
          <label className="discount-input"><span>Remise (FCFA)</span><input type="number" min="0" step="1" value={discountFcfa} onChange={event => patch({ discountFcfa: Math.max(0, Math.min(subtotal, Math.round(Number(event.target.value) || 0))) })} /></label>
          <label className="credit-toggle"><input type="checkbox" checked={creditOnly} onChange={event => patch({ creditOnly: event.target.checked, tenders: [newTender()] })} /><span>Toute la vente à crédit</span></label>
          {!creditOnly && tenders.length < 8 && <button className="text-button" onClick={() => patch({ tenders: [...tenders.map(tender => ({ ...tender, amountFcfa: amountOf(tender) })), newTender("mobile_money", Math.max(0, credit))] })}><Plus size={15} /> Ajouter un paiement</button>}
        </div>}

        <div className="checkout-money">
          {discountFcfa > 0 && <><div><span>Sous-total</span><strong>{fmt(subtotal)}</strong></div><div><span>Remise</span><strong>− {fmt(discountFcfa)}</strong></div></>}
          <div className="total-row"><span>Total à payer</span><strong className="value-flash" key={total} aria-live="polite">{fmt(total)}</strong></div>
        </div>
        <button className="button button-primary validate-sale" disabled={!cart.length || !sessionOpen || sale.isPending || credit < 0} onClick={submitSale}><Check size={18} />{sale.isPending ? "Enregistrement…" : "Valider la vente"}</button>
        <p className="tax-note">Reçu non fiscal</p>
      </fieldset></aside>
    </div>
    {lastReceipt && <Modal label="Vente enregistrée" onClose={closeReceipt}><div className="receipt-card">
      <div className="receipt-success"><span><Check size={25} /></span><p className="eyebrow">VENTE ENREGISTRÉE</p><h2>Merci, c’est noté.</h2></div>
      <div className="receipt-number">{lastReceipt.receiptNo}<small>REÇU NON FISCAL</small></div>
      <div className="receipt-total"><span>Total de la vente</span><strong>{fmt(lastReceipt.totalFcfa)}</strong></div>
      <div className="receipt-total"><span>Reste à crédit</span><strong>{fmt(lastReceipt.creditFcfa)}</strong></div>
      <div className="receipt-actions"><button className="button button-secondary" onClick={() => shareReceipt(lastReceipt)}>Partager WhatsApp</button><button className="button button-primary" autoFocus onClick={closeReceipt}>Nouvelle vente</button></div>
    </div></Modal>}
  </section>;
}
