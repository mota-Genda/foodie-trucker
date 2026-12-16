'use client';

import { useEffect, useRef, useState } from 'react';
import { Activity, CalendarDays, ChevronDown, LayoutDashboard, Leaf, LogOut, MessageCircle, Moon, Settings, Sun, X } from 'lucide-react';
import { demoData } from '../lib/demo.mjs';
import { dayKey } from '../lib/journal.mjs';
import { checked, loadJournal, preparePhoto, supabase } from '../lib/client';
import { Dashboard, Diary, Photo } from './dashboard';
import { Auth, MealForm, MetricForm, ProfileForm } from './forms';
import { Chat, Memory } from './chat';

const navigation = [
  ['dashboard', 'Overview', LayoutDashboard],
  ['diary', 'Food diary', CalendarDays],
  ['progress', 'Progress', Activity],
  ['chat', 'Ask Nourish', MessageCircle],
];
const localKey = 'nourish-journal-v1';

function todayClock() {
  return dayKey();
}

function ThemeButton({ dark, toggle, className = '' }) {
  return <button className={'icon-button theme-button ' + className} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={toggle}>
    {dark ? <Sun size={19}/> : <Moon size={19}/>}
  </button>;
}

export default function Journal() {
  const [session, setSession] = useState(undefined);
  const [dark, setDark] = useState(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem('nourish-theme') === 'dark';
      setDark(saved);
      document.documentElement.dataset.theme = saved ? 'dark' : 'light';
    } catch { /* Theme still works for the current session. */ }
    if (!supabase) { setSession(null); return; }
    const { data } = supabase.auth.onAuthStateChange((_, session) => setSession(session));
    return () => data.subscription.unsubscribe();
  }, []);

  function toggle() {
    const next = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    setDark(!dark);
    try { localStorage.setItem('nourish-theme', next); } catch { /* The current session can still switch themes. */ }
  }

  if (session === undefined) return <div className="entry" role="status">Loading Nourish…</div>;
  if (supabase && !session) return <><ThemeButton className="entry-theme" dark={dark} toggle={toggle}/><Auth/></>;
  return <Workspace key={session?.user.id || 'demo'} user={session?.user} dark={dark} toggleTheme={toggle}/>;
}

function Modal({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={event => { event.preventDefault(); close(); }}>
    <div className="dialog-heading"><h2 id="dialog-title">{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={close}><X size={20}/></button></div>
    {children}
  </dialog>;
}

function Workspace({ user, dark, toggleTheme }) {
  const demo = !user;
  const [today, setToday] = useState(todayClock);
  const [day, setDay] = useState(todayClock);
  const [data, setData] = useState(null);
  const current = useRef(null);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [view, go] = useState('dashboard');
  const [modal, setModal] = useState(null);
  const [account, setAccount] = useState(false);

  async function load() {
    setLoadError('');
    try {
      let result;
      if (demo) {
        const saved = localStorage.getItem(localKey);
        if (saved) {
          try { result = JSON.parse(saved); } catch { /* Recreate preview if browser data is invalid. */ }
        }
        result ||= demoData(dayKey());
      } else result = await loadJournal();
      current.current = result;
      setData(result);
    } catch (error) {
      setLoadError(error.message);
    }
  }
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    const timer = setInterval(() => {
      const next = dayKey();
      if (next !== today) {
        setToday(next);
        setDay(selected => selected === today ? next : selected);
      }
    }, 30000);
    return () => clearInterval(timer);
  }, [today]);

  function update(transform) {
    const next = transform(current.current);
    if (demo) {
      try { localStorage.setItem(localKey, JSON.stringify(next)); }
      catch { throw new Error('This browser’s demo storage is full or unavailable. Remove photos or use a connected account.'); }
    }
    current.current = next;
    setData(next);
  }
  function close() { setModal(null); }

  async function saveProfile(settings) {
    if (!settings.name) throw new Error('Enter your first name.');
    if (!demo) checked(await supabase.from('profiles').upsert({ user_id: user.id, settings }));
    update(state => ({ ...state, profile: settings }));
  }

  async function saveMeal(fields, file, existing) {
    if (!fields.name) throw new Error('Enter a name for the meal.');
    let photo = existing?.photo || null;
    const id = existing?.id || crypto.randomUUID();
    if (file) {
      if (demo) photo = await preparePhoto(file, true);
      else {
        const jpeg = await preparePhoto(file);
        photo = user.id + '/' + crypto.randomUUID() + '.jpg';
        checked(await supabase.storage.from('meal-photos').upload(photo, jpeg, { contentType: 'image/jpeg' }));
      }
    }
    let row = { ...fields, id, photo, created_at: existing?.created_at || new Date().toISOString() };
    if (!demo) {
      try {
        row = checked(await supabase.from('meals').upsert({ ...row, user_id: user.id }).select().single());
      } catch (error) {
        if (file) await supabase.storage.from('meal-photos').remove([photo]);
        throw error;
      }
      if (file && existing?.photo) {
        const cleanup = await supabase.storage.from('meal-photos').remove([existing.photo]);
        if (cleanup.error) setNotice('The meal was updated. Its previous photo could not be removed from storage.');
      }
    }
    update(state => ({ ...state, meals: [row, ...state.meals.filter(meal => meal.id !== id)] }));
    close();
  }

  async function deleteMeal(meal) {
    if (!window.confirm('Delete this meal?')) return;
    try {
      if (!demo) {
        checked(await supabase.from('meals').delete().eq('id', meal.id));
        if (meal.photo) {
          const cleanup = await supabase.storage.from('meal-photos').remove([meal.photo]);
          if (cleanup.error) setNotice('The meal was deleted. Its photo could not be removed from storage.');
        }
      }
      update(state => ({ ...state, meals: state.meals.filter(row => row.id !== meal.id) }));
      close();
    } catch (error) {
      setNotice(error.message);
      close();
    }
  }

  async function saveMetric(kind, value) {
    let metric = { steps: null, weight: null, ...current.current.metrics.find(row => row.day === day), day, [kind]: value };
    if (!demo) metric = checked(await supabase.from('metrics').upsert({ user_id: user.id, day, [kind]: value }, { onConflict: 'user_id,day', defaultToNull: false }).select().single());
    update(state => ({ ...state, metrics: [metric, ...state.metrics.filter(row => row.day !== day)] }));
    close();
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) setNotice(error.message);
  }

  if (loadError) return <div className="entry"><div className="card entry-card form"><h1>Couldn’t load your journal</h1><p role="alert">{loadError}</p><button className="primary" onClick={load}>Retry</button>{!demo && <button className="secondary" onClick={signOut}>Sign out</button>}</div></div>;
  if (!data) return <div className="entry" role="status">Loading your journal…</div>;
  if (!data.profile) return <div className="entry"><ThemeButton className="entry-theme" dark={dark} toggle={toggleTheme}/><div className="card entry-card form"><span className="logo-icon"><Leaf size={21}/></span><h1>Set up your journal</h1><p>Tell us a little about yourself and your goals.</p><ProfileForm save={saveProfile}/><button className="text-button" onClick={signOut}>Sign out</button></div></div>;

  const title = { meal: modal?.meal ? 'Edit meal' : 'Log a meal', steps: 'Log steps', weight: 'Log weight', profile: 'Your profile', memory: 'Chat memory' }[modal?.type];
  return <div className="app-shell">
    <aside className="sidebar">
      <button className="brand" onClick={() => go('dashboard')}><span className="logo-icon"><Leaf size={20}/></span><span>Nourish<small>FOOD JOURNAL</small></span></button>
      <nav aria-label="Main navigation">{navigation.map(([key, label, Icon]) => <button key={key} className={view === key ? 'nav-active' : ''} aria-current={view === key ? 'page' : undefined} onClick={() => go(key)}><Icon size={19}/><span>{label}</span></button>)}</nav>
      <div className="sidebar-foot"><button onClick={() => setModal({ type: 'profile' })}><Settings size={19}/> Settings</button></div>
    </aside>
    <div className="app-main">
      <header className="topbar">
        <div className="breadcrumb"><Leaf size={17}/><span>{navigation.find(([key]) => key === view)[1]}</span></div>
        <div className="account-wrap"><ThemeButton dark={dark} toggle={toggleTheme}/>{demo && <span className="demo-label">Demo mode</span>}
          <button className="account-button" aria-label="Account menu" aria-expanded={account} onClick={() => setAccount(!account)}><span className="avatar">{data.profile.name[0]?.toUpperCase()}</span><span className="account-name">{data.profile.name}</span><ChevronDown size={15}/></button>
          {account && <div className="card account-menu"><button onClick={() => { setAccount(false); setModal({ type: 'profile' }); }}><Settings size={17}/> Profile and settings</button>{!demo && <button onClick={signOut}><LogOut size={17}/> Sign out</button>}</div>}
        </div>
      </header>
      <main className="content">
        {notice && <div role="status" className="notice">{notice}<button className="icon-button" aria-label="Dismiss notice" onClick={() => setNotice('')}><X size={16}/></button></div>}
        {view === 'dashboard' || view === 'progress' ? <Dashboard key={view} data={data} day={day} today={today} setDay={setDay} modal={setModal} go={go} progress={view === 'progress'}/> : null}
        {view === 'diary' && <Diary data={data} day={day} today={today} setDay={setDay} modal={setModal}/>}
        <div hidden={view !== 'chat'}><Chat data={data} demo={demo} user={user} today={today} update={update} openMemory={() => setModal({ type: 'memory' })}/></div>
      </main>
    </div>
    {modal && <Modal title={title} close={close}>
      {modal.type === 'meal' && <>{modal.meal?.photo && <div className="edit-photo"><Photo path={modal.meal.photo} label={modal.meal.name}/></div>}<MealForm day={modal.meal?.day || day} demo={demo} save={saveMeal} meal={modal.meal}/>{modal.meal && <button className="text-button danger" onClick={() => deleteMeal(modal.meal)}>Delete meal</button>}</>}
      {['steps', 'weight'].includes(modal.type) && <MetricForm kind={modal.type} metric={data.metrics.find(row => row.day === day)} save={saveMetric}/>}
      {modal.type === 'profile' && <ProfileForm profile={data.profile} save={async settings => { await saveProfile(settings); close(); }}/>}
      {modal.type === 'memory' && <Memory data={data} demo={demo} user={user} update={update} saveProfile={saveProfile}/>}
    </Modal>}
  </div>;
}
