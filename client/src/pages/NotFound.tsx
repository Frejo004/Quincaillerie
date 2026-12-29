import { Link } from "wouter";

export default function NotFound() {
  return <section className="page"><div className="empty">
    <h1>Page introuvable</h1>
    <p>Cette adresse ne correspond à aucun écran de l’application.</p>
    <Link className="button button-primary" href="/">Revenir à l’accueil</Link>
  </div></section>;
}
