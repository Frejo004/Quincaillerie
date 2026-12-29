import { useAuth } from "@/_core/hooks/useAuth";
import LoginScreen from "@/components/LoginScreen";
import { trpc } from "@/lib/trpc";
import { Boxes, ClipboardList, LayoutDashboard, LogOut, ReceiptText, Wallet } from "lucide-react";
import WorkspaceSkeleton from "@/components/WorkspaceSkeleton";
import { FormEvent, ReactNode, useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { toast } from "sonner";

const links = [
  { label: "Accueil", path: "/", icon: LayoutDashboard },
  { label: "Vente", path: "/sales", icon: ReceiptText },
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
  if (loading) return <div className="app-loading"><p>Préparation de votre espace…</p></div>;
  if (!user) return <LoginScreen />;
  if (workspace.isError) return <main className="login-screen"><header><h1>Connexion impossible</h1></header><div className="login-card"><p role="alert">{workspace.error.message}</p><button className="button button-primary" onClick={() => workspace.refetch()}>Réessayer</button><button className="text-button" onClick={() => logout()}>Se déconnecter</button></div></main>;
  if (!workspace.data) return <main className="login-screen">
    <header><h1>Créez votre boutique</h1></header>
    <form className="login-card" onSubmit={(event: FormEvent) => { event.preventDefault(); if (shopName.trim().length < 2) return toast.error("Saisissez le nom de votre boutique."); createShop.mutate({ name: shopName.trim() }); }}>
      <p>Votre compte sera le gérant principal.</p>
      <label className="field">Nom de la boutique<input id="shop-name" autoFocus maxLength={180} placeholder="Ex. Quincaillerie Espoir" value={shopName} onChange={event => setShopName(event.target.value)} /></label>
      <button className="button button-primary full" disabled={createShop.isPending}>{createShop.isPending ? "Création…" : "Créer ma boutique"}</button>
    </form>
  </main>;

  const { shop, cashSession } = workspace.data;
  const visibleLinks = links.filter(link => !link.manager || shop.role === "manager");
  return <div className="app-shell" onFocus={event => { if (event.target instanceof HTMLInputElement && event.target.type === "number") event.target.select(); }}>
    <header className="topbar">
      <strong>{shop.name}</strong>
      <nav className="main-nav" aria-label="Principal">{visibleLinks.map(link => <Link key={link.path} href={link.path} aria-current={path === link.path ? "page" : undefined}><link.icon size={22} aria-hidden />{link.label}{link.path === "/sales" && <kbd>F2</kbd>}</Link>)}</nav>
      <div className="account">
        <span className={cashSession ? "ok-text" : "alert-text"}>{cashSession ? "Caisse ouverte" : "Caisse fermée"}</span>
        <span className="who">{user.name}</span>
        <button className="icon-button" aria-label="Se déconnecter" title="Se déconnecter" onClick={() => logout()}><LogOut size={20} /></button>
      </div>
    </header>
    <main>{children}</main>
  </div>;
}
