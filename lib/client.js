import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const supabase = url && key ? createClient(url, key) : null;

export function checked(result) {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

async function allRows(query) {
  const rows = [];
  for (let start = 0; ; start += 500) {
    const page = checked(await query.range(start, start + 499));
    rows.push(...page);
    if (page.length < 500) return rows;
  }
}

export async function loadJournal() {
  const [profile, meals, metrics, threads, memories] = await Promise.all([
    supabase.from('profiles').select('settings').maybeSingle(),
    allRows(supabase.from('meals').select().order('day', { ascending: false }).order('id')),
    allRows(supabase.from('metrics').select().order('day', { ascending: false })),
    allRows(supabase.from('threads').select('id,title,updated_at').order('updated_at', { ascending: false }).order('id')),
    allRows(supabase.from('memories').select().order('created_at', { ascending: false }).order('id')),
  ]);
  return { profile: checked(profile)?.settings, meals, metrics, threads, memories };
}

export async function askApi(path, payload) {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('Please sign in again.');
  const response = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + data.session.access_token },
    body: JSON.stringify(payload),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json) throw new Error(json?.error || 'The service is temporarily unavailable.');
  return json;
}

export async function preparePhoto(file, dataUrl = false) {
  if (file.size > 25 * 1024 * 1024) throw new Error('Choose an image under 25 MB.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => { throw new Error('Choose a JPEG, PNG, or WebP photo your browser can open.'); });
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1100 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    if (dataUrl) return canvas.toDataURL('image/jpeg', 0.78);
    return await new Promise((resolve, reject) => canvas.toBlob(
      blob => blob ? resolve(blob) : reject(new Error('Could not prepare this photo.')), 'image/jpeg', 0.78,
    ));
  } finally {
    URL.revokeObjectURL(url);
  }
}
