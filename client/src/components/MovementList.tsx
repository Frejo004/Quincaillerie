type Movement = { id: string; productName: string; movementType: string; quantityBase: number; createdAt: Date };

const labels: Record<string, string> = {
  sale: "Vente", inventory_adjustment: "Ajustement d’inventaire", purchase_entry: "Entrée de stock",
  customer_return: "Retour client", loss: "Perte", transfer: "Transfert",
};
const qty = (value: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3, signDisplay: "exceptZero" }).format(value);

export default function MovementList({ movements }: { movements: Movement[] }) {
  if (!movements.length) return <div className="empty"><p>Les entrées, ventes et inventaires validés apparaîtront ici.</p></div>;
  return <table className="ledger">
    <thead><tr><th scope="col">Article</th><th scope="col" className="extra">Opération</th><th scope="col" className="num">Quantité</th><th scope="col" className="num extra">Date</th></tr></thead>
    <tbody>{movements.map(movement => <tr key={movement.id}>
      <th scope="row">{movement.productName}<small>{labels[movement.movementType]}</small></th>
      <td className="extra">{labels[movement.movementType]}</td>
      <td className="num"><strong>{qty(movement.quantityBase)}</strong></td>
      <td className="num extra">{new Date(movement.createdAt).toLocaleDateString("fr-FR")}</td>
    </tr>)}</tbody>
  </table>;
}
