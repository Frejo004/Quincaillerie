/** Structure de l'application pendant le premier chargement. */
export default function WorkspaceSkeleton() {
  return <div role="status" aria-label="Préparation de votre espace">
    <header className="topbar" />
    <div className="page">
      <div className="skeleton" style={{ height: 44, maxWidth: 300 }} />
      <div className="figures">{[0, 1, 2].map(index => <div key={index} className="figure skeleton" style={{ height: 96 }} />)}</div>
      <div className="skeleton" style={{ height: 320 }} />
    </div>
  </div>;
}
