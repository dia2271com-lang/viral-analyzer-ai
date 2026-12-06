"use client";

import { useMemo, useState } from "react";

type Client = { id: number; name: string; email: string; phone: string };
type Product = { id: number; name: string; price: number; stock: number };
type Order = { id: number; client: string; item: string; amount: number; status: "Payée" | "En attente" | "Expédiée" };

const initialClients: Client[] = [
  { id: 1, name: "Aminata Camara", email: "aminata@example.com", phone: "+224 620 00 00 01" },
  { id: 2, name: "Moussa Diallo", email: "moussa@example.com", phone: "+224 620 00 00 02" },
  { id: 3, name: "Fatou Bah", email: "fatou@example.com", phone: "+224 620 00 00 03" },
];
const initialProducts: Product[] = [
  { id: 1, name: "Sac classique", price: 25, stock: 18 },
  { id: 2, name: "Montre élégante", price: 45, stock: 7 },
  { id: 3, name: "Écouteurs sans fil", price: 30, stock: 3 },
];
const initialOrders: Order[] = [
  { id: 1048, client: "Aminata Camara", item: "Sac classique", amount: 25, status: "Payée" },
  { id: 1047, client: "Moussa Diallo", item: "Montre élégante", amount: 45, status: "En attente" },
  { id: 1046, client: "Fatou Bah", item: "Écouteurs sans fil", amount: 30, status: "Expédiée" },
];

const nav = [
  { id: "overview", label: "Vue d'ensemble", icon: "▦" },
  { id: "clients", label: "Clients", icon: "♙" },
  { id: "products", label: "Produits & stocks", icon: "□" },
  { id: "orders", label: "Commandes", icon: "▤" },
] as const;

type Section = typeof nav[number]["id"];

export default function Home() {
  const [section, setSection] = useState<Section>("overview");
  const [clients, setClients] = useState(initialClients);
  const [products] = useState(initialProducts);
  const [orders, setOrders] = useState(initialOrders);
  const [showClientForm, setShowClientForm] = useState(false);
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("Données de démonstration — aucune donnée réelle n'est enregistrée.");

  const total = useMemo(() => orders.filter(o => o.status !== "En attente").reduce((sum, o) => sum + o.amount, 0), [orders]);
  const filteredClients = clients.filter(c => (c.name + c.email).toLowerCase().includes(search.toLowerCase()));

  function addClient(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!clientName.trim()) return;
    setClients(current => [...current, { id: Date.now(), name: clientName.trim(), email: clientEmail.trim(), phone: "—" }]);
    setClientName(""); setClientEmail(""); setShowClientForm(false);
    setNotice("Client ajouté à cette démonstration.");
  }

  function updateOrder(id: number, status: Order["status"]) {
    setOrders(current => current.map(order => order.id === id ? { ...order, status } : order));
    setNotice("Statut de commande mis à jour dans cette démonstration.");
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={() => setSection("overview")}>
          <span className="brand-mark">B</span><span>Business<span className="brand-light">Manager</span><small>AI</small></span>
        </a>
        <div className="workspace-label">ESPACE DE TRAVAIL</div>
        <nav className="side-nav" aria-label="Navigation principale">
          {nav.map(item => <button key={item.id} className={section === item.id ? "nav-item active" : "nav-item"} onClick={() => setSection(item.id)}><span className="nav-icon">{item.icon}</span>{item.label}</button>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><span className="help-icon">✦</span><strong>Un coup de main ?</strong><p>Votre espace de gestion, simplement.</p><button onClick={() => setNotice("Le centre d'aide sera ajouté dans une prochaine version.")}>Centre d'aide</button></div>
          <div className="profile"><span className="avatar">BM</span><span><strong>Mon commerce</strong><small>Compte de démonstration</small></span><span className="profile-dots">•••</span></div>
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumb">Espace de travail <span>/</span> <strong>{nav.find(n => n.id === section)?.label}</strong></div>
          <div className="top-actions"><span className="demo-pill"><i /> MODE DÉMO</span><button className="icon-button" aria-label="Notifications" onClick={() => setNotice("Aucune nouvelle notification.")}>♧</button><span className="avatar small-avatar">BM</span></div>
        </header>

        <div className="content">
          <div className="welcome-row">
            <div><div className="eyebrow">VOTRE ACTIVITÉ EN UN COUP D'ŒIL</div><h1>{section === "overview" ? "Bonjour, bienvenue 👋" : nav.find(n => n.id === section)?.label}</h1><p className="subheading">{section === "overview" ? "Voici ce qui se passe dans votre commerce aujourd'hui." : "Gérez vos informations et gardez votre activité organisée."}</p></div>
            <button className="date-button" onClick={() => setNotice("Période affichée : ce mois-ci.")}>◷ &nbsp; Ce mois-ci⌄</button>
          </div>

          {notice && <div className="notice"><span>ⓘ</span>{notice}<button onClick={() => setNotice("")} aria-label="Fermer">×</button></div>}

          {section === "overview" && <>
            <div className="stats-grid">
              <article className="stat-card"><div className="stat-top"><span>Chiffre d'affaires suivi</span><span className="stat-icon green">↗</span></div><strong>{total.toLocaleString("fr-FR")} €</strong><small className="stat-foot">Sur les commandes confirmées</small></article>
              <article className="stat-card"><div className="stat-top"><span>Commandes</span><span className="stat-icon blue">▤</span></div><strong>{orders.length}</strong><small className="stat-foot">Toutes les commandes de démo</small></article>
              <article className="stat-card"><div className="stat-top"><span>Clients</span><span className="stat-icon purple">♙</span></div><strong>{clients.length}</strong><small className="stat-foot">Dans votre fichier de démonstration</small></article>
              <article className="stat-card"><div className="stat-top"><span>Produits à surveiller</span><span className="stat-icon orange">!</span></div><strong>{products.filter(p => p.stock <= 5).length}</strong><small className="stat-foot">Stock faible (5 unités ou moins)</small></article>
            </div>
            <div className="dashboard-grid">
              <article className="panel orders-panel"><div className="panel-heading"><div><h2>Commandes récentes</h2><p>Suivez les dernières activités</p></div><button className="text-button" onClick={() => setSection("orders")}>Voir tout →</button></div>
                <div className="table-wrap"><table><thead><tr><th>COMMANDE</th><th>CLIENT</th><th>MONTANT</th><th>STATUT</th></tr></thead><tbody>{orders.slice(0,4).map(o => <tr key={o.id}><td>#{o.id}</td><td>{o.client}</td><td>{o.amount} €</td><td><span className={"status-badge " + (o.status === "Payée" ? "paid" : o.status === "Expédiée" ? "sent" : "pending")}>{o.status}</span></td></tr>)}</tbody></table></div>
              </article>
              <article className="panel stock-panel"><div className="panel-heading"><div><h2>État des stocks</h2><p>Produits à réapprovisionner</p></div><button className="text-button" onClick={() => setSection("products")}>Produits →</button></div>
                {products.map(p => <div className="stock-row" key={p.id}><span className="product-dot">{p.name.slice(0,1)}</span><span className="stock-name">{p.name}<small>{p.price} € / unité</small></span><strong className={p.stock <= 5 ? "low-stock" : ""}>{p.stock} <small>unités</small></strong></div>)}
              </article>
            </div>
            <article className="tip-banner"><span className="tip-spark">✦</span><div><strong>Gardez le contrôle de votre commerce</strong><p>Enregistrez vos clients, suivez les commandes et surveillez vos stocks depuis un seul espace.</p></div><button onClick={() => setSection("clients")}>Gérer mes clients →</button></article>
          </>}

          {section === "clients" && <article className="panel full-panel"><div className="panel-heading"><div><h2>Votre fichier clients</h2><p>Retrouvez et organisez vos contacts.</p></div><button className="primary-button" onClick={() => setShowClientForm(v => !v)}>＋ Ajouter un client</button></div>
            {showClientForm && <form className="client-form" onSubmit={addClient}><label>Nom du client<input value={clientName} onChange={e => setClientName(e.target.value)} placeholder="Ex. Marie Dupont" required /></label><label>Adresse e-mail<input type="email" value={clientEmail} onChange={e => setClientEmail(e.target.value)} placeholder="marie@exemple.com" /></label><button className="primary-button" type="submit">Enregistrer le client</button></form>}
            <input className="search-input" value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher un client..." />
            <div className="table-wrap"><table><thead><tr><th>NOM</th><th>EMAIL</th><th>TÉLÉPHONE</th></tr></thead><tbody>{filteredClients.map(c => <tr key={c.id}><td><strong>{c.name}</strong></td><td>{c.email || "—"}</td><td>{c.phone}</td></tr>)}</tbody></table></div>
          </article>}

          {section === "products" && <article className="panel full-panel"><div className="panel-heading"><div><h2>Produits & stocks</h2><p>Visualisez les quantités disponibles.</p></div><span className="demo-pill">EXEMPLE</span></div><div className="table-wrap"><table><thead><tr><th>PRODUIT</th><th>PRIX UNITAIRE</th><th>STOCK</th><th>DISPONIBILITÉ</th></tr></thead><tbody>{products.map(p => <tr key={p.id}><td><strong>{p.name}</strong></td><td>{p.price} €</td><td>{p.stock}</td><td><span className={"status-badge " + (p.stock <= 5 ? "pending" : "paid")}>{p.stock <= 5 ? "Stock faible" : "Disponible"}</span></td></tr>)}</tbody></table></div></article>}

          {section === "orders" && <article className="panel full-panel"><div className="panel-heading"><div><h2>Suivi des commandes</h2><p>Consultez les commandes et actualisez leur statut.</p></div><span className="demo-pill">EXEMPLE</span></div><div className="table-wrap"><table><thead><tr><th>COMMANDE</th><th>CLIENT</th><th>ARTICLE</th><th>MONTANT</th><th>STATUT</th><th>ACTION</th></tr></thead><tbody>{orders.map(o => <tr key={o.id}><td>#{o.id}</td><td>{o.client}</td><td>{o.item}</td><td>{o.amount} €</td><td><span className={"status-badge " + (o.status === "Payée" ? "paid" : o.status === "Expédiée" ? "sent" : "pending")}>{o.status}</span></td><td><select className="status-select" value={o.status} onChange={e => updateOrder(o.id, e.target.value as Order["status"])}><option>Payée</option><option>En attente</option><option>Expédiée</option></select></td></tr>)}</tbody></table></div></article>}
          <footer className="footer">© 2026 Business Manager AI <span>Une gestion plus simple, chaque jour.</span></footer>
        </div>
      </section>
    </main>
  );
}
