'use client';

import { useEffect, useState } from 'react';
import { CalendarDays, Camera, ChevronLeft, ChevronRight, Flame, Footprints, Plus, Scale, Sparkles, Utensils } from 'lucide-react';
import { supabase } from '../lib/client';
import { formatDay, moveDay, plan, summarize } from '../lib/journal.mjs';

const num = value => Number(value).toLocaleString('en');
const dateLabel = day => formatDay(day, { weekday: 'long', month: 'long', day: 'numeric' });

function Stat({ icon: Icon, color, label, value, unit, subtitle, action }) {
  return <article className="card stat">
    <div className="stat-top"><span className={'tile-icon ' + color}><Icon size={19}/></span><span>{label}</span>{action && <button onClick={action} className="icon-button small" aria-label={'Log ' + label.toLowerCase()}><Plus size={17}/></button>}</div>
    <div className="stat-value">{value}<small>{unit}</small></div>
    <p>{subtitle}</p>
  </article>;
}

function Chart({ data, day, mode, setMode }) {
  const [days, setDays] = useState(7);
  const dates = Array.from({ length: days }, (_, i) => moveDay(day, i + 1 - days));
  const calories = summarize(data.meals, [], dates[0], day).caloriesByDay;
  const readings = Object.fromEntries(data.metrics.map(item => [item.day, item]));
  const points = dates.map(date => mode === 'Calories' ? calories[date] : readings[date]?.[mode.toLowerCase()]);
  const max = Math.max(1, ...points.filter(n => n != null));
  const step = mode === 'Calories' ? 500 : mode === 'Steps' ? 2500 : 1;
  const scale = Math.max(step, Math.ceil(max / step) * step);
  const min = mode === 'Weight' && points.some(n => n != null) ? Math.max(0, Math.floor(Math.min(...points.filter(n => n != null)) - 1)) : 0;
  const unit = mode === 'Calories' ? 'kcal' : mode === 'Steps' ? 'steps' : 'kg';
  const logged = points.filter(n => n != null);
  const average = logged.length ? logged.reduce((sum, n) => sum + Number(n), 0) / logged.length : null;
  return <section className="card chart-card">
    <div className="section-heading"><div><h2>{mode === 'Calories' ? 'Calorie intake' : mode === 'Steps' ? 'Daily steps' : 'Weight progress'}</h2><p>{mode === 'Calories' ? 'Energy from your logged meals' : mode === 'Steps' ? 'Your logged movement' : 'Your logged weigh-ins'}</p></div>
      <select aria-label="Trend period" value={days} onChange={event => setDays(Number(event.target.value))}><option value={7}>Last 7 days</option><option value={14}>Last 14 days</option><option value={30}>Last 30 days</option></select>
    </div>
    <div className="segmented" aria-label="Trend metric">{['Calories', 'Steps', 'Weight'].map(value => <button className={mode === value ? 'active' : ''} aria-pressed={mode === value} key={value} onClick={() => setMode(value)}>{value}</button>)}</div>
    <div className="plot" role="group" aria-label={mode + ' chart'}>
      <div className="y-axis">{[1, .75, .5, .25, 0].map(ratio => <span key={ratio}>{num(Math.round(min + (scale - min) * ratio))}</span>)}</div>
      <div className="plot-area">
        <div className="gridlines" aria-hidden="true">{Array.from({ length: 5 }, (_, i) => <i key={i}/>)}</div>
        <div className="bars" style={{ '--count': days }}>{dates.map((value, i) => {
          const point = points[i];
          const label = formatDay(value, { month: 'short', day: 'numeric' });
          return <div className="bar-col" key={value} title={label + ' · ' + (point == null ? 'No entry' : num(point) + ' ' + unit)}>
            {point != null && <div className={'bar ' + (value === day ? 'selected' : '')} style={{ height: Math.max(2, (point - min) / (scale - min) * 100) + '%' }}/>}
            <span className="sr-only">{label} {point == null ? 'No entry' : point + ' ' + unit}</span>
          </div>;
        })}</div>
      </div>
      <div className="x-axis" style={{ '--count': days }}>{dates.map((value, i) => <span key={value}>{days === 7 ? formatDay(value, { weekday: 'short' }) : (i % Math.ceil(days / 7) === 0 ? formatDay(value, { day: 'numeric' }) : '')}</span>)}</div>
    </div>
    <div className="chart-footer"><span><i/> {mode === 'Weight' ? 'Recorded weight' : 'Daily total'}</span><span>{average == null ? 'No entries in this period' : 'Average ' + num(mode === 'Weight' ? Number(average.toFixed(1)) : Math.round(average)) + ' ' + unit}</span></div>
  </section>;
}

export function Photo({ path, label }) {
  const [signed, setSigned] = useState('');
  useEffect(() => {
    if (!path || !supabase || path.startsWith('/') || path.startsWith('data:')) return;
    let current = true;
    const load = () => supabase.storage.from('meal-photos').createSignedUrl(path, 3600)
      .then(({ data }) => { if (current) setSigned(data?.signedUrl || ''); });
    void load();
    const refresh = setInterval(load, 55 * 60000);
    return () => { current = false; clearInterval(refresh); };
  }, [path]);
  const src = path?.startsWith('/') || path?.startsWith('data:') ? path : signed;
  return src ? <img className="food-photo" src={src} alt={label}/> : <span className="food-photo placeholder"><Utensils size={18}/></span>;
}

function MealList({ meals, day, today, open, onEdit, full = false }) {
  return <section className={'card meals-card ' + (full ? 'full' : '')}>
    <div className="section-heading"><div><h2>{day === today ? 'Today’s meals' : 'Meals on ' + formatDay(day, { month: 'short', day: 'numeric' })}</h2><p>{meals.length} {meals.length === 1 ? 'meal' : 'meals'} logged</p></div><button className="icon-button tinted" aria-label="Add meal" onClick={open}><Plus size={20}/></button></div>
    {meals.length ? <div className="meal-list">{meals.map(meal => <button className="meal-row" key={meal.id} onClick={() => onEdit(meal)}>
      <Photo key={meal.photo || meal.id} path={meal.photo} label=""/>
      <span className="meal-info"><strong>{meal.name}</strong><small>{meal.kind}{meal.time ? ' · ' + meal.time : ''}</small></span>
      <span className="meal-kcal">{num(meal.kcal)}<small> kcal</small></span>
    </button>)}</div> : <div className="empty-meals"><Utensils size={25}/><p>Nothing logged for this day.</p><button className="text-button" onClick={open}>Add your first meal</button></div>}
  </section>;
}

export function DayControl({ day, setDay, today }) {
  return <div className="day-control">
    <button className="icon-button" onClick={() => setDay(moveDay(day, -1))} aria-label="Previous day"><ChevronLeft size={18}/></button>
    <label><CalendarDays size={17}/><span>{day === today ? 'Today' : formatDay(day, { month: 'short', day: 'numeric' })}</span><input aria-label="Select journal date" type="date" value={day} max={today} onChange={event => { if (event.target.value && event.target.value <= today) setDay(event.target.value); }} /></label>
    <button className="icon-button" onClick={() => setDay(moveDay(day, 1))} aria-label="Next day" disabled={day >= today}><ChevronRight size={18}/></button>
  </div>;
}

export function Dashboard({ data, day, today, setDay, modal, go, progress = false }) {
  const [chartMode, setChartMode] = useState(progress ? 'Weight' : 'Calories');
  const { profile } = data;
  const meals = data.meals.filter(row => row.day === day).sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
  const total = meals.reduce((sum, row) => sum + row.kcal, 0);
  const metric = data.metrics.find(row => row.day === day);
  const latestWeight = data.metrics.filter(row => row.day <= day && row.weight != null).sort((a, b) => b.day.localeCompare(a.day))[0]?.weight ?? profile.weight;
  const goal = plan(profile);
  const week = summarize(data.meals, data.metrics, moveDay(day, -6), day);
  const top = Object.entries(week.mealCounts).sort((a, b) => b[1] - a[1])[0];
  return <>
    <div className="page-heading"><div><div className="date-label">{dateLabel(day)}</div><h1>{progress ? 'Your progress' : 'Hello, ' + profile.name + '.'}</h1><p>{progress ? 'Follow your food, movement, and weight over time.' : 'Your meals and goals at a glance.'}</p></div><DayControl day={day} today={today} setDay={setDay}/></div>
    {!progress && <section className="hero">
      <div className="hero-copy"><span className="hero-label"><Camera size={15}/> MEAL LOGGER</span><h2>What’s on your plate?</h2><p>Snap a photo or describe your meal to get a calorie estimate.</p><button className="primary" onClick={() => modal({ type: 'meal' })}><Plus size={19}/> Log a meal</button></div>
      <img src="/bowl.webp" alt="" />
    </section>}
    <div className="stats">
      <Stat icon={Flame} color="peach" label="Calories logged" value={num(total)} unit="kcal" subtitle={goal.target ? 'of ' + num(goal.target) + ' kcal daily estimate' : 'From ' + meals.length + ' logged meals'}/>
      <Stat icon={Footprints} color="mint" label="Steps" value={metric?.steps == null ? '—' : num(metric.steps)} unit="steps" subtitle={metric?.steps == null ? 'Add your step count' : 'Recorded for this day'} action={() => modal({ type: 'steps' })}/>
      <Stat icon={Scale} color="lavender" label="Weight" value={num(latestWeight)} unit="kg" subtitle={num(profile.goal) + ' kg goal weight'} action={() => modal({ type: 'weight' })}/>
    </div>
    <div className="dashboard-grid">
      <Chart data={data} day={day} mode={chartMode} setMode={setChartMode}/>
      {progress ? <section className="card plan-card"><span className="tile-icon mint"><Scale size={20}/></span><h2>Your weight goal</h2>
        <p>{num(profile.weight)} kg starting weight · {num(profile.goal)} kg goal</p>
        {goal.target ? <><strong>{num(goal.target)} kcal/day</strong><p>{goal.from ? 'Rough starting projection of ' + goal.from + '–' + goal.to + ' weeks. Actual progress can vary.' : 'Estimated maintenance intake.'}</p><p>Uses your starting weight, height, age, and activity.</p></> : <p>{goal.reason}</p>}
        <button onClick={() => modal({ type: 'profile' })} className="secondary">Edit goals</button>
      </section> : <MealList meals={meals} day={day} today={today} open={() => modal({ type: 'meal' })} onEdit={meal => modal({ type: 'meal', meal })}/>}
    </div>
    <section className="card insight"><span className="tile-icon mint"><Sparkles size={19}/></span><div><h2>This week in your journal</h2><p>{top ? 'You logged meals on ' + week.daysLogged + ' of 7 days. ' + top[0] + ' was your most logged meal type.' : 'Log a few meals to see your weekly patterns here.'}</p></div><button className="secondary" onClick={() => go('chat')}>Ask Nourish</button></section>
  </>;
}

export function Diary({ data, day, today, setDay, modal }) {
  const [month, setMonth] = useState(day.slice(0, 7) + '-01');
  function monthShift(offset) {
    const date = new Date(month + 'T12:00:00');
    date.setMonth(date.getMonth() + offset);
    setMonth(date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-01');
  }
  const first = new Date(month + 'T12:00:00').getDay();
  const dates = Array.from({ length: 42 }, (_, i) => moveDay(month, i - first));
  const meals = data.meals.filter(meal => meal.day === day);
  return <><div className="page-heading"><div><h1>Food diary</h1><p>Browse meals and photos by date.</p></div><button className="primary" onClick={() => modal({ type: 'meal' })}><Plus size={18}/> Log a meal</button></div>
    <div className="dashboard-grid diary-grid"><section className="card calendar-card">
      <div className="section-heading"><h2>{formatDay(month, { month: 'long', year: 'numeric' })}</h2><div className="button-row">
        <button className="icon-button" aria-label="Previous month" onClick={() => monthShift(-1)}><ChevronLeft size={19}/></button>
        <button className="icon-button" aria-label="Next month" disabled={month.slice(0, 7) >= today.slice(0, 7)} onClick={() => monthShift(1)}><ChevronRight size={19}/></button>
      </div></div>
      <div className="calendar">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(value => <span key={value}>{value}</span>)}{dates.map(date => <button
        key={date} disabled={date > today} aria-label={dateLabel(date)} aria-pressed={date === day}
        className={date === day ? 'chosen' : date.slice(0, 7) !== month.slice(0, 7) ? 'other-month' : ''}
        onClick={() => { setDay(date); setMonth(date.slice(0, 7) + '-01'); }}>
        {Number(date.slice(-2))}{data.meals.some(row => row.day === date) && <i/>}
      </button>)}</div>
      <button className="text-button" onClick={() => { setDay(today); setMonth(today.slice(0, 7) + '-01'); }}>Back to today</button>
    </section><MealList meals={meals} day={day} today={today} full open={() => modal({ type: 'meal' })} onEdit={meal => modal({ type: 'meal', meal })}/></div>
  </>;
}
