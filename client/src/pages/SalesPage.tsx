import { trpc } from "@/lib/trpc";
import { ArrowRight, Barcode, Check, CirclePlus, Minus, Plus, Search, ShoppingBasket, Trash2, WalletCards } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

const fmt = (value: number) => `${new Intl.NumberFormat("fr-FR").format(value)} FCFA`;
type CartItem = { product: any; quantity: number; unitId?: string; unitName: string; baseQtyPerUnit: number; unitPriceFcfa: number };
type Tender = { idempotencyKey: string; method: "cash" | "mobile_money" | "bank_transfer" | "cheque"; amountFcfa: number | null; reference: string };

function localId() { return window.crypto.randomUUID(); }
function devicePrefix() {
  const key = "quincaillerie-device-prefix";
  let value = localStorage.getItem(key);
  if (!value) { value = `WEB-${window.crypto.randomUUID().slice(0, 4).toUpperCase()}`; localStorage.setItem(key, value); }
  return value;
}

export default function SalesPage() {
  const utils = trpc.useUtils();
  const workspace = trpc.shop.mine.useQuery();
  const products = workspace.data?.products ?? [];
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discountFcfa, setDiscountFcfa] = useState(0);
  const [customerName, setCustomerName] = useState("");
  const [creditOnly, setCreditOnly] = useState(false);
  const [tenders, setTenders] = useState<Tender[]>([{ idempotencyKey: localId(), method: "cash", amountFcfa: null, reference: "" }]);
  const [lastReceipt, setLastReceipt] = useState<any>(null);
  const sale = trpc.sales.create.useMutation({
    onSuccess: async result => {
      await utils.shop.mine.invalidate();
      setLastReceipt({ ...result, customerName, date: new Date() });
      setCart([]); setDiscountFcfa(0); setCustomerName(""); setCreditOnly(false);
      setTenders([{ idempotencyKey: localId(), method: "cash", amountFcfa: null, reference: "" }]);
      toast.success(result.replayed ? "Vente déjà enregistrée, aucun doublon créé." : "Vente enregistrée.");
    },
    onError: error => toast.error(error.message),
  });
  const matches = useMemo(() => products.filter(product => `${product.name} ${product.sku ?? ""} ${product.barcode ?? ""}`.toLowerCase().includes(search.toLowerCase())).slice(0, 7), [products, search]);
  const subtotal = cart.reduce((total, item) => total + Math.round(item.quantity * item.unitPriceFcfa), 0);
  const total = Math.max(0, subtotal - discountFcfa);
  const tenderTotal = creditOnly ? 0 : tenders.reduce((sum, tender, index) => sum + (tender.amountFcfa ?? (index === 0 && tenders.length === 1 ? total : 0)), 0);
  const credit = total - tenderTotal;
  const sessionOpen = Boolean(workspace.data?.cashSession);
  const addItem = (product: any) => {
    const unit = product.units?.find((entry: any) => entry.defaultForSale) ?? product.units?.[0];
    setCart(previous => {
      const found = previous.find(entry => entry.product.id === product.id && entry.unitId === unit?.id);
      if (found) return previous.map(entry => entry === found ? { ...entry, quantity: entry.quantity + 1 } : entry);
      return [...previous, { product, quantity: 1, unitId: unit?.id, unitName: unit?.unitName ?? product.baseUnit, baseQtyPerUnit: Number(unit?.baseQtyPerUnit ?? 1), unitPriceFcfa: product.salePriceFcfa }];
    });
    setSearch("");
  };
  const updateCart = (index: number, patch: Partial<CartItem>) => setCart(previous => previous.map((item, i) => i === index ? { ...item, ...patch } : item));
  const submitSale = () => {
    if (!sessionOpen) return toast.error("Ouvrez d’abord votre caisse avant de valider une vente.");
    if (!cart.length) return toast.error("Ajoutez au moins un article.");
    const device = devicePrefix();
    const receiptNo = `${device}-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${window.crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    sale.mutate({
      idempotencyKey: localId(), receiptNo, customerName: customerName.trim() || undefined, discountFcfa,
      items: cart.map(item => ({ productId: item.product.id, quantity: String(item.quantity), unitId: item.unitId, unitPriceFcfa: item.unitPriceFcfa })),
      payments: creditOnly ? [] : tenders.filter(tender => (tender.amountFcfa ?? (tenders.length === 1 ? total : 0)) > 0).map(tender => ({ ...tender, amountFcfa: tender.amountFcfa ?? total, reference: tender.reference || undefined })),
    });
  };
  const shareReceipt = (receipt: any) => {
    const text = `Reçu non fiscal ${receipt.receiptNo}\nTotal : ${fmt(receipt.totalFcfa)}\nPayé : ${fmt(receipt.paidFcfa ?? 0)}\nCrédit restant : ${fmt(receipt.creditFcfa ?? 0)}\nQuincaillerie Bénin`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  return <section className="page-stack sales-page">
    <div className="page-heading"><div><p className="eyebrow">ENCAISSEMENT</p><h1>Vente rapide</h1><p className="muted">Recherchez ou scannez, ajoutez au panier, encaissez.</p></div><span className={`status-badge ${sessionOpen ? "status-green" : "status-amber"}`}><i/>{sessionOpen ? "Caisse ouverte" : "Caisse fermée"}</span></div>
    {!sessionOpen && <div className="notice notice-warning"><WalletCards size={19}/><div><strong>Ouvrez la caisse avant de vendre</strong><span>Les paiements seront ainsi associés à la bonne clôture.</span></div><a className="button button-secondary compact" href="/cash">Ouvrir la caisse <ArrowRight size={15}/></a></div>}
    <div className="sales-layout"><div className="sales-products"><div className="panel search-panel"><div className="search-box sales-search"><Search size={19}/><input autoFocus value={search} onChange={event => setSearch(event.target.value)} placeholder="Rechercher un article ou scanner son code…" aria-label="Rechercher article"/><span className="scan-hint"><Barcode size={18}/> Code-barres</span></div>{search && <div className="search-results">{matches.length ? matches.map(product => <button key={product.id} className="search-result" onClick={() => addItem(product)}><div className="product-initial">{product.name.slice(0, 1)}</div><div className="movement-main"><strong>{product.name}</strong><small>{product.sku || product.category} · Stock {new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(product.stockQty)} {product.baseUnit}</small></div><strong>{fmt(product.salePriceFcfa)}</strong><Plus size={17}/></button>) : <div className="compact-empty">Aucun article correspondant dans le catalogue.</div>}</div>}</div>
      {!search && <div className="panel favorites-panel"><div className="panel-heading"><div><p className="eyebrow">CATALOGUE</p><h2>Articles disponibles</h2></div><span className="subtle-label">{products.length} article(s)</span></div>{products.length ? <div className="quick-products">{products.slice(0, 12).map(product => <button key={product.id} className="quick-product" onClick={() => addItem(product)}><span className="quick-product-icon">{product.name.slice(0, 1).toUpperCase()}</span><strong>{product.name}</strong><small>{product.stockQty} {product.baseUnit} disponibles</small><b>{fmt(product.salePriceFcfa)}</b><span className="quick-add"><Plus size={15}/></span></button>)}</div> : <div className="empty-state"><div className="empty-icon"><ShoppingBasket size={25}/></div><strong>Aucun article à vendre</strong><p>Ajoutez vos premiers produits dans le catalogue de stock.</p><a className="button button-secondary" href="/stock">Aller au stock</a></div>}</div>}</div>
      <aside className="panel sale-checkout"><div className="checkout-heading"><div><p className="eyebrow">TICKET EN COURS</p><h2>Panier <span className="cart-count">{cart.length}</span></h2></div><button className="text-button" disabled={!cart.length} onClick={() => setCart([])}>Vider</button></div>
        {!cart.length ? <div className="cart-empty"><div className="empty-icon"><ShoppingBasket size={25}/></div><strong>Le panier est vide</strong><span>Ajoutez un article pour commencer la vente.</span></div> : <div className="cart-lines">{cart.map((item, index) => <div className="cart-line" key={`${item.product.id}-${item.unitId}`}><div className="cart-line-top"><div><strong>{item.product.name}</strong><small>{fmt(item.unitPriceFcfa)} / {item.unitName}</small></div><button className="icon-button delete-line" onClick={() => setCart(current => current.filter((_, i) => i !== index))} aria-label="Retirer"><Trash2 size={15}/></button></div><div className="cart-line-controls"><div className="quantity-control"><button onClick={() => item.quantity <= 1 ? setCart(current => current.filter((_, i) => i !== index)) : updateCart(index, { quantity: item.quantity - 1 })}><Minus size={14}/></button><input type="number" min="0.001" step="0.001" value={item.quantity} onChange={event => updateCart(index, { quantity: Math.max(0.001, Number(event.target.value) || 0.001) })}/><button onClick={() => updateCart(index, { quantity: item.quantity + 1 })}><Plus size={14}/></button></div><strong>{fmt(Math.round(item.quantity * item.unitPriceFcfa))}</strong></div></div>)}</div>}
        <label className="checkout-label">Client ou chantier <input className="input" value={customerName} onChange={event => setCustomerName(event.target.value)} placeholder="Client comptant (facultatif)"/></label>
        <div className="checkout-money"><div><span>Sous-total</span><strong>{fmt(subtotal)}</strong></div><label className="discount-input"><span>Remise (FCFA)</span><input type="number" min="0" step="1" value={discountFcfa} onChange={event => setDiscountFcfa(Math.max(0, Math.min(subtotal, Math.round(Number(event.target.value) || 0))))}/></label><div className="total-row"><span>Total à payer</span><strong>{fmt(total)}</strong></div></div>
        <div className="payment-box"><div className="payment-head"><strong>Mode de paiement</strong><button className="text-button" onClick={() => { setCreditOnly(false); setTenders(current => [...current.map((entry, index) => index === 0 && entry.amountFcfa === null ? { ...entry, amountFcfa: total } : entry), { idempotencyKey: localId(), method: "mobile_money", amountFcfa: 0, reference: "" }]); }}>+ Paiement mixte</button></div><label className="credit-toggle"><input type="checkbox" checked={creditOnly} onChange={event => { setCreditOnly(event.target.checked); if (event.target.checked) setTenders([]); else setTenders([{ idempotencyKey: localId(), method: "cash", amountFcfa: null, reference: "" }]); }}/><span>Enregistrer toute la vente à crédit</span></label>{!creditOnly && tenders.map((tender, index) => <div className="tender-row" key={tender.idempotencyKey}><select value={tender.method} onChange={event => setTenders(current => current.map((entry, i) => i === index ? { ...entry, method: event.target.value as Tender["method"] } : entry))}><option value="cash">Espèces</option><option value="mobile_money">Mobile Money</option><option value="bank_transfer">Virement</option><option value="cheque">Chèque</option></select><input aria-label="Montant encaissé" type="number" min="0" step="1" value={tender.amountFcfa ?? (tenders.length === 1 ? total : 0)} onChange={event => setTenders(current => current.map((entry, i) => i === index ? { ...entry, amountFcfa: Math.max(0, Math.round(Number(event.target.value) || 0)) } : entry))}/>{tenders.length > 1 && <button className="icon-button" aria-label="Retirer le paiement" onClick={() => setTenders(current => current.filter((_, i) => i !== index))}><Trash2 size={14}/></button>}{tender.method === "mobile_money" && <input className="reference-input" aria-label="Référence Mobile Money" placeholder="Référence Mobile Money obligatoire" value={tender.reference} onChange={event => setTenders(current => current.map((entry, i) => i === index ? { ...entry, reference: event.target.value } : entry))}/>}</div>)}{credit > 0 && !creditOnly && <div className="credit-balance"><span>Reste en crédit</span><strong>{fmt(credit)}</strong></div>}</div>
        <button className="button button-primary validate-sale" disabled={!cart.length || !sessionOpen || sale.isPending || tenderTotal > total} onClick={submitSale}><Check size={18}/>{sale.isPending ? "Validation…" : `Valider la vente · ${fmt(total)}`}</button><p className="tax-note">Reçu non fiscal · La vente sera conservée dans l’historique.</p>
      </aside></div>
    {lastReceipt && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setLastReceipt(null); }}><div className="receipt-card"><div className="receipt-success"><span><Check size={25}/></span><p className="eyebrow">VENTE ENREGISTRÉE</p><h2>Merci, c’est noté.</h2></div><div className="receipt-number">{lastReceipt.receiptNo}<small>REÇU NON FISCAL</small></div><div className="receipt-total"><span>Total de la vente</span><strong>{fmt(lastReceipt.totalFcfa)}</strong></div><div className="receipt-total"><span>Reste à crédit</span><strong>{fmt(lastReceipt.creditFcfa ?? 0)}</strong></div><div className="receipt-actions"><button className="button button-secondary" onClick={() => shareReceipt(lastReceipt)}>Partager WhatsApp</button><button className="button button-primary" onClick={() => setLastReceipt(null)}>Nouvelle vente</button></div><small className="receipt-foot">Pour impression ou facture normalisée, la configuration correspondante devra être ajoutée séparément.</small></div></div>}
  </section>;
}
