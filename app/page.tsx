"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { getSupabase } from "../lib/supabase";
import type { User } from "@supabase/supabase-js";

type Section = "overview" | "clients" | "products" | "orders" | "expenses" | "settings";
type Client = { id: string; full_name: string; email: string | null; phone: string | null; notes: string | null; created_at: string };
type Product = { id: string; name: string; sku: string | null; description: string | null; unit_price: number; stock_quantity: number; low_stock_threshold: number };
type Order = { id: string; client_id: string | null; status: "pending" | "processing" | "shipped" | "completed" | "cancelled"; total_amount: number; notes: string | null; created_at: string; bmai_clients?: { full_name: string } | null };
type Expense = { id: string; label: string; category: string; amount: number; spent_on: string; notes: string | null };
type OrderItem = { id: string; order_id: string; product_name: string; quantity: number; unit_price: number };
type Currency = "GNF" | "EUR" | "USD";

const navigation: { id: Section; label: string; icon: string }[] = [
  { id: "overview", label: "Vue d'ensemble", icon: "▦" },
  { id: "clients", label: "Clients", icon: "♙" },
  { id: "products", label: "Produits & stocks", icon: "□" },
  { id: "orders", label: "Commandes", icon: "▤" },
  { id: "expenses", label: "Dépenses", icon: "↘" },
  { id: "settings", label: "Paramètres", icon: "⚙" },
];
const statusLabels: Record<Order["status"], string> = {
  pending: "En attente", processing: "En préparation", shipped: "Expédiée", completed: "Terminée", cancelled: "Annulée",
};
const money = (value: number, currency: Currency) => new Intl.NumberFormat("fr-FR", { style: "currency", currency, maximumFractionDigits: currency === "GNF" ? 0 : 2 }).format(value || 0);
const dateLabel = (value: string) => new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value));

export default function Home() {
  const supabase = getSupabase();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authNotice, setAuthNotice] = useState("");
  const [section, setSection] = useState<Section>("overview");
  const [currency, setCurrency] = useState<Currency>("GNF");
  const [clients, setClients] = useState<Client[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [showClientForm, setShowClientForm] = useState(false);
  const [showProductForm, setShowProductForm] = useState(false);
  const [showOrderForm, setShowOrderForm] = useState(false);
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [clientForm, setClientForm] = useState({ full_name: "", email: "", phone: "", notes: "" });
  const [productForm, setProductForm] = useState({ name: "", sku: "", unit_price: "", stock_quantity: "", low_stock_threshold: "5", description: "" });
  const [orderForm, setOrderForm] = useState({ client_id: "", product_id: "", quantity: "1", notes: "" });
  const [expenseForm, setExpenseForm] = useState({ label: "", category: "Autre", amount: "", spent_on: new Date().toISOString().slice(0, 10), notes: "" });

  const loadWorkspace = useCallback(async () => {
    if (!supabase) return;
    const [clientResult, productResult, orderResult, expenseResult, settingsResult, itemResult] = await Promise.all([
      supabase.from("bmai_clients").select("*").order("created_at", { ascending: false }),
      supabase.from("bmai_products").select("*").order("created_at", { ascending: false }),
      supabase.from("bmai_orders").select("*, bmai_clients(full_name)").order("created_at", { ascending: false }),
      supabase.from("bmai_expenses").select("*").order("spent_on", { ascending: false }),
      supabase.from("bmai_settings").select("currency").maybeSingle(),
      supabase.from("bmai_order_items").select("*"),
    ]);
    const firstError = clientResult.error || productResult.error || orderResult.error || expenseResult.error || settingsResult.error || itemResult.error;
    if (firstError) { setNotice("Chargement impossible : " + firstError.message); return; }
    setClients((clientResult.data || []) as Client[]);
    setProducts((productResult.data || []) as Product[]);
    setOrders((orderResult.data || []) as Order[]);
    setOrderItems((itemResult.data || []) as OrderItem[]);
    setExpenses((expenseResult.data || []) as Expense[]);
    if (settingsResult.data?.currency) setCurrency(settingsResult.data.currency as Currency);
  }, [supabase]);

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setUser(data.session?.user ?? null);
      setLoading(false);
      // The user-dependent effect below loads private data after auth state settles.
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUser(session?.user ?? null);
      if (!session?.user) { setClients([]); setProducts([]); setOrders([]); setExpenses([]); }
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [supabase, loadWorkspace]);

  useEffect(() => { if (user) void loadWorkspace(); }, [user, loadWorkspace]);

  const confirmedRevenue = useMemo(() => orders.filter(o => o.status === "completed").reduce((sum, o) => sum + Number(o.total_amount), 0), [orders]);
  const expenseTotal = useMemo(() => expenses.reduce((sum, e) => sum + Number(e.amount), 0), [expenses]);
  const profit = confirmedRevenue - expenseTotal;
  const lowStock = products.filter(p => p.stock_quantity <= p.low_stock_threshold);
  const filteredClients = clients.filter(c => (c.full_name + " " + (c.email || "") + " " + (c.phone || "")).toLowerCase().includes(search.toLowerCase()));

  async function handleAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setAuthBusy(true); setAuthNotice("");
    const result = authMode === "signup"
      ? await supabase.auth.signUp({ email: authEmail.trim(), password: authPassword })
      : await supabase.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword });
    setAuthBusy(false);
    if (result.error) { setAuthNotice(result.error.message); return; }
    if (authMode === "signup" && !result.data.session) {
      setAuthNotice("Compte créé. Consulte ta boîte e-mail pour confirmer ton adresse, puis connecte-toi.");
    } else {
      setAuthNotice("Connexion réussie.");
    }
  }

  async function signOut() { if (supabase) await supabase.auth.signOut(); }

  async function changeCurrency(next: Currency) {
    if (!supabase || !user) return;
    if (products.length + orders.length + expenses.length > 0) {
      setNotice("La devise est verrouillée après la première saisie pour éviter de fausser vos montants.");
      return;
    }
    const { error } = await supabase.from("bmai_settings").upsert({ user_id: user.id, currency: next, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) setNotice(error.message);
    else { setCurrency(next); setNotice("Devise du compte enregistrée."); }
  }

  async function addClient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!supabase || !user) return;
    setBusy(true);
    const { error } = await supabase.from("bmai_clients").insert({ user_id: user.id, ...clientForm, email: clientForm.email || null, phone: clientForm.phone || null, notes: clientForm.notes || null });
    setBusy(false);
    if (error) { setNotice(error.message); return; }
    setClientForm({ full_name: "", email: "", phone: "", notes: "" }); setShowClientForm(false); setNotice("Client enregistré."); await loadWorkspace();
  }

  async function addProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!supabase || !user) return;
    const price = Number(productForm.unit_price), stock = Number(productForm.stock_quantity), threshold = Number(productForm.low_stock_threshold);
    if (!Number.isFinite(price) || price < 0 || !Number.isInteger(stock) || stock < 0 || !Number.isInteger(threshold) || threshold < 0) { setNotice("Vérifie le prix et les quantités."); return; }
    setBusy(true);
    const { error } = await supabase.from("bmai_products").insert({ user_id: user.id, name: productForm.name, sku: productForm.sku || null, description: productForm.description || null, unit_price: price, stock_quantity: stock, low_stock_threshold: threshold });
    setBusy(false);
    if (error) { setNotice(error.message); return; }
    setProductForm({ name: "", sku: "", unit_price: "", stock_quantity: "", low_stock_threshold: "5", description: "" }); setShowProductForm(false); setNotice("Produit enregistré."); await loadWorkspace();
  }

  async function changeStock(product: Product, delta: number) {
    if (!supabase) return;
    const next = product.stock_quantity + delta;
    if (next < 0) { setNotice("Le stock ne peut pas être négatif."); return; }
    const { error } = await supabase.from("bmai_products").update({ stock_quantity: next, updated_at: new Date().toISOString() }).eq("id", product.id);
    if (error) setNotice(error.message); else { setNotice("Stock mis à jour."); await loadWorkspace(); }
  }

  async function deleteProduct(product: Product) {
    if (!supabase || !window.confirm("Supprimer ce produit ?")) return;
    const { error } = await supabase.from("bmai_products").delete().eq("id", product.id);
    if (error) setNotice("Suppression impossible : ce produit est peut-être utilisé dans une commande."); else { setNotice("Produit supprimé."); await loadWorkspace(); }
  }

  async function addOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!supabase || !user) return;
    const product = products.find(p => p.id === orderForm.product_id);
    const quantity = Number(orderForm.quantity);
    if (!product || !Number.isInteger(quantity) || quantity < 1) { setNotice("Choisis un produit et une quantité valide."); return; }
    if (quantity > product.stock_quantity) { setNotice("Stock insuffisant pour cette commande."); return; }
    setBusy(true);
    const total = Number(product.unit_price) * quantity;
    const { data: order, error: orderError } = await supabase.from("bmai_orders").insert({ user_id: user.id, client_id: orderForm.client_id || null, total_amount: total, notes: orderForm.notes || null, status: "pending" }).select().single();
    if (orderError || !order) { setBusy(false); setNotice(orderError?.message || "La commande n'a pas pu être créée."); return; }
    const { error: itemError } = await supabase.from("bmai_order_items").insert({ user_id: user.id, order_id: order.id, product_id: product.id, product_name: product.name, quantity, unit_price: product.unit_price });
    if (itemError) {
      await supabase.from("bmai_orders").delete().eq("id", order.id);
      setBusy(false); setNotice(itemError.message); return;
    }
    const { error: stockError } = await supabase.from("bmai_products").update({ stock_quantity: product.stock_quantity - quantity, updated_at: new Date().toISOString() }).eq("id", product.id);
    if (stockError) {
      await supabase.from("bmai_order_items").delete().eq("order_id", order.id);
      await supabase.from("bmai_orders").delete().eq("id", order.id);
      setBusy(false); setNotice("La mise à jour du stock a échoué : " + stockError.message); return;
    }
    setBusy(false); setOrderForm({ client_id: "", product_id: "", quantity: "1", notes: "" }); setShowOrderForm(false); setNotice("Commande enregistrée et stock actualisé."); await loadWorkspace();
  }

  async function updateOrderStatus(order: Order, status: Order["status"]) {
    if (!supabase) return;
    const { error } = await supabase.rpc("bmai_set_order_status", { p_order_id: order.id, p_status: status });
    if (error) setNotice(error.message);
    else { setNotice(status === "cancelled" ? "Commande annulée et stock restitué." : "Statut de commande mis à jour."); await loadWorkspace(); }
  }

  async function addExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!supabase || !user) return;
    const amount = Number(expenseForm.amount);
    if (!Number.isFinite(amount) || amount <= 0) { setNotice("Saisis un montant supérieur à zéro."); return; }
    setBusy(true);
    const { error } = await supabase.from("bmai_expenses").insert({ user_id: user.id, ...expenseForm, amount, notes: expenseForm.notes || null });
    setBusy(false);
    if (error) { setNotice(error.message); return; }
    setExpenseForm({ label: "", category: "Autre", amount: "", spent_on: new Date().toISOString().slice(0, 10), notes: "" }); setShowExpenseForm(false); setNotice("Dépense enregistrée."); await loadWorkspace();
  }

  async function deleteExpense(expense: Expense) {
    if (!supabase || !window.confirm("Supprimer cette dépense ?")) return;
    const { error } = await supabase.from("bmai_expenses").delete().eq("id", expense.id);
    if (error) setNotice(error.message); else { setNotice("Dépense supprimée."); await loadWorkspace(); }
  }

  if (loading) return <main className="auth-screen"><div className="auth-card"><span className="brand-mark">B</span><h1>Business Manager AI</h1><p>Chargement de votre espace sécurisé…</p></div></main>;
  if (!supabase) return <main className="auth-screen"><div className="auth-card"><span className="brand-mark">B</span><h1>Configuration nécessaire</h1><p>Les paramètres de connexion à la base de données ne sont pas encore configurés pour cet environnement.</p></div></main>;
  if (!user) return <main className="auth-screen"><form className="auth-card" onSubmit={handleAuth}><span className="brand-mark">B</span><div className="eyebrow">VOTRE ESPACE DE GESTION</div><h1>{authMode === "login" ? "Bon retour 👋" : "Créer votre compte"}</h1><p>Connectez-vous pour retrouver vos clients, produits et commandes.</p><label>Adresse e-mail<input type="email" value={authEmail} onChange={e => setAuthEmail(e.target.value)} placeholder="vous@exemple.com" required autoComplete="email" /></label><label>Mot de passe<input type="password" value={authPassword} onChange={e => setAuthPassword(e.target.value)} placeholder="8 caractères minimum" minLength={8} required autoComplete={authMode === "login" ? "current-password" : "new-password"} /></label>{authNotice && <div className="notice">{authNotice}</div>}<button className="primary-button auth-submit" disabled={authBusy}>{authBusy ? "Patiente…" : authMode === "login" ? "Se connecter" : "Créer mon compte"}</button><button type="button" className="auth-switch" onClick={() => { setAuthMode(authMode === "login" ? "signup" : "login"); setAuthNotice(""); }}>{authMode === "login" ? "Pas encore de compte ? Créer un compte" : "Déjà inscrit ? Se connecter"}</button><small className="auth-foot">Vos données restent privées et accessibles uniquement depuis votre compte.</small></form></main>;

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={e => { e.preventDefault(); setSection("overview"); }}><span className="brand-mark">B</span><span>Business<span className="brand-light">Manager</span><small>AI</small></span></a>
        <div className="workspace-label">ESPACE DE TRAVAIL</div>
        <nav className="side-nav" aria-label="Navigation principale">{navigation.map(item => <button key={item.id} className={section === item.id ? "nav-item active" : "nav-item"} onClick={() => setSection(item.id)}><span className="nav-icon">{item.icon}</span>{item.label}</button>)}</nav>
        <div className="sidebar-bottom"><div className="help-card"><span className="help-icon">✦</span><strong>Votre commerce, organisé</strong><p>Clients, commandes et dépenses réunis au même endroit.</p></div><div className="profile"><span className="avatar">{(user.email || "BM").slice(0, 2).toUpperCase()}</span><span className="profile-text"><strong>{user.email}</strong><small>Compte connecté</small></span><button className="logout-button" onClick={signOut}>Quitter</button></div></div>
      </aside>
      <section className="main-area">
        <header className="topbar"><div className="breadcrumb">Espace de travail <span>/</span> <strong>{navigation.find(n => n.id === section)?.label}</strong></div><div className="top-actions"><select className="currency-select" aria-label="Devise" value={currency} onChange={e => void changeCurrency(e.target.value as Currency)} disabled={products.length + orders.length + expenses.length > 0} title={products.length + orders.length + expenses.length > 0 ? "La devise ne peut plus être modifiée après la première saisie." : "Choisir la devise du compte"}><option value="GNF">GNF</option><option value="EUR">EUR</option><option value="USD">USD</option></select><span className="secure-pill">● COMPTE PRIVÉ</span></div></header>
        <div className="content">
          <div className="welcome-row"><div><div className="eyebrow">VOTRE ACTIVITÉ EN UN COUP D'ŒIL</div><h1>{section === "overview" ? "Bonjour, bienvenue 👋" : navigation.find(n => n.id === section)?.label}</h1><p className="subheading">{section === "overview" ? "Voici les chiffres de votre commerce." : "Gérez vos informations depuis votre espace personnel."}</p></div><button className="date-button" onClick={() => void loadWorkspace()}>↻ &nbsp; Actualiser</button></div>
          {notice && <div className="notice"><span>ⓘ</span>{notice}<button onClick={() => setNotice("")} aria-label="Fermer">×</button></div>}
          {section === "overview" && <>
            <div className="stats-grid">
              <article className="stat-card"><div className="stat-top"><span>Ventes terminées</span><span className="stat-icon green">↗</span></div><strong>{money(confirmedRevenue, currency)}</strong><small className="stat-foot">Commandes terminées</small></article>
              <article className="stat-card"><div className="stat-top"><span>Commandes</span><span className="stat-icon blue">▤</span></div><strong>{orders.length}</strong><small className="stat-foot">Toutes vos commandes</small></article>
              <article className="stat-card"><div className="stat-top"><span>Clients</span><span className="stat-icon purple">♙</span></div><strong>{clients.length}</strong><small className="stat-foot">Contacts enregistrés</small></article>
              <article className="stat-card"><div className="stat-top"><span>Stock à surveiller</span><span className="stat-icon orange">!</span></div><strong>{lowStock.length}</strong><small className="stat-foot">Produits sous le seuil choisi</small></article>
            </div>
            <div className="stats-grid secondary-stats"><article className="stat-card"><div className="stat-top"><span>Dépenses enregistrées</span></div><strong>{money(expenseTotal, currency)}</strong><small className="stat-foot">Total des dépenses</small></article><article className="stat-card"><div className="stat-top"><span>Résultat estimé</span></div><strong className={profit < 0 ? "negative" : ""}>{money(profit, currency)}</strong><small className="stat-foot">Ventes terminées moins dépenses</small></article></div>
            <div className="dashboard-grid"><article className="panel"><div className="panel-heading"><div><h2>Commandes récentes</h2><p>Suivez les dernières commandes</p></div><button className="text-button" onClick={() => setSection("orders")}>Voir tout →</button></div><div className="table-wrap"><table><thead><tr><th>DATE</th><th>CLIENT</th><th>MONTANT</th><th>STATUT</th></tr></thead><tbody>{orders.slice(0,5).map(o => <tr key={o.id}><td>{dateLabel(o.created_at)}</td><td>{o.bmai_clients?.full_name || "Client sans fiche"}</td><td>{money(Number(o.total_amount), currency)}</td><td><span className={"status-badge " + o.status}>{statusLabels[o.status]}</span></td></tr>)}</tbody></table>{orders.length === 0 && <p className="empty-state">Aucune commande pour le moment.</p>}</div></article><article className="panel"><div className="panel-heading"><div><h2>Stocks à surveiller</h2><p>Produits à réapprovisionner</p></div><button className="text-button" onClick={() => setSection("products")}>Produits →</button></div>{lowStock.slice(0,5).map(p => <div className="stock-row" key={p.id}><span className="product-dot">{p.name.slice(0,1).toUpperCase()}</span><span className="stock-name">{p.name}<small>Seuil : {p.low_stock_threshold}</small></span><strong className="low-stock">{p.stock_quantity} <small>unités</small></strong></div>)}{lowStock.length === 0 && <p className="empty-state">Aucun stock faible. Tout va bien !</p>}</article></div>
          </>}
          {section === "clients" && <article className="panel full-panel"><div className="panel-heading"><div><h2>Votre fichier clients</h2><p>Les contacts sont sauvegardés dans votre compte.</p></div><button className="primary-button" onClick={() => setShowClientForm(v => !v)}>＋ Ajouter un client</button></div>{showClientForm && <form className="client-form" onSubmit={addClient}><label>Nom complet<input value={clientForm.full_name} onChange={e => setClientForm({ ...clientForm, full_name: e.target.value })} required placeholder="Nom du client" /></label><label>E-mail<input type="email" value={clientForm.email} onChange={e => setClientForm({ ...clientForm, email: e.target.value })} placeholder="client@exemple.com" /></label><label>Téléphone<input value={clientForm.phone} onChange={e => setClientForm({ ...clientForm, phone: e.target.value })} placeholder="+224 ..." /></label><label>Notes<input value={clientForm.notes} onChange={e => setClientForm({ ...clientForm, notes: e.target.value })} placeholder="Informations utiles" /></label><button className="primary-button" disabled={busy}>Enregistrer</button></form>}<input className="search-input" value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher un client..." /><div className="table-wrap"><table><thead><tr><th>NOM</th><th>E-MAIL</th><th>TÉLÉPHONE</th><th>AJOUTÉ LE</th></tr></thead><tbody>{filteredClients.map(c => <tr key={c.id}><td><strong>{c.full_name}</strong></td><td>{c.email || "—"}</td><td>{c.phone || "—"}</td><td>{dateLabel(c.created_at)}</td></tr>)}</tbody></table>{filteredClients.length === 0 && <p className="empty-state">Aucun client trouvé. Ajoutez votre premier contact.</p>}</div></article>}
          {section === "products" && <article className="panel full-panel"><div className="panel-heading"><div><h2>Produits & stocks</h2><p>Ajoutez vos articles et actualisez les quantités.</p></div><button className="primary-button" onClick={() => setShowProductForm(v => !v)}>＋ Ajouter un produit</button></div>{showProductForm && <form className="client-form product-form" onSubmit={addProduct}><label>Nom du produit<input value={productForm.name} onChange={e => setProductForm({ ...productForm, name: e.target.value })} required /></label><label>Prix unitaire ({currency})<input type="number" min="0" step="any" value={productForm.unit_price} onChange={e => setProductForm({ ...productForm, unit_price: e.target.value })} required /></label><label>Quantité en stock<input type="number" min="0" step="1" value={productForm.stock_quantity} onChange={e => setProductForm({ ...productForm, stock_quantity: e.target.value })} required /></label><label>Seuil d'alerte<input type="number" min="0" step="1" value={productForm.low_stock_threshold} onChange={e => setProductForm({ ...productForm, low_stock_threshold: e.target.value })} /></label><label>Référence<input value={productForm.sku} onChange={e => setProductForm({ ...productForm, sku: e.target.value })} /></label><label>Description<input value={productForm.description} onChange={e => setProductForm({ ...productForm, description: e.target.value })} /></label><button className="primary-button" disabled={busy}>Enregistrer le produit</button></form>}<div className="table-wrap"><table><thead><tr><th>PRODUIT</th><th>PRIX</th><th>STOCK</th><th>DISPONIBILITÉ</th><th>AJUSTER</th><th></th></tr></thead><tbody>{products.map(p => <tr key={p.id}><td><strong>{p.name}</strong><small className="cell-sub">{p.sku || "Sans référence"}</small></td><td>{money(Number(p.unit_price), currency)}</td><td>{p.stock_quantity}</td><td><span className={"status-badge " + (p.stock_quantity <= p.low_stock_threshold ? "pending" : "completed")}>{p.stock_quantity <= p.low_stock_threshold ? "Stock faible" : "Disponible"}</span></td><td><button className="mini-button" onClick={() => void changeStock(p, -1)} aria-label="Retirer une unité">−</button><button className="mini-button" onClick={() => void changeStock(p, 1)} aria-label="Ajouter une unité">＋</button></td><td><button className="delete-button" onClick={() => void deleteProduct(p)}>Supprimer</button></td></tr>)}</tbody></table>{products.length === 0 && <p className="empty-state">Aucun produit. Ajoutez votre premier article.</p>}</div></article>}
          {section === "orders" && <article className="panel full-panel"><div className="panel-heading"><div><h2>Suivi des commandes</h2><p>Une commande déduit automatiquement les articles du stock.</p></div><button className="primary-button" onClick={() => setShowOrderForm(v => !v)}>＋ Nouvelle commande</button></div>{showOrderForm && <form className="client-form" onSubmit={addOrder}><label>Client<select value={orderForm.client_id} onChange={e => setOrderForm({ ...orderForm, client_id: e.target.value })}><option value="">Client sans fiche</option>{clients.map(c => <option key={c.id} value={c.id}>{c.full_name}</option>)}</select></label><label>Produit<select required value={orderForm.product_id} onChange={e => setOrderForm({ ...orderForm, product_id: e.target.value })}><option value="">Choisir un produit</option>{products.map(p => <option key={p.id} value={p.id}>{p.name} — {money(Number(p.unit_price), currency)} (stock : {p.stock_quantity})</option>)}</select></label><label>Quantité<input type="number" min="1" step="1" value={orderForm.quantity} onChange={e => setOrderForm({ ...orderForm, quantity: e.target.value })} required /></label><label>Notes<input value={orderForm.notes} onChange={e => setOrderForm({ ...orderForm, notes: e.target.value })} /></label><button className="primary-button" disabled={busy}>Créer la commande</button></form>}<div className="table-wrap"><table><thead><tr><th>DATE</th><th>CLIENT</th><th>MONTANT</th><th>STATUT</th><th>MODIFIER LE STATUT</th></tr></thead><tbody>{orders.map(o => <tr key={o.id}><td>{dateLabel(o.created_at)}</td><td>{o.bmai_clients?.full_name || "Sans fiche"}</td><td>{money(Number(o.total_amount), currency)}</td><td><span className={"status-badge " + o.status}>{statusLabels[o.status]}</span></td><td><select className="status-select" value={o.status} onChange={e => void updateOrderStatus(o, e.target.value as Order["status"])}>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><button type="button" className="invoice-button" onClick={() => setInvoiceOrder(o)}>Facture PDF</button></td></tr>)}</tbody></table>{orders.length === 0 && <p className="empty-state">Aucune commande enregistrée.</p>}</div></article>}
          {section === "expenses" && <article className="panel full-panel"><div className="panel-heading"><div><h2>Dépenses du commerce</h2><p>Suivez les sorties d'argent et votre résultat estimé.</p></div><button className="primary-button" onClick={() => setShowExpenseForm(v => !v)}>＋ Ajouter une dépense</button></div><div className="expense-summary"><span>Total enregistré</span><strong>{money(expenseTotal, currency)}</strong></div>{showExpenseForm && <form className="client-form" onSubmit={addExpense}><label>Libellé<input value={expenseForm.label} onChange={e => setExpenseForm({ ...expenseForm, label: e.target.value })} required placeholder="Ex. Achat de marchandises" /></label><label>Catégorie<select value={expenseForm.category} onChange={e => setExpenseForm({ ...expenseForm, category: e.target.value })}><option>Marchandises</option><option>Transport</option><option>Loyer</option><option>Internet & téléphone</option><option>Salaires</option><option>Autre</option></select></label><label>Montant ({currency})<input type="number" min="0.01" step="any" value={expenseForm.amount} onChange={e => setExpenseForm({ ...expenseForm, amount: e.target.value })} required /></label><label>Date<input type="date" value={expenseForm.spent_on} onChange={e => setExpenseForm({ ...expenseForm, spent_on: e.target.value })} required /></label><label>Notes<input value={expenseForm.notes} onChange={e => setExpenseForm({ ...expenseForm, notes: e.target.value })} /></label><button className="primary-button" disabled={busy}>Enregistrer la dépense</button></form>}<div className="table-wrap"><table><thead><tr><th>DATE</th><th>DÉPENSE</th><th>CATÉGORIE</th><th>MONTANT</th><th></th></tr></thead><tbody>{expenses.map(e => <tr key={e.id}><td>{dateLabel(e.spent_on)}</td><td><strong>{e.label}</strong></td><td>{e.category}</td><td>{money(Number(e.amount), currency)}</td><td><button className="delete-button" onClick={() => void deleteExpense(e)}>Supprimer</button></td></tr>)}</tbody></table>{expenses.length === 0 && <p className="empty-state">Aucune dépense enregistrée.</p>}</div></article>}
          {section === "settings" && <article className="panel full-panel settings-panel"><div className="panel-heading"><div><h2>Paramètres du compte</h2><p>Gérez les préférences de votre espace Business Manager AI.</p></div></div><div className="settings-grid"><section className="settings-card"><div className="settings-icon">¤</div><div><h3>Devise du commerce</h3><p>Choisissez la devise utilisée pour afficher vos prix, ventes et dépenses.</p></div><select className="settings-select" aria-label="Devise du commerce" value={currency} onChange={e => void changeCurrency(e.target.value as Currency)} disabled={products.length + orders.length + expenses.length > 0}><option value="GNF">Franc guinéen (GNF)</option><option value="EUR">Euro (EUR)</option><option value="USD">Dollar américain (USD)</option></select><small className="settings-help">{products.length + orders.length + expenses.length > 0 ? "La devise est verrouillée car des données financières sont déjà enregistrées." : "La devise sera sauvegardée dans votre compte."}</small></section><section className="settings-card"><div className="settings-icon">♙</div><div><h3>Informations du compte</h3><p>Adresse e-mail associée à votre espace privé.</p></div><strong className="account-email">{user.email}</strong><small className="settings-help">Vos données sont isolées dans votre compte.</small></section><section className="settings-card"><div className="settings-icon">↪</div><div><h3>Session</h3><p>Fermez votre session sur cet appareil.</p></div><button className="settings-logout" onClick={signOut}>Se déconnecter</button></section></div></article>}
          {invoiceOrder && <div className="invoice-overlay" role="dialog" aria-modal="true" aria-label="Aperçu de la facture"><section className="invoice-sheet"><div className="invoice-toolbar"><button type="button" className="date-button" onClick={() => setInvoiceOrder(null)}>Fermer</button><button type="button" className="primary-button" onClick={() => window.print()}>Imprimer / Enregistrer en PDF</button></div><div className="invoice-heading"><div><div className="eyebrow">FACTURE</div><h2>Business Manager AI</h2><p>Document généré depuis votre espace de gestion</p></div><div className="invoice-number"><strong>FACTURE</strong><span>#{invoiceOrder.id.slice(0, 8).toUpperCase()}</span><small>{dateLabel(invoiceOrder.created_at)}</small></div></div><div className="invoice-parties"><div><small>FACTURÉ À</small><strong>{invoiceOrder.bmai_clients?.full_name || "Client sans fiche"}</strong></div><div><small>ÉMETTEUR</small><strong>{user.email || "Votre commerce"}</strong></div></div><table className="invoice-table"><thead><tr><th>ARTICLE</th><th>QUANTITÉ</th><th>PRIX UNITAIRE</th><th>TOTAL</th></tr></thead><tbody>{orderItems.filter(item => item.order_id === invoiceOrder.id).map(item => <tr key={item.id}><td>{item.product_name}</td><td>{item.quantity}</td><td>{money(Number(item.unit_price), currency)}</td><td>{money(Number(item.unit_price) * Number(item.quantity), currency)}</td></tr>)}</tbody></table>{orderItems.every(item => item.order_id !== invoiceOrder.id) && <p className="invoice-empty">Aucun détail d'article n'est disponible pour cette commande.</p>}<div className="invoice-total"><span>Total à payer</span><strong>{money(Number(invoiceOrder.total_amount), currency)}</strong></div>{invoiceOrder.notes && <p className="invoice-notes"><strong>Notes :</strong> {invoiceOrder.notes}</p>}<div className="invoice-thanks">Merci pour votre confiance.</div></section></div>}
          <footer className="footer">© 2026 Business Manager AI <span>Vos données sont privées et sauvegardées.</span></footer>
        </div>
      </section>
    </main>
  );
}
