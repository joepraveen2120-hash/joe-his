// Tables as a file for Excel and other spreadsheets
import { isoDate } from './format';

/** Text that begins like a formula gets a ' in front, so that the spreadsheet shows it instead of calculating it. */
const cell = value => {
  const text = value === null || value === undefined ? '' : typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return /["\n\r,;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** Saves a table as "stock-2026-12-30.csv". The mark at its start tells Excel that names and ₹ are written in UTF-8. */
export function saveTable(name, heads, rows) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([`\ufeff${[heads, ...rows].map(row => row.map(cell).join(',')).join('\r\n')}\r\n`], { type: 'text/csv;charset=utf-8' }));
  link.download = `${name}-${isoDate()}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}
