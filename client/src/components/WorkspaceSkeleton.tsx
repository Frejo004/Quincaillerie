/** Structure de l'application pendant le premier chargement. */
export default function WorkspaceSkeleton() {
  return <div className="app-shell" role="status" aria-label="Préparation de votre espace">
    <aside className="sidebar" />
    <div className="app-content"><header className="topbar" /><main className="page-content"><div className="page-stack">
      <div className="skeleton" style={{ height: 62, maxWidth: 340 }} />
      <div className="stat-row">{[0, 1, 2].map(index => <div key={index} className="skeleton" style={{ height: 112 }} />)}</div>
      <div className="skeleton" style={{ height: 320 }} />
    </div></main></div>
  </div>;
}
