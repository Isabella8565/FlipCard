// Demo dates are set relative to the day someone first opens the app (when nothing is
// saved yet), so the demo always looks fresh: daysAgo(3) is three days before that day.
const pad = n => String(n).padStart(2, '0');
export function daysAgo(n) {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
