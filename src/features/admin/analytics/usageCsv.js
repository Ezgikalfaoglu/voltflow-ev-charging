// CSV export of the usage report (E5). OWNER: Eda (dev/turkan-eda-ulucay).
// Built in the browser: the rows become text, the text becomes a Blob, and a temporary link downloads it.

// A value is quoted when it holds a comma, a quote or a line break; quotes inside are doubled.
function cell(value) {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Turn [{...}] into CSV text with the given columns: [{ key, header }]. */
export function toCsv(rows, columns) {
  const lines = [columns.map((c) => cell(c.header)).join(',')];
  for (const row of rows) lines.push(columns.map((c) => cell(row[c.key])).join(','));
  return lines.join('\n');
}

/** Start a download of `text` as a .csv file. */
export function downloadCsv(filename, text) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
