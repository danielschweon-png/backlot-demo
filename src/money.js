// Invoices and totals, read from the deals as they stand now.
const total = (list) => list.reduce((t, p) => t + p.amountCents, 0);

export function invoices(deals) {
  return deals.flatMap((d) => d.payments.map((p) => ({ ...p, deal: d })))
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
}

export function owed(deals) {
  const all = invoices(deals);
  const pick = (status) => { const items = all.filter((p) => p.status === status); return { items, cents: total(items) }; };
  return { overdue: pick('overdue'), scheduled: pick('scheduled'), paid: pick('paid'), unsigned: pick('not_signed') };
}
