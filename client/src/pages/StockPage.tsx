import Modal from "@/components/Modal";
import { trpc } from "@/lib/trpc";
import { searchProducts } from "@shared/text";
import MovementList from "@/components/MovementList";
import { Pencil, Search } from "lucide-react";
import { FormEvent, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

const format = (value: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(value);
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
  const manager = data?.shop.role === "manager";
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

  return <section className="page">
    <div className="page-heading"><div><h1>Stock</h1><p>{allProducts.length} article{allProducts.length > 1 ? "s" : ""} au catalogue{lowStock.length > 0 && <>, dont <span className="alert-text">{lowStock.length} à réapprovisionner</span></>}</p></div>{manager && <button className="button button-primary" onClick={() => openForm(null)}>Nouvel article</button>}</div>
    {allProducts.length > 0 && <div className="toolbar">
      <div className="search"><Search size={22} aria-hidden /><input aria-label="Rechercher un article" placeholder="Nom, code ou code-barres" value={search} onChange={event => setSearch(event.target.value)} /></div>
      <select className="control" aria-label="Famille" value={category} onChange={event => setCategory(event.target.value)}><option>Toutes les familles</option>{categories.map(item => <option key={item}>{item}</option>)}</select>
    </div>}
    {!allProducts.length ? <div className="empty"><strong>Votre catalogue est vide</strong><p>Ajoutez votre premier article pour suivre le stock et commencer à vendre.</p></div>
      : !filtered.length ? <div className="empty"><strong>Aucun article trouvé</strong><p>Essayez un autre nom ou une autre famille.</p></div>
      : <table className="ledger"><thead><tr><th scope="col" className="extra">Code</th><th scope="col">Article</th><th scope="col" className="extra">Famille</th><th scope="col" className="num">En stock</th><th scope="col" className="num">Prix (FCFA)</th>{manager && <th scope="col"><span className="sr-only">Modifier</span></th>}</tr></thead>
        <tbody>{filtered.map(product => <tr key={product.id}>
          <td className="extra muted">{product.sku || product.barcode || "—"}</td>
          <th scope="row">{product.name}<small>{product.category}</small></th>
          <td className="extra">{product.category}</td>
          <td className={`num ${product.stockQty <= product.stockAlertQty ? "alert-text" : ""}`}>{product.stockQty <= 0 ? "Rupture" : `${format(product.stockQty)} ${product.baseUnit}`}</td>
          <td className="num"><strong>{format(product.salePriceFcfa)}</strong></td>
          {manager && <td className="num"><button className="icon-button" aria-label={`Modifier ${product.name}`} title="Modifier" onClick={() => openForm(product)}><Pencil size={19} /></button></td>}
        </tr>)}</tbody></table>}
    <div><div className="section-heading"><h2>Derniers mouvements</h2></div><MovementList movements={data?.recentMovements ?? []} /></div>

    {showForm && <Modal label={editing ? "Modifier l’article" : "Nouvel article"} onClose={closeForm}><form className="modal-card" onChange={() => { dirty.current = true; }} onSubmit={submitProduct}>
      <h2>{editing ? "Modifier l’article" : "Nouvel article"}</h2>
      <div className="form-grid">
        <label className="field wide">Nom de l’article<input name="name" autoFocus required maxLength={180} defaultValue={editing?.name ?? ""} placeholder="Ex. Ciment Portland 50 kg" /></label>
        <label className="field">Famille<select name="category" defaultValue={editing?.category ?? "Ciment"}>{categories.map(item => <option key={item}>{item}</option>)}</select></label>
        <label className="field">Unité de base<input name="baseUnit" required maxLength={40} defaultValue={editing?.baseUnit ?? ""} placeholder="sac, pièce, mètre…" /></label>
        <label className="field">Prix de vente (FCFA)<input name="salePriceFcfa" type="number" min="0" step="1" required defaultValue={editing?.salePriceFcfa ?? ""} /></label>
        <label className="field">Prix plancher (FCFA)<input name="minimumPriceFcfa" type="number" min="0" step="1" defaultValue={editing?.minimumPriceFcfa ?? ""} placeholder="Facultatif" /></label>
        {!editing && <label className="field">Stock initial<input name="openingQty" type="number" min="0" step="0.001" defaultValue="0" /></label>}
        <label className="field">Alerte quand il reste<input name="stockAlertQty" type="number" min="0" step="0.001" defaultValue={editing?.stockAlertQty ?? 0} /></label>
        <label className="field">Code article<input name="sku" maxLength={80} defaultValue={editing?.sku ?? ""} placeholder="Facultatif" /></label>
        <label className="field">Code-barres<input name="barcode" maxLength={100} defaultValue={editing?.barcode ?? ""} placeholder="Facultatif" onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }} /></label>
        <label className="field wide">Coût d’achat (FCFA)<input name="purchaseCostFcfa" type="number" min="0" step="1" placeholder={editing ? "Laisser vide pour ne pas le changer" : "Facultatif"} /><small>Jamais affiché aux vendeurs.</small></label>
      </div>
      <div className="actions"><button type="button" className="button button-secondary" onClick={closeForm}>Annuler</button><button className="button button-primary" disabled={save.isPending}>{save.isPending ? "Enregistrement…" : "Enregistrer l’article"}</button></div>
    </form></Modal>}
  </section>;
}
