'use client';

import { useRef, useState } from 'react';
import { Camera, ImagePlus, Leaf, Sparkles, X } from 'lucide-react';
import { askApi, checked, preparePhoto, supabase } from '../lib/client';
import { bufferedEstimate, demoHasPortion, mealKinds, mealPortionMessage } from '../lib/journal.mjs';

export function Auth() {
  const [register, setRegister] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const credentials = { email: data.get('email'), password: data.get('password') };
    setBusy(true);
    setStatus('');
    try {
      const result = register
        ? await supabase.auth.signUp({ ...credentials, options: { emailRedirectTo: location.origin } })
        : await supabase.auth.signInWithPassword(credentials);
      const data = checked(result);
      if (!data.session) setStatus('Check your email to confirm your account.');
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  }
  return <div className="entry"><form className="card entry-card form" onSubmit={submit}>
    <span className="logo-icon"><Leaf size={21}/></span>
    <h1>{register ? 'Create your account' : 'Welcome to Nourish'}</h1>
    <p>Your personal food and movement journal.</p>
    <label>Email<input type="email" name="email" autoComplete="email" required /></label>
    <label>Password<input type="password" name="password" minLength={8} required autoComplete={register ? 'new-password' : 'current-password'}/></label>
    {status && <p role="status">{status}</p>}
    <button className="primary" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button>
    <button className="text-button" type="button" onClick={() => { setRegister(!register); setStatus(''); }}>{register ? 'I already have an account' : 'Create an account'}</button>
  </form></div>;
}

export function ProfileForm({ profile, save }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const fields = ['age', 'height', 'weight', 'goal', 'activity'];
    const settings = Object.fromEntries(fields.map(key => [key, Number(data.get(key))]));
    setBusy(true);
    setError('');
    try {
      await save({ ...settings, name: data.get('name').trim(), sex: data.get('sex'), health: data.get('health').trim(), review: data.has('review'), autoMemory: data.has('autoMemory') });
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return <form className="form" onSubmit={submit}>
    <label>First name<input name="name" maxLength={35} defaultValue={profile?.name} required/></label>
    <div className="form-grid">
      <label>Age<input name="age" type="number" min={13} max={110} defaultValue={profile?.age} required/></label>
      <label>Sex for energy estimate<select name="sex" defaultValue={profile?.sex || 'skip'}><option value="skip">Prefer to skip</option><option value="female">Female</option><option value="male">Male</option></select></label>
      <label>Height (cm)<input name="height" type="number" min={100} max={250} defaultValue={profile?.height} required/></label>
      <label>Daily activity<select name="activity" defaultValue={profile?.activity || 1.2}><option value="1.2">Mostly seated</option><option value="1.375">Lightly active</option><option value="1.55">Moderately active</option><option value="1.725">Very active</option></select></label>
      <label>Starting weight (kg)<input name="weight" type="number" min={20} max={500} step={0.1} defaultValue={profile?.weight} required/></label>
      <label>Goal weight (kg)<input name="goal" type="number" min={20} max={500} step={0.1} defaultValue={profile?.goal} required/></label>
    </div>
    <label>Health considerations (optional)<textarea name="health" maxLength={500} rows={2} defaultValue={profile?.health} placeholder="Conditions or medication that affect food or weight"/></label>
    <label className="check"><input type="checkbox" name="review" defaultChecked={profile?.review}/> I’m pregnant, breastfeeding, or have a history of disordered eating</label>
    <label className="check"><input type="checkbox" name="autoMemory" defaultChecked={profile?.autoMemory}/> Let Nourish remember food preferences I share in chat</label>
    {error && <p role="alert" className="error">{error}</p>}
    <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
  </form>;
}

export function MealForm({ day, demo, save, meal }) {
  const [name, setName] = useState(meal?.name || '');
  const [notes, setNotes] = useState(meal?.notes || '');
  const [kcal, setKcal] = useState(meal?.kcal ?? '');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [estimate, setEstimate] = useState(null);
  const [photoInference, setPhotoInference] = useState(null);
  const [checkedPortion, setCheckedPortion] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const camera = useRef(null);
  const gallery = useRef(null);
  const hasPhoto = Boolean(preview || meal?.photo);
  const needsPhotoReview = Boolean(file && !estimate?.inferredFood);
  const awaitingApproval = Boolean(estimate?.inferredFood);
  const describe = (title, details) => [title.trim(), details.trim()].filter(Boolean).join('. ');
  const description = describe(name, notes);

  function clearEstimate() {
    if (estimate?.kcal != null && Number(kcal) === estimate.kcal) setKcal('');
    setEstimate(null);
    setCheckedPortion('');
    setError('');
  }

  async function selectPhoto(event) {
    const chosen = event.target.files[0];
    event.target.value = '';
    if (!chosen || busy) return;
    setBusy('photo');
    setError('');
    try {
      setPreview(await preparePhoto(chosen, true));
      setFile(chosen);
      setPhotoInference(null);
      clearEstimate();
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy('');
    }
  }

  async function getEstimate() {
    if (demo) {
      if (!hasPhoto && !demoHasPortion(description)) throw new Error(mealPortionMessage);
      const sample = bufferedEstimate({ name: name.trim() || (hasPhoto ? 'Sample photo meal' : notes.trim()), low: 360, high: 480, note: 'Sample estimate for previewing the workflow.' });
      return hasPhoto ? { ...sample, inferredFood: 'Sample photo meal', inferredPortion: 'One sample serving' } : sample;
    }
    let image = preview;
    if (!image && meal?.photo) {
      const photo = checked(await supabase.storage.from('meal-photos').download(meal.photo));
      image = await preparePhoto(photo, true);
    }
    return askApi('estimate', { name, notes, image: image || undefined });
  }

  async function analyze() {
    if (busy) return;
    setBusy('ai');
    setError('');
    try {
      const result = await getEstimate();
      const title = name.trim() || result.name;
      setName(title);
      if (!hasPhoto || kcal === '' || kcal === estimate?.kcal) setKcal(result.kcal ?? '');
      setEstimate(result);
      if (result.inferredFood) setPhotoInference(result);
      if (!hasPhoto) setCheckedPortion(describe(title, notes));
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy('');
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (!hasPhoto && !description) {
      setError('Add a photo or describe what you ate and how much.');
      return;
    }
    if (needsPhotoReview) {
      await analyze();
      return;
    }
    if (awaitingApproval && kcal === '') {
      setError('Enter calories to approve this meal, or update the portion details and recalculate.');
      return;
    }
    const form = new FormData(event.currentTarget);
    setError('');
    setBusy(kcal === '' ? 'estimatingSave' : 'save');
    try {
      let title = name.trim();
      let calories = Number(kcal);
      if (kcal === '') {
        const result = await getEstimate();
        if (result.inferredFood) {
          setName(title || result.name);
          setKcal(result.kcal ?? '');
          setEstimate(result);
          setPhotoInference(result);
          return;
        }
        title ||= result.name;
        calories = result.kcal;
        setName(title);
        setKcal(calories);
        setEstimate(result);
        if (!hasPhoto) setCheckedPortion(describe(title, notes));
        setBusy('save');
      } else if (!hasPhoto && description !== checkedPortion &&
        (!meal || description !== describe(meal.name, meal.notes || ''))) {
        if (demo) {
          if (!demoHasPortion(description)) throw new Error(mealPortionMessage);
        } else {
          await askApi('estimate', { notes: description, validatePortion: true });
        }
        setCheckedPortion(description);
      }
      await save({ day, kind: form.get('kind'), name: title || notes.trim().slice(0, 100) || 'Meal photo', notes: notes.trim(), kcal: calories }, file, meal);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy('');
    }
  }

  return <form className="form" onSubmit={submit}>
    <p className="meal-form-hint">Add a photo to review what Nourish sees, or describe what you ate and how much.</p>
    <div className="photo-picker">
      {preview && <div className="meal-preview"><img src={preview} alt="Selected meal"/><button type="button" className="icon-button" aria-label="Remove selected photo" disabled={!!busy} onClick={() => { setFile(null); setPreview(''); setPhotoInference(null); clearEstimate(); }}><X size={16}/></button></div>}
      <div className="button-row">
        <button type="button" disabled={!!busy} className="secondary" onClick={() => camera.current.click()}><Camera size={17}/> Take photo</button>
        <button type="button" disabled={!!busy} className="secondary" onClick={() => gallery.current.click()}><ImagePlus size={17}/> Upload</button>
      </div>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={selectPhoto}/>
      <input ref={gallery} type="file" accept="image/*" hidden onChange={selectPhoto}/>
    </div>
    {photoInference && <div className="estimate-note" role="status">
      <strong>{demo ? 'Sample photo interpretation' : 'Groq identified'}: {photoInference.inferredFood}</strong>
      {photoInference.inferredPortion && <p>{photoInference.inferredPortion}</p>}
      <p>If it’s wrong, correct the meal name or portion below and recalculate before approving.</p>
    </div>}
    <label>Meal name (optional)<input maxLength={100} value={name} disabled={!!busy} onChange={event => { setName(event.target.value); clearEstimate(); }} placeholder="e.g. Vada pav"/></label>
    <label>{hasPhoto ? 'Portion or ingredients (optional)' : 'Portion or ingredients'}<textarea value={notes} maxLength={1000} rows={2} disabled={!!busy} onChange={event => { setNotes(event.target.value); clearEstimate(); }} placeholder="e.g. two vada pav, half a katori of chutney, or 150 g of dal"/></label>
    <button type="button" className="secondary" onClick={analyze} disabled={!!busy || !(hasPhoto || description)}><Sparkles size={17}/>{busy === 'ai' ? 'Checking…' : photoInference ? 'Recalculate estimate' : hasPhoto ? 'Check photo and estimate' : 'Estimate calories'}</button>
    {estimate && (estimate.kcal == null
      ? <p className="estimate-note">Food was identified, but calories are unclear. Add serving details and recalculate, or enter calories manually.</p>
      : <p className="estimate-note">{estimate.low}–{estimate.high} kcal estimated. Added a {estimate.buffer} kcal buffer to the upper estimate. {estimate.note}</p>)}
    <div className="form-grid">
      <label>Meal type (optional)<select name="kind" disabled={!!busy} defaultValue={meal?.kind || 'Lunch'}>{mealKinds.map(kind => <option key={kind}>{kind}</option>)}</select></label>
      <label>Calories (optional)<input type="number" min={0} max={5000} step={1} disabled={!!busy} value={kcal} onChange={event => { setKcal(event.target.value); setError(''); }} placeholder="Estimate or enter kcal"/></label>
    </div>
    {error && <p role="alert" className="error">{error}</p>}
    {busy && <span className="sr-only" role="status">{busy === 'ai' || busy === 'estimatingSave' ? 'Estimating calories' : busy === 'save' ? 'Saving meal' : 'Preparing photo'}</span>}
    <button className="primary" disabled={!!busy}>{busy === 'ai' ? 'Checking photo…' : busy === 'estimatingSave' ? 'Estimating calories…' : busy === 'save' ? 'Saving…' : needsPhotoReview ? 'Review photo' : awaitingApproval ? 'Approve & save meal' : 'Save meal'}</button>
  </form>;
}

export function MetricForm({ kind, metric, save }) {
  const weight = kind === 'weight';
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  return <form className="form" onSubmit={async event => {
    event.preventDefault();
    const value = Number(new FormData(event.currentTarget).get('value'));
    setBusy(true);
    setStatus('');
    try { await save(kind, value); } catch (error) { setStatus(error.message); } finally { setBusy(false); }
  }}>
    <label>{weight ? 'Weight (kg)' : 'Steps walked'}<input name="value" type="number" step={weight ? '0.1' : '1'} min={weight ? 20 : 0} max={weight ? 500 : 100000} defaultValue={metric?.[kind] ?? ''} required/></label>
    {status && <p role="alert" className="error">{status}</p>}
    <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save entry'}</button>
  </form>;
}
