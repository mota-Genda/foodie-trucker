'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Brain, MessageCircle, Plus, Sparkles, Trash2 } from 'lucide-react';
import { askApi, checked, supabase } from '../lib/client';
import { localChatReply, statedFoodPreference } from '../lib/chat-policy.mjs';
import { moveDay, summarize } from '../lib/journal.mjs';

export function Chat({ data, demo, user, today, update, openMemory }) {
  const [id, setId] = useState(null);
  const [thread, setThread] = useState(null);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const [opening, setOpening] = useState(false);
  const bottom = useRef(null);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'nearest' }); }, [thread, pending]);

  async function open(next) {
    setOpening(true);
    setError('');
    try {
      const saved = demo ? next : checked(await supabase.from('threads').select().eq('id', next.id).single());
      setThread(saved);
      setId(saved.id);
      setDraft('');
    } catch (error) {
      setError(error.message);
    } finally {
      setOpening(false);
    }
  }

  async function send(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || pending || opening) return;
    setPending(text);
    setError('');
    try {
      let current = thread;
      if (!current) {
        current = { id: crypto.randomUUID(), title: text.slice(0, 75), messages: [] };
        if (!demo) checked(await supabase.from('threads').insert({ id: current.id, title: current.title, user_id: user.id }));
        setId(current.id);
        if (!demo) {
          setThread(current);
          update(state => ({ ...state, threads: [current, ...state.threads] }));
        }
      }
      let saved;
      if (demo) {
        const week = summarize(data.meals, data.metrics, moveDay(today, -6), today);
        const localReply = localChatReply(text);
        const preference = !localReply && statedFoodPreference(text);
        let answer = localReply || 'This is a local preview. With Groq connected, I can answer questions about food, cooking, fitness, nutrition, general health, and medicines.';
        if (!localReply && /\b(?:my|i|journal|logged)\b/i.test(text) && /\b(?:week|calori\w*|journal|log\w*|eat|food)\b/i.test(text)) {
          answer = week.daysLogged ? 'In your sample journal, you logged meals on ' + week.daysLogged + ' of the last 7 days and averaged ' + week.averageKcalOnLoggedDays + ' kcal across those logged days. Partial days can affect this average.' : 'There are no meal entries in the last 7 days.';
        }
        let memory;
        if (preference && data.profile.autoMemory) {
          memory = { id: crypto.randomUUID(), content: preference, source: 'assistant' };
          answer = 'I saved that food preference in your demo memory.';
        }
        if (current.messages.length >= 200) throw new Error('Start a new chat to continue.');
        saved = { ...current, messages: [...current.messages, { role: 'user', content: text }, { role: 'assistant', content: answer }] };
        update(state => ({ ...state, memories: memory && !state.memories.some(row => row.content === preference) ? [memory, ...state.memories] : state.memories }));
      } else {
        const reply = await askApi('chat', { id: current.id, day: today, text });
        saved = reply.thread;
        if (reply.memoryNotice) setError(reply.memoryNotice);
        const memory = await supabase.from('memories').select().order('created_at', { ascending: false });
        if (!memory.error) update(state => ({ ...state, memories: memory.data }));
      }
      update(state => ({ ...state, threads: [demo ? saved : { id: saved.id, title: saved.title }, ...state.threads.filter(row => row.id !== saved.id)] }));
      setId(saved.id);
      setThread(saved);
      setDraft('');
    } catch (error) {
      setError(error.message);
    } finally {
      setPending('');
    }
  }

  async function remove() {
    if (!id || !window.confirm('Delete this conversation?')) return;
    try {
      if (!demo) checked(await supabase.from('threads').delete().eq('id', id));
      update(state => ({ ...state, threads: state.threads.filter(item => item.id !== id) }));
      setThread(null);
      setId(null);
      setDraft('');
      setError('');
    } catch (error) {
      setError(error.message);
    }
  }

  return <><div className="page-heading"><div><h1>Ask Nourish</h1><p>Ask about food, cooking, fitness, general health, medicines, or your journal.</p></div><button className="secondary" onClick={openMemory}><Brain size={18}/> Memory</button></div>
    <div className="chat-layout">
      <aside className="card conversations"><button className="secondary" disabled={!!pending || opening} onClick={() => { setId(null); setThread(null); setDraft(''); setError(''); }}><Plus size={17}/> New chat</button>
        <h2>Past conversations</h2>
        {data.threads.length ? data.threads.map(item => <button className={'thread ' + (item.id === id ? 'active' : '')} key={item.id} onClick={() => open(item)} disabled={!!pending || opening}><MessageCircle size={16}/><span>{item.title}</span></button>) : <p>Conversations will appear here.</p>}
      </aside>
      <section className="card chat-panel">
        {thread && <div className="chat-header"><strong>{thread.title}</strong><button className="icon-button" aria-label="Delete conversation" disabled={!!pending || opening} onClick={remove}><Trash2 size={17}/></button></div>}
        <div className="messages">
          {!thread?.messages.length && !pending && <div className="chat-welcome"><span className="tile-icon mint"><Sparkles size={24}/></span><h2>How can I help?</h2><div className="suggestions">{['How did I eat this week?', 'What goes well with dal?', 'What have I logged recently?'].map(value => <button className="secondary" key={value} onClick={() => setDraft(value)}>{value}</button>)}</div></div>}
          {thread?.messages.map((message, i) => <div key={i} className={'message ' + message.role}>{message.content}</div>)}
          {pending && <><div className="message user">{pending}</div><p role="status">Nourish is thinking…</p></>}
          <div ref={bottom}/>
        </div>
        {error && <p role="alert" className="error chat-error">{error}</p>}
        <form className="composer" onSubmit={send}><input aria-label="Message Nourish" placeholder="Ask about food, fitness, health, or your journal…" value={draft} maxLength={2000} onChange={event => setDraft(event.target.value)} disabled={!!pending || opening}/><button className="primary" aria-label="Send message" disabled={!draft.trim() || !!pending || opening}><ArrowUp size={20}/></button></form>
      </section>
    </div>
  </>;
}

export function Memory({ data, demo, user, update, saveProfile }) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  async function run(operation) {
    setBusy(true);
    setStatus('');
    try { await operation(); } catch (error) { setStatus(error.message); } finally { setBusy(false); }
  }
  return <div className="form">
    <p>Saved context can help Groq answer food and fitness questions across conversations. You can add or remove it here.</p>
    <label className="check"><input type="checkbox" disabled={busy} checked={!!data.profile.autoMemory} onChange={event => {
      const enabled = event.target.checked;
      run(() => saveProfile({ ...data.profile, autoMemory: enabled }));
    }}/> Let Nourish remember food preferences I share</label>
    <form className="form" onSubmit={event => {
      event.preventDefault();
      const form = event.currentTarget;
      const content = new FormData(form).get('content').trim();
      if (!content) return;
      run(async () => {
        if (data.memories.some(row => row.content === content)) throw new Error('That memory already exists.');
        const item = { id: crypto.randomUUID(), content, source: 'user' };
        if (!demo) checked(await supabase.from('memories').insert({ ...item, user_id: user.id }));
        update(state => ({ ...state, memories: [item, ...state.memories] }));
        form.reset();
      });
    }}>
      <label>Add context<input name="content" required maxLength={240} placeholder="e.g. I prefer vegetarian dinners"/></label>
      <button className="secondary" disabled={busy}><Plus size={17}/> Add memory</button>
    </form>
    {data.memories.length ? <ul className="memory-list">{data.memories.map(item => <li key={item.id}><div>{item.content}<small>{item.source === 'user' ? 'Added by you' : 'Remembered by Nourish'}</small></div><button className="icon-button" aria-label={'Remove memory: ' + item.content} disabled={busy} onClick={() => run(async () => {
      if (!demo) checked(await supabase.from('memories').delete().eq('id', item.id));
      update(state => ({ ...state, memories: state.memories.filter(row => row.id !== item.id) }));
    })}><Trash2 size={17}/></button></li>)}</ul> : <p>No saved context yet.</p>}
    {status && <p role="alert" className="error">{status}</p>}
  </div>;
}
