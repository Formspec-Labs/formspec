/** @filedesc Searchable destinations with input-owned listbox focus. */
import { useId, useState, type KeyboardEvent } from 'react';
import { useSheetSelection } from './sheet-selection.js';

export interface QuickJumpSheetItem {
  id: string;
  label: string;
  kind: 'finding' | 'section' | 'line' | 'view';
  keywords?: string;
}

export interface QuickJumpSheetContentProps {
  items: readonly QuickJumpSheetItem[];
  onSelectItem: (id: string) => void;
  searchLabel?: string;
  placeholder?: string;
}

const KIND_LABELS = { finding: 'Finding', section: 'Section', line: 'Line', view: 'View' };

export function QuickJumpSheetContent({
  items, onSelectItem, searchLabel = 'Search destinations', placeholder = 'Line, section, finding, or view',
}: QuickJumpSheetContentProps) {
  const listId = useId();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const select = useSheetSelection();
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const results = terms.length ? items.filter(({ label, kind, keywords }) => {
    const searchText = `${label} ${kind} ${keywords ?? ''}`.toLowerCase();
    return terms.every((term) => searchText.includes(term));
  }) : items;
  const activeIndex = Math.min(index, results.length - 1);
  const optionId = (position: number) => `${listId}-${position}`;

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!results.length || event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = (activeIndex + step + results.length) % results.length;
      setIndex(next);
      event.currentTarget.ownerDocument.getElementById(optionId(next))?.scrollIntoView?.({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const item = results[activeIndex];
      if (item) select(() => onSelectItem(item.id));
    }
  }

  return (
    <div className="fs-surface-primitive fs-quick-jump">
      <label>
        {searchLabel}
        <input type="search" role="combobox" aria-controls={listId} aria-expanded={results.length > 0}
          aria-autocomplete="list" aria-activedescendant={activeIndex < 0 ? undefined : optionId(activeIndex)}
          value={query} placeholder={placeholder} autoComplete="off" spellCheck={false} data-fs-sheet-initial-focus=""
          onChange={(event) => { setQuery(event.currentTarget.value); setIndex(0); }}
          onKeyDown={onKeyDown} />
      </label>
      <ul id={listId} className="fs-mobile-sheet__rows" role="listbox" aria-label="Jump results" hidden={!results.length}>
        {results.map(({ id, label, kind }, position) => (
          <li key={JSON.stringify([kind, id])} id={optionId(position)} className="fs-mobile-sheet__row" role="option"
            aria-selected={activeIndex === position}
            onMouseDown={(event) => event.preventDefault()} onClick={() => select(() => onSelectItem(id))}>
            <strong>{label}</strong>
            <span>{KIND_LABELS[kind]}</span>
          </li>
        ))}
      </ul>
      <p className="fs-mobile-sheet__empty" role="status">{results.length ? '' : 'No destinations match.'}</p>
    </div>
  );
}
