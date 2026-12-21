import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { ArrowLeft, Archive, Bold, Heading2, Italic, List, ListOrdered, Plus, RotateCcw, X } from "lucide-react";
import { items } from "./supabase";

export default function ItemEditor({ id, onChange, setDirty }) {
  const [item, setItem] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    items().select("*").eq("id", id).maybeSingle().then(({ data, error }) => {
      if (!active) return;
      if (error || !data) setError("This item could not be opened.");
      else setItem(data);
    });
    return () => { active = false; setDirty(false); };
  }, [id]);
  if (error) return <section className="library"><Link to="/" className="back"><ArrowLeft size={16} /> Workspace</Link><p role="alert">{error}</p></section>;
  return item ? <Editable item={item} setItem={setItem} onChange={onChange} setDirty={setDirty} /> :
    <section className="library" role="status">Opening item…</section>;
}

function Editable({ item, setItem, onChange, setDirty }) {
  const navigate = useNavigate();
  const [title, setTitle] = useState(item.title);
  const [body, setBody] = useState(item.body);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const dirty = title !== item.title || JSON.stringify(body) !== JSON.stringify(item.body);
  useEffect(() => { setDirty(dirty); }, [dirty, setDirty]);

  async function save(archive = false) {
    setBusy(true);
    setMessage("");
    try {
      const changes = { title: title.trim() || (item.kind === "page" ? "Untitled page" : "Untitled database"), body };
      if (archive) changes.archived_at = item.archived_at ? null : new Date().toISOString();
      const { data, error } = await items().update(changes).eq("id", item.id).eq("revision", item.revision).select().maybeSingle();
      if (error) throw error;
      if (!data) {
        setMessage("This item changed elsewhere. Your draft is still here. Copy your changes before reopening.");
        return;
      }
      setItem(data);
      setTitle(data.title);
      setBody(data.body);
      setDirty(false);
      if (archive) navigate(data.archived_at ? "/archive" : "/");
      else setMessage("Saved");
      await onChange();
    } catch { setMessage("Couldn't save. Your draft is still here."); }
    finally { setBusy(false); }
  }

  return <article className="editor-view">
    <div className="editor-top">
      <Link to={item.archived_at ? "/archive" : "/"} className="back" onClick={event => {
        if (dirty && !window.confirm("Leave with unsaved changes?")) event.preventDefault();
      }}><ArrowLeft size={17} /> Workspace</Link>
      <div className="actions">
        <button className="secondary" disabled={busy} onClick={() => save(true)}>
          {item.archived_at ? <RotateCcw size={16} /> : <Archive size={16} />}{item.archived_at ? "Restore" : "Archive"}
        </button>
        {!item.archived_at && <button className="primary" disabled={!dirty || busy} onClick={() => save()}>Save changes</button>}
      </div>
    </div>
    <p className="save-status" role="status">{busy ? "Saving…" : message || (dirty ? "Unsaved changes" : "")}</p>
    <div className="editor-content">
      <input className="title-input" aria-label="Item title" value={title} maxLength={200}
        onChange={event => { setTitle(event.target.value); setMessage(""); }} disabled={busy || Boolean(item.archived_at)} />
      {item.kind === "page" ? <PageEditor body={body} disabled={busy || Boolean(item.archived_at)} onChange={next => {
        setBody(next); setMessage("");
      }} /> : <DatabaseEditor body={body} disabled={busy || Boolean(item.archived_at)} onChange={next => {
        setBody(next); setMessage("");
      }} />}
    </div>
  </article>;
}

function PageEditor({ body, disabled, onChange }) {
  const editor = useEditor({
    extensions: [StarterKit.configure({ link: { openOnClick: false } })],
    content: body.document || "",
    editorProps: { attributes: { "aria-label": "Page content" } },
    editable: !disabled,
    onUpdate({ editor }) { onChange({ document: editor.getJSON() }); },
  });
  useEffect(() => { editor?.setEditable(!disabled); }, [disabled, editor]);
  return <div className="rich-editor">
    <div className="toolbar" aria-label="Formatting">
      {[[Bold, "Bold", "toggleBold"], [Italic, "Italic", "toggleItalic"], [Heading2, "Heading", "toggleHeading"],
        [List, "Bulleted list", "toggleBulletList"], [ListOrdered, "Numbered list", "toggleOrderedList"]].map(([Icon, name, action]) =>
        <button type="button" aria-label={name} title={name} key={name} className="icon-button" disabled={disabled || !editor}
          onClick={() => editor.chain().focus()[action](action === "toggleHeading" ? { level: 2 } : undefined).run()}><Icon size={17} /></button>)}
    </div>
    <EditorContent editor={editor} />
  </div>;
}

function DatabaseEditor({ body, disabled, onChange }) {
  const { columns = [], rows = [] } = body;
  const setColumns = columns => onChange({ columns, rows });
  const setRows = rows => onChange({ columns, rows });
  return <div className="database-editor">
    <div className="table-scroll">
      <table aria-label="Database records">
        <thead><tr>{columns.map(column => <th key={column.id}>
          <input aria-label={"Column name " + column.name} value={column.name} disabled={disabled} maxLength={100}
            onChange={event => setColumns(columns.map(c => c.id === column.id ? { ...c, name: event.target.value } : c))} />
          <select aria-label={"Column type for " + column.name} value={column.type} disabled={disabled}
            onChange={event => {
              const type = event.target.value;
              onChange({
                columns: columns.map(c => c.id === column.id ? { ...c, type } : c),
                rows: rows.map(row => {
                  const cells = { ...row.cells };
                  delete cells[column.id];
                  return { ...row, cells };
                }),
              });
            }}>
            <option value="text">Text</option><option value="number">Number</option><option value="date">Date</option><option value="check">Checkbox</option>
          </select>
        </th>)}<th><button className="secondary" disabled={disabled} onClick={() => setColumns([...columns,
          { id: crypto.randomUUID(), name: "New column", type: "text" }])}><Plus size={16} /> Column</button></th></tr></thead>
        <tbody>{rows.map((row, index) => <tr key={row.id}>{columns.map(column => {
          const value = row.cells[column.id];
          return <td key={column.id}><input aria-label={(column.name || "Column") + ", row " + (index + 1)}
            type={column.type === "check" ? "checkbox" : column.type}
            {...(column.type === "check" ? { checked: value === true } : { value: value ?? "" })}
            disabled={disabled} onChange={event => {
              const value = column.type === "check" ? event.target.checked : event.target.value;
              setRows(rows.map(r => r.id === row.id ? { ...r, cells: { ...r.cells, [column.id]: value } } : r));
            }} /></td>;
        })}<td><button className="icon-button" aria-label={"Remove row " + (index + 1)} disabled={disabled}
          onClick={() => setRows(rows.filter(r => r.id !== row.id))}><X size={16} /></button></td></tr>)}</tbody>
      </table>
    </div>
    <button className="secondary" disabled={disabled} onClick={() => setRows([...rows, { id: crypto.randomUUID(), cells: {} }])}><Plus size={17} /> Add row</button>
  </div>;
}
