// A small template helper. Every value is escaped unless it came from html`` itself.
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const show = (v) => {
  if (v === null || v === undefined || v === false) return '';
  if (Array.isArray(v)) return v.map(show).join('');
  return v instanceof Safe ? v.s : String(v).replace(/[&<>"']/g, (c) => ESC[c]);
};
export const html = (strings, ...values) => new Safe(strings.reduce((out, s, i) => out + show(values[i - 1]) + s));
