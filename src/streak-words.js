// Days in a row, said right in each language. Arabic: 1 يوم، 2 يومان، 3 to 10 أيام، 11 and more يومًا. No loss wording: a streak of 0 is never shown.
export function streakWords(n, tr) {
  if (n === 1) return tr('يوم متتالٍ', 'day in a row');
  if (n === 2) return tr('يومان متتاليان', 'days in a row');
  if (n >= 3 && n <= 10) return tr('أيام متتالية', 'days in a row');
  return tr('يومًا متتاليًا', 'days in a row');
}
