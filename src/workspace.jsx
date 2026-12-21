import React, { useEffect, useState } from "react";
import { Link, NavLink, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { Archive, ArrowUpRight, FileText, LayoutGrid, LogOut, Plus, Search, ShieldCheck, Table2 } from "lucide-react";
import { items, supabase } from "./supabase";
import { Mark } from "./brand";
import ItemEditor from "./item-editor";

const label = { page: "Page", database: "Database" };
const icon = { page: FileText, database: Table2 };

export default function Workspace({ user }) {
  const navigate = useNavigate();
  const [list, setList] = useState([]);
  const [admin, setAdmin] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [dirty, setDirty] = useState(false);

  async function load() {
    const { data, error } = await items().select("id,title,kind,updated_at,archived_at").order("updated_at", { ascending: false });
    if (error) { setError("Couldn't load your workspace. Try again."); return; }
    setError("");
    setList(data);
  }

  useEffect(() => {
    load().finally(() => setLoading(false));
    supabase.rpc("web_workspace_is_admin").then(({ data }) => setAdmin(data === true));
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const warn = event => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function confirmLeave(event) {
    if (!dirty || window.confirm("Leave with unsaved changes?")) return true;
    event?.preventDefault();
    return false;
  }

  async function create(kind) {
    if (!confirmLeave()) return;
    setCreating(true);
    setError("");
    try {
      const { data, error } = await items().insert({
        kind, title: kind === "database" ? "Untitled database" : "Untitled page",
        body: kind === "database" ? { columns: [{ id: crypto.randomUUID(), name: "Name", type: "text" }], rows: [] } : {},
      }).select("id").single();
      if (error) throw error;
      setDirty(false);
      navigate("/item/" + data.id);
      await load();
    } catch { setError("Couldn't create the " + label[kind].toLowerCase() + ". Try again."); }
    finally { setCreating(false); }
  }

  async function signOut() {
    if (!confirmLeave()) return;
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) setError("Couldn't sign out. Try again.");
  }

  return <div className="workspace">
    <aside className="sidebar">
      <div className="sidebar-brand"><Mark /></div>
      <nav aria-label="Workspace">
        <NavLink to="/" end onClick={confirmLeave}><LayoutGrid size={17} /> All items</NavLink>
        <NavLink to="/pages" onClick={confirmLeave}><FileText size={17} /> Pages</NavLink>
        <NavLink to="/databases" onClick={confirmLeave}><Table2 size={17} /> Databases</NavLink>
        <NavLink to="/archive" onClick={confirmLeave}><Archive size={17} /> Archive</NavLink>
        {admin && <NavLink to="/admin" onClick={confirmLeave}><ShieldCheck size={17} /> Administration</NavLink>}
      </nav>
      <div className="account"><span className="account-icon">{user.email.slice(0, 1).toUpperCase()}</span><span title={user.email}>{user.email}</span>
        <button className="icon-button" aria-label="Sign out" title="Sign out" onClick={signOut}><LogOut size={17} /></button>
      </div>
    </aside>
    <main className="main-area">
      {error && <div className="alert outer-error" role="alert">{error} <button className="quiet" onClick={load}>Retry</button></div>}
      <Routes>
        <Route index element={<Library list={list} create={create} creating={creating} loading={loading} />} />
        <Route path="pages" element={<Library key="pages" list={list} kind="page" create={create} creating={creating} loading={loading} />} />
        <Route path="databases" element={<Library key="databases" list={list} kind="database" create={create} creating={creating} loading={loading} />} />
        <Route path="archive" element={<Library key="archive" list={list} archived loading={loading} />} />
        <Route path="item/:id" element={<OpenItem onChange={load} setDirty={setDirty} />} />
        {admin && <Route path="admin" element={<Admin />} />}
        <Route path="*" element={<Library list={list} create={create} creating={creating} loading={loading} />} />
      </Routes>
    </main>
  </div>;
}

function OpenItem(props) {
  const { id } = useParams();
  return <ItemEditor key={id} id={id} {...props} />;
}

function Library({ list, kind, archived = false, create, creating, loading }) {
  const [search, setSearch] = useState("");
  const matches = list.filter(item => Boolean(item.archived_at) === archived &&
    (!kind || kind === item.kind) && item.title.toLowerCase().includes(search.trim().toLowerCase()));
  const title = archived ? "Archive" : kind ? label[kind] + "s" : "Your workspace";
  return <section className="library">
    <header className="section-heading"><div><h1>{title}</h1><p>{archived ? "Restore items you want to bring back." :
      kind ? "Find and open your " + label[kind].toLowerCase() + "s." : "Find your pages and databases in one place."}</p></div>
      {!archived && <div className="actions">
        {kind !== "database" && <button className="primary" disabled={creating} onClick={() => create("page")}><Plus size={17} /> New page</button>}
        {kind !== "page" && <button className="secondary" disabled={creating} onClick={() => create("database")}><Plus size={17} /> New database</button>}
      </div>}</header>
    <label className="search"><Search size={17} /><input aria-label="Search by title" placeholder="Search by title…" value={search} onChange={event => setSearch(event.target.value)} /></label>
    {loading ? <p role="status">Loading items…</p> : matches.length ? <div className="cards">{matches.map(item => {
      const Icon = icon[item.kind];
      return <Link className="item-card" to={"/item/" + item.id} key={item.id}>
        <span className={"item-symbol " + item.kind}><Icon size={20} /></span><ArrowUpRight size={17} className="card-arrow" />
        <strong>{item.title}</strong>
        <small>{label[item.kind]} · {new Date(item.updated_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</small>
      </Link>;
    })}</div> : <div className="empty"><FileText size={27} /><strong>{search ? "No matching items" : archived ? "Nothing archived" : "Nothing here yet"}</strong>
      {!search && !archived && <p>Create a {kind || "page or database"} to get started.</p>}
    </div>}
  </section>;
}

function Admin() {
  const [members, setMembers] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    supabase.rpc("web_workspace_members").then(({ data, error }) => {
      if (error) setError(true);
      else setMembers(data);
    });
  }, []);
  return <section className="library">
    <header className="section-heading"><div><h1>Administration</h1><p>Verified workspace accounts</p></div></header>
    {error ? <p role="alert">Couldn't load the account list.</p> : !members ? <p role="status">Loading accounts…</p> :
      <div className="table-scroll"><table><thead><tr><th>Email</th><th>Role</th><th>Joined</th></tr></thead>
        <tbody>{members.map(member => <tr key={member.account_id}><td>{member.email}</td>
          <td>{member.is_admin ? "Administrator" : "Member"}</td>
          <td>{new Date(member.joined_at).toLocaleDateString()}</td></tr>)}</tbody>
      </table></div>}
  </section>;
}
