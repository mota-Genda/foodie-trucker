import { moveDay } from './journal.mjs';

export function demoData(today) {
  const profile = { name: 'Anita', age: 48, sex: 'female', height: 162, weight: 72, goal: 66, activity: 1.55, health: '', review: false, autoMemory: true };
  const templates = [
    ['Breakfast', 'Berry yogurt bowl', 365, '08:15', '/berry.jpg'],
    ['Lunch', 'Grilled paneer & grain bowl', 540, '12:40', '/bowl.webp'],
    ['Snack', 'Almonds & an apple', 175, '15:30', '/apple.jpg'],
  ];
  const meals = templates.map(([kind, name, kcal, time, photo], i) => ({ id: 'sample-' + i, day: today, kind, name, kcal, time, photo }));
  [1420, 1660, 1350, 1740, 1550, 1630].forEach((kcal, i) => {
    meals.push({ id: 'previous-' + i, day: moveDay(today, i - 6), kind: 'Lunch', name: 'Sample daily total', kcal });
  });
  const metrics = [7300, 6100, 8700, 4800, 7450, 8200, 6240].map((steps, i) => ({
    day: moveDay(today, i - 6), steps, weight: [72.6, null, 72.4, null, 72.2, null, 72][i],
  }));
  return { profile, meals, metrics, threads: [], memories: [{ id: 'sample-memory', content: 'I prefer familiar Indian home cooking.', source: 'user' }] };
}
