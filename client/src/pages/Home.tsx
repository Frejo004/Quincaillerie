import { useAuth } from "@/_core/hooks/useAuth";
import MovementList from "@/components/MovementList";
import { trpc } from "@/lib/trpc";
import { ChevronRight } from "lucide-react";
import { Link } from "wouter";

const qty = (value: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(value);

export default function Home() {
  const { user } = useAuth();
  const { data } = trpc.shop.mine.useQuery();
  if (!data) return null;
  const manager = data.shop.role === "manager";
  const lowStock = data.products.filter(product => product.stockQty <= product.stockAlertQty).sort((a, b) => a.stockQty - b.stockQty);
  const counting = data.inventories.filter(inventory => inventory.status === "counting").length;
  const tasks = [
    !data.cashSession && { href: "/cash", title: "Ouvrir la caisse", detail: "Nécessaire avant la première vente" },
    manager && !data.products.length && { href: "/stock", title: "Ajouter vos articles", detail: "Le catalogue est vide" },
    manager && counting > 0 && { href: "/inventory", title: "Terminer l’inventaire", detail: `${counting} comptage en cours` },
    manager && counting === 0 && data.products.length > 0 && { href: "/inventory", title: "Faire un inventaire", detail: "Compter et corriger le stock" },
    data.cashSession && { href: "/cash", title: "Clôturer la caisse", detail: "En fin de journée" },
  ].filter(task => typeof task === "object" && task !== null);

  return <section className="page">
    <div className="page-heading">
      <div><h1>Bonjour {user?.name}</h1><p>{new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}</p></div>
      <Link className="button button-pay" style={{ width: "auto", padding: "0 32px" }} href="/sales">Nouvelle vente</Link>
    </div>
    <div className="columns">
      <div><div className="section-heading"><h2>À réapprovisionner</h2><Link className="link" href="/stock">Tout le stock</Link></div>
        {lowStock.length ? <table className="ledger"><thead><tr><th scope="col">Article</th><th scope="col" className="num">Seuil</th><th scope="col" className="num">En stock</th></tr></thead>
          <tbody>{lowStock.slice(0, 8).map(product => <tr key={product.id}><th scope="row">{product.name}</th><td className="num">{qty(product.stockAlertQty)}</td><td className="num alert-text">{qty(product.stockQty)} {product.baseUnit}</td></tr>)}</tbody></table>
          : <div className="empty"><p>{data.products.length ? "Aucun article sous son seuil d’alerte." : "Les articles sous leur seuil d’alerte apparaîtront ici."}</p></div>}
      </div>
      <div><div className="section-heading"><h2>À faire</h2></div>
        {tasks.map(task => <Link key={task.title} className="row-link" href={task.href}><span><strong>{task.title}</strong><small>{task.detail}</small></span><ChevronRight size={20} aria-hidden /></Link>)}
      </div>
    </div>
    <div><div className="section-heading"><h2>Derniers mouvements de stock</h2></div><MovementList movements={data.recentMovements.slice(0, 6)} /></div>
  </section>;
}
