/** @filedesc A revision comparison that preserves table headers in its mobile ledger layout. */
export interface DiffTableRow {
  id: string;
  line: string;
  prior: string;
  current: string;
  note?: string;
}

export interface DiffTableProps {
  caption: string;
  priorLabel: string;
  currentLabel: string;
  rows: readonly DiffTableRow[];
  className?: string;
}

const COMPACT_NUMBER = /^[+−-]?\s*\p{Sc}?\s*\d+(?:[.,]\d+)*(?:\s*[%\p{Sc}])?$/u;
const COMPACT_DATE = /^(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})$/;

function fitsPair(value: string) {
  const text = value.trim();
  return text.length < 16 && (/^[-—–]?$/.test(text) || COMPACT_NUMBER.test(text) || COMPACT_DATE.test(text));
}

export function DiffTable({ caption, priorLabel, currentLabel, rows, className = '' }: DiffTableProps) {
  return (
    <table className={`fs-surface-primitive fs-diff-table ${className}`} role="table">
      <caption>{caption}</caption>
      <thead role="rowgroup">
        <tr role="row">
          <th role="columnheader" scope="col">Line</th>
          <th role="columnheader" scope="col">{priorLabel}</th>
          <th role="columnheader" scope="col">{currentLabel}</th>
          <th role="columnheader" scope="col">Note</th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {rows.map(({ id, line, prior, current, note }) => (
          <tr key={id} role="row" data-diff-layout={fitsPair(prior) && fitsPair(current) ? 'pair' : 'stacked'}>
            <th role="rowheader" scope="row">{line}</th>
            <td role="cell" className="fs-diff-table__prior">
              <span className="fs-diff-table__label" aria-hidden="true">{priorLabel}</span>
              <del>{prior}</del>
            </td>
            <td role="cell">
              <span className="fs-diff-table__label" aria-hidden="true">{currentLabel}</span>
              <strong>{current}</strong>
            </td>
            <td role="cell" className="fs-diff-table__note">{note}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
