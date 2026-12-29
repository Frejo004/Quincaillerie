import Modal from "@/components/Modal";
import { trpc } from "@/lib/trpc";
import { searchProducts } from "@shared/text";
import { AlertTriangle, Boxes, ChevronDown, CirclePlus, Search, SlidersHorizontal, X } from "lucide-react";
import { FormEvent, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

const formatFcfa = (value: number) => `${new Intl.NumberFormat("fr-FR").format(value)} FCFA`;
const categories = ["Ciment", "Fer", "Peinture", "Plomberie", "Électricité", "Outillage", "Divers"];

export default function StockPage() {
  const utils = trpc.useUtils();
  const query = trpc.shop.mine.useQuery();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Toutes les familles");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const save = trpc.products.save.useMutation({
    onSuccess: async () => { await utils.shop.mine.invalidate(); setShowForm(false); setEditing(null); toast.success("Article enregistré."); },
    onError: error => toast.error(error.message),
  });
  const dirty = useRef(false);
  const openForm = (product: any) => { dirty.current = false; setEditing(product); setShowForm(true); };
  const closeForm = () => { if (!dirty.current || window.confirm("Fermer sans enregistrer ? Votre saisie sera perdue.")) setShowForm(false); };
  const data = query.data;
  const allProducts = data?.products ?? [];
  const filtered = useMemo(() => searchProducts(allProducts, search).filter(product =>
    category === "Toutes les familles" || product.category === category
  ), [allProducts, category, search]);
  const lowStock = allProducts.filter(product => product.stockQty <= product.stockAlertQty);

  function submitProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const getNum = (name: string) => Number(form.get(name) || 0);
    save.mutate({
      id: editing?.id,
      name: String(form.get("name") ?? "").trim(), sku: String(form.get("sku") ?? "").trim() || undefined,
      barcode: String(form.get("barcode") ?? "").trim() || undefined,
      category: String(form.get("category") ?? "Divers"), baseUnit: String(form.get("baseUnit") ?? "pièce"),
      salePriceFcfa: Math.round(getNum("salePriceFcfa")),
      minimumPriceFcfa: form.get("minimumPriceFcfa") ? Math.round(getNum("minimumPriceFcfa")) : undefined,
      stockAlertQty: getNum("stockAlertQty"),
      purchaseCostFcfa: form.get("purchaseCostFcfa") ? Math.round(getNum("purchaseCostFcfa")) : undefined,
      openingQty: editing ? undefined : getNum("openingQty"),
    });
  }

  return <section className="page-stack">
    <div className="page-heading"><div><p className="eyebrow">CATALOGUE & DISPONIBILITÉ</p><h1>Stock</h1><p className="muted">Suivez les articles de votre boutique et repérez les ruptures avant qu’elles n’arrivent.</p></div>{data?.shop.role === "manager" && <button className="button button-primary" onClick={() => openForm(null)}><CirclePlus size={17}/> Nouvel article</button>}</div>
    <div className="stat-row"><div className="stat-card"><span>Articles actifs</span><strong>{allProducts.length}</strong><small>dans le catalogue</small></div><div className="stat-card orange-stat"><span>À surveiller</span><strong>{lowStock.length}</strong><small>au seuil ou en rupture</small></div><div className="stat-card"><span>Familles</span><strong>{new Set(allProducts.map(item => item.category)).size}</strong><small>catégories enregistrées</small></div></div>
    {lowStock.length > 0 && <div className="notice notice-warning"><AlertTriangle size={19}/><div><strong>{lowStock.length} article{lowStock.length > 1 ? "s" : ""} à réapprovisionner</strong><span>{lowStock.slice(0, 3).map(item => item.name).join(" · ")}{lowStock.length > 3 ? "…" : ""}</span></div></div>}
    <div className="panel"><div className="panel-toolbar"><div className="search-box"><Search size={17}/><input aria-label="Rechercher un article" placeholder="Article, code, code-barres…" value={search} onChange={event => setSearch(event.target.value)}/></div><label className="select-wrap"><SlidersHorizontal size={16}/><select value={category} onChange={event => setCategory(event.target.value)}><option>Toutes les familles</option>{categories.map(item => <option key={item}>{item}</option>)}</select><ChevronDown size={14}/></label></div>
      {query.isLoading ? <div className="empty-state">Chargement du catalogue…</div> : filtered.length === 0 ? <div className="empty-state"><div className="empty-icon"><Boxes size={25}/></div><strong>{allProducts.length ? "Aucun article trouvé" : "Votre catalogue est vide"}</strong><p>{allProducts.length ? "Essayez un autre nom ou une autre famille." : "Ajoutez votre premier article pour démarrer le suivi du stock et les ventes."}</p>{!allProducts.length && data?.shop.role === "manager" && <button className="button button-primary" onClick={() => openForm(null)}><CirclePlus size={16}/> Ajouter un article</button>}</div> : <div className="table-scroll"><table className="data-table"><thead><tr><th>ARTICLE</th><th>FAMILLE</th><th>DISPONIBLE</th><th>PRIX DE VENTE</th><th>ÉTAT</th>{data?.shop.role === "manager" && <th/>}</tr></thead><tbody>{filtered.map(product => { const state = product.stockQty <= 0 ? "Rupture" : product.stockQty <= product.stockAlertQty ? "Faible" : "En stock"; return <tr key={product.id}><td><div className="product-cell"><div className="product-initial">{product.name.slice(0, 1).toUpperCase()}</div><div><strong>{product.name}</strong><small>{product.sku || product.barcode || `Unité : ${product.baseUnit}`}</small></div></div></td><td><span className="category-tag">{product.category}</span></td><td><strong>{new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(product.stockQty)}</strong><span className="unit-label"> {product.baseUnit}</span></td><td className="money-cell">{formatFcfa(product.salePriceFcfa)}</td><td><span className={`status-badge ${state === "En stock" ? "status-green" : state === "Faible" ? "status-amber" : "status-red"}`}><i/>{state}</span></td>{data?.shop.role === "manager" && <td><button className="icon-button" aria-label={`Modifier ${product.name}`} title="Modifier" onClick={() => openForm(product)}>···</button></td>}</tr>; })}</tbody></table></div>}
    </div>
    <div className="panel"><div className="panel-heading"><div><p className="eyebrow">JOURNAL DE MOUVEMENTS</p><h2>Dernières opérations</h2></div><span className="subtle-label">Les mouvements restent traçables</span></div>{!data?.recentMovements.length ? <div className="compact-empty">Les entrées, ventes et inventaires validés apparaîtront ici.</div> : <div className="movement-list">{data.recentMovements.map(movement => <div className="movement-row" key={movement.id}><div className={`movement-icon ${movement.quantityBase < 0 ? "movement-out" : "movement-in"}`}>{movement.quantityBase < 0 ? "−" : "+"}</div><div className="movement-main"><strong>{movement.productName}</strong><small>{movement.movementType === "sale" ? "Vente" : movement.movementType === "inventory_adjustment" ? "Ajustement d’inventaire" : movement.movementType === "purchase_entry" ? "Entrée de stock" : movement.movementType}</small></div><strong className={movement.quantityBase < 0 ? "negative-qty" : "positive-qty"}>{movement.quantityBase > 0 ? "+" : ""}{new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(movement.quantityBase)}</strong><time>{new Date(movement.createdAt).toLocaleDateString("fr-FR")}</time></div>)}</div>}</div>
    {showForm && <Modal label={editing ? "Modifier l’article" : "Nouvel article"} onClose={closeForm}><form className="modal-card" onChange={() => { dirty.current = true; }} onSubmit={submitProduct}><div className="modal-header"><div><p className="eyebrow">CATALOGUE</p><h2>{editing ? "Modifier l’article" : "Nouvel article"}</h2></div><button type="button" className="icon-button" onClick={closeForm} aria-label="Fermer"><X size={19}/></button></div><div className="form-grid"><label className="form-field wide"><span>Nom de l’article *</span><input name="name" autoFocus required maxLength={180} defaultValue={editing?.name ?? ""} placeholder="Ex. Ciment Portland 50 kg"/></label><label className="form-field"><span>Famille</span><select name="category" defaultValue={editing?.category ?? "Ciment"}>{categories.map(item => <option key={item}>{item}</option>)}</select></label><label className="form-field"><span>Unité de base</span><input name="baseUnit" required defaultValue={editing?.baseUnit ?? "sac"} placeholder="sac, pièce, mètre…"/></label><label className="form-field"><span>Code article</span><input name="sku" defaultValue={editing?.sku ?? ""} placeholder="Facultatif"/></label><label className="form-field"><span>Code-barres</span><input name="barcode" defaultValue={editing?.barcode ?? ""} placeholder="Facultatif"/></label><label className="form-field"><span>Prix de vente (FCFA) *</span><input name="salePriceFcfa" type="number" min="0" step="1" required defaultValue={editing?.salePriceFcfa ?? ""}/></label><label className="form-field"><span>Prix plancher (FCFA)</span><input name="minimumPriceFcfa" type="number" min="0" step="1" defaultValue={editing?.minimumPriceFcfa ?? ""}/></label><label className="form-field"><span>Seuil d’alerte (quantité)</span><input name="stockAlertQty" type="number" min="0" step="0.001" defaultValue={editing?.stockAlertQty ?? 0}/></label>{!editing && <label className="form-field"><span>Stock initial</span><input name="openingQty" type="number" min="0" step="0.001" defaultValue="0"/></label>}{data?.shop.role === "manager" && <label className="form-field"><span>Coût d’achat (FCFA, privé)</span><input name="purchaseCostFcfa" type="number" min="0" step="1" placeholder="Visible uniquement par le gérant"/></label>}</div><div className="form-note">Les quantités sont suivies dans l’unité de base. Le coût d’achat n’est jamais affiché aux vendeurs.</div><div className="modal-footer"><button type="button" className="button button-secondary" onClick={closeForm}>Annuler</button><button className="button button-primary" disabled={save.isPending}>{save.isPending ? "Enregistrement…" : "Enregistrer l’article"}</button></div></form></Modal>}
  </section>;
}
