import { useAuth } from "@/_core/hooks/useAuth";
import LoginScreen from "@/components/LoginScreen";
import { trpc } from "@/lib/trpc";
import { Boxes, ClipboardList, HardHat, LayoutDashboard, LogOut, Plus, ReceiptText, Search, Store, Wallet } from "lucide-react";
import WorkspaceSkeleton from "@/components/WorkspaceSkeleton";
import { FormEvent, ReactNode, useEffect, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";

const links = [
  { label: "Vue d’ensemble", path: "/", icon: LayoutDashboard },
  { label: "Vente rapide", path: "/sales", icon: ReceiptText },
  { label: "Stock", path: "/stock", icon: Boxes },
  { label: "Inventaires", path: "/inventory", icon: ClipboardList, manager: true },
  { label: "Caisse", path: "/cash", icon: Wallet },
];

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  const { user, loading, logout } = useAuth();
  const [path, setPath] = useLocation();
  const workspace = trpc.shop.mine.useQuery(undefined, { enabled: Boolean(user), retry: false });
  const [shopName, setShopName] = useState("");
  const createShop = trpc.shop.create.useMutation({
    onSuccess: async () => { await workspace.refetch(); toast.success("Votre boutique est prête."); },
    onError: error => toast.error(error.message),
  });

  // F2 : ouvre la vente, ou replace le curseur dans la recherche.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "F2" || !workspace.data || document.querySelector(".modal-backdrop")) return;
      event.preventDefault();
      setPath("/sales");
      document.getElementById("sale-search")?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [workspace.data, setPath]);

  if (user && workspace.isLoading) return <WorkspaceSkeleton />;
  if (loading) return <div className="app-loading"><div className="loading-mark">Q</div><p>Préparation de votre espace…</p></div>;
  if (!user) return <LoginScreen />;
  if (workspace.isError) return <main className="login-screen"><div className="login-card"><h1>Connexion impossible</h1><p className="muted">{workspace.error.message}</p><button className="button button-secondary" onClick={() => workspace.refetch()}>Réessayer</button><button className="text-button" onClick={() => logout()}>Se déconnecter</button></div></main>;
  if (!workspace.data) return <main className="login-screen"><form className="login-card" onSubmit={(event: FormEvent) => { event.preventDefault(); if (shopName.trim().length < 2) return toast.error("Saisissez le nom de votre boutique."); createShop.mutate({ name: shopName.trim() }); }}><div className="brand-mark large"><Store size={27} /></div><p className="eyebrow">PREMIÈRE ÉTAPE</p><h1>Créez votre boutique</h1><p className="muted">Votre compte sera le gérant principal. Vous pourrez ensuite ajouter les vendeurs.</p><label className="field-label" htmlFor="shop-name">Nom de la boutique</label><input id="shop-name" className="input" autoFocus maxLength={180} placeholder="Ex. Quincaillerie Espoir" value={shopName} onChange={event => setShopName(event.target.value)} /><button className="button button-primary full" disabled={createShop.isPending}><Plus size={17} />{createShop.isPending ? "Création…" : "Créer ma boutique"}</button></form></main>;

  const role = workspace.data.shop.role;
  const visibleLinks = links.filter(link => !link.manager || role === "manager");
  const pageName = links.find(link => link.path === path)?.label ?? "Quincaillerie";
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand-lockup"><div className="brand-mark"><HardHat size={20} /></div><div><strong>FASO<span>FIX</span></strong><small>GESTION QUINCAILLERIE</small></div></div>
      <div className="shop-switch"><div className="shop-avatar"><Store size={17} /></div><div className="shop-meta"><strong>{workspace.data.shop.name}</strong><small>{role === "manager" ? "Gérant" : "Vendeur"}</small></div><span className="online-dot" title="Connexion active" /></div>
      <p className="nav-caption">ESPACE DE TRAVAIL</p>
      <nav className="main-nav">{visibleLinks.map(link => <button key={link.path} onClick={() => setPath(link.path)} aria-current={path === link.path ? "page" : undefined} className={`nav-link ${path === link.path ? "active" : ""}`}><link.icon size={19} /><span>{link.label}</span>{link.path === "/sales" && <kbd>F2</kbd>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><Search size={17} /></div><div><strong>Besoin d’un article ?</strong><p>Utilisez la recherche rapide en caisse.</p></div></div><button className="account-button" aria-label="Se déconnecter" onClick={() => logout()}><div className="user-avatar">{user.name?.slice(0, 1).toUpperCase() ?? "G"}</div><div className="shop-meta"><strong>{user.name ?? "Mon compte"}</strong><small>Déconnexion</small></div><LogOut size={17} /></button></div>
    </aside>
    <div className="app-content" onFocus={event => { if (event.target instanceof HTMLInputElement && event.target.type === "number") event.target.select(); }}><header className="topbar"><div className="topbar-title"><span className="mobile-brand">FASOFIX</span><span className="desktop-crumb">{pageName}</span></div><div className="topbar-actions"><div className="sync-pill"><span className="online-dot"/> En ligne</div><span className="date-stamp">Aujourd’hui</span></div></header><main className="page-content">{children}</main></div>
    <nav className="mobile-nav">{visibleLinks.filter(link => link.path !== "/").map(link => <button key={link.path} onClick={() => setPath(link.path)} className={path === link.path ? "active" : ""}><link.icon size={19}/><span>{link.label === "Vente rapide" ? "Vente" : link.label}</span></button>)}</nav>
  </div>;
}
