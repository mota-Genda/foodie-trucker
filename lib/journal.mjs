export const mealKinds = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

export function dayKey(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export function moveDay(day, offset) {
  const date = new Date(day + 'T12:00:00');
  date.setDate(date.getDate() + offset);
  return dayKey(date);
}

export function validDay(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const parsed = new Date(day + 'T12:00:00Z');
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === day;
}

export function formatDay(day, options) {
  return new Date(day + 'T12:00:00').toLocaleDateString('en', options);
}

export function plan(profile) {
  if (!profile) return {};
  if (profile.review || profile.health?.trim() || profile.age < 20 || profile.age >= 65) {
    return { reason: 'A clinician can help set a calorie target and timeline for your circumstances.' };
  }
  if (!['female', 'male'].includes(profile.sex)) return { reason: 'A clinician can help set a personal calorie target.' };
  const { weight, height, goal, age, sex, activity } = profile;
  const bmi = value => value / (height / 100) ** 2;
  if (bmi(weight) < 18.5 || bmi(goal) < 18.5 || goal > weight) {
    return { reason: 'Ask a clinician to help set a target appropriate for your weight goal.' };
  }
  const maintain = (10 * weight + 6.25 * height - 5 * age + (sex === 'female' ? -161 : 5)) * activity;
  const loss = weight - goal;
  const floor = sex === 'female' ? 1200 : 1500;
  if (maintain < floor) return { reason: 'A clinician can help estimate your daily energy needs.' };
  const target = Math.max(floor, Math.round((maintain - (loss ? 350 : 0)) / 25) * 25);
  const deficit = maintain - target;
  if (loss && deficit < 150) return { reason: 'Ask a clinician to help choose an appropriate weight goal and pace.' };
  const weeks = loss ? Math.ceil(loss * 7700 / (deficit * 7)) : 0;
  return { target, from: weeks, to: Math.ceil(weeks * 1.5) };
}

export function summarize(meals, metrics, first, last) {
  const totals = {};
  const kinds = {};
  for (const meal of meals) {
    if (meal.day < first || meal.day > last) continue;
    totals[meal.day] = (totals[meal.day] || 0) + meal.kcal;
    kinds[meal.kind] = (kinds[meal.kind] || 0) + 1;
  }
  const values = Object.values(totals);
  return {
    daysLogged: values.length,
    averageKcalOnLoggedDays: values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null,
    caloriesByDay: totals,
    mealCounts: kinds,
    activityAndWeight: metrics.filter(row => row.day >= first && row.day <= last)
      .map(({ day, steps, weight }) => ({ day, steps, weight })),
  };
}

export function bufferedEstimate(result) {
  const { name, low, high, note } = result || {};
  if (typeof name !== 'string' || !name.trim() || !Number.isFinite(low) || !Number.isFinite(high) || low < 0 || high < low || high > 4900) {
    throw new Error('The estimate was unclear. Add portion details or enter calories manually.');
  }
  const buffer = high - low >= 150 ? 100 : 60;
  return { name: name.trim().slice(0, 100), low: Math.floor(low), high: Math.ceil(high), buffer, kcal: Math.ceil(high) + buffer, note: typeof note === 'string' ? note.slice(0, 300) : '' };
}

export const mealPortionMessage = 'Add how much you ate, such as two vada pav, half a katori, or 150 g of dal.';

export function demoHasPortion(text) {
  // Live entries use semantic validation. The offline preview recognizes common quantity expressions.
  const amount = /(?<!\p{L})(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half|quarter|dozen|couple|handful|pinch|few|single|double|एक|दो|आधा)(?!\p{L})|\b(?:a|an)\s+(?:small\s+|large\s+)?(?:bowl|cup|katori|slice|piece|plate|glass|serving|spoonful)\b|[½⅓⅔¼¾]|\p{Nd}+(?:\s*[.,/]\s*\p{Nd}+)?\s*\p{L}|[×x]\s*\p{Nd}+/iu;
  return /\p{L}/u.test(text) && amount.test(text);
}
