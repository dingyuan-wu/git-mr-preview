import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { BranchInfo } from '../../../src/types';
import type { Messages } from '../utils/i18n';
import { ChevronIcon, GitBranchIcon } from './Icons';

interface BranchPickerProps {
  label: 'A' | 'B';
  roleText: string;
  value: string;
  branches: BranchInfo[];
  t: Messages;
  onChange: (branch: string) => void;
}

export const BranchPicker: React.FC<BranchPickerProps> = ({
  label,
  roleText,
  value,
  branches,
  t,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const timer = window.setTimeout(() => inputRef.current?.focus(), 10);
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? branches.filter(
          (b) =>
            b.name.toLowerCase().includes(q) ||
            b.commit.toLowerCase().includes(q) ||
            b.subject.toLowerCase().includes(q),
        )
      : branches;
    return {
      local: list.filter((b) => b.kind === 'local'),
      remote: list.filter((b) => b.kind === 'remote'),
    };
  }, [branches, query]);

  const select = (name: string) => {
    setOpen(false);
    if (name !== value) {
      onChange(name);
    }
  };

  return (
    <div className="branch-picker" ref={rootRef}>
      <button
        type="button"
        className={`branch-trigger ${open ? 'is-open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        data-tip={`${roleText}: ${value || t.selectBranch}`}
        data-tip-pos="bottom"
      >
        <span className={`side-pill side-pill-${label.toLowerCase()}`}>{label}</span>
        <GitBranchIcon size={13} />
        <span className="branch-trigger-name">{value || t.selectBranch}</span>
        <ChevronIcon direction={open ? 'up' : 'down'} size={11} />
      </button>

      {open && (
        <div className="branch-popover" role="listbox">
          <div className="branch-search-wrap">
            <input
              ref={inputRef}
              type="text"
              className="branch-search"
              placeholder={t.searchBranch(roleText)}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="branch-list">
            {filtered.local.length > 0 && (
              <div className="branch-group">
                <div className="branch-group-title">{t.localBranches(filtered.local.length)}</div>
                {filtered.local.map((b) => (
                  <button
                    key={`local-${b.name}`}
                    type="button"
                    className={`branch-option ${b.name === value ? 'is-selected' : ''}`}
                    onClick={() => select(b.name)}
                  >
                    <div className="branch-option-top">
                      <span className="branch-option-name">
                        {b.isCurrent && <span className="current-dot" data-tip={t.currentHead} />}
                        {b.name}
                      </span>
                      <span className="branch-option-meta">{b.commit}</span>
                    </div>
                    {b.subject && (
                      <div className="branch-option-sub">
                        <span className="branch-option-subject">{b.subject}</span>
                        <span className="branch-option-date">{b.date}</span>
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}

            {filtered.remote.length > 0 && (
              <div className="branch-group">
                <div className="branch-group-title">{t.remoteBranches(filtered.remote.length)}</div>
                {filtered.remote.map((b) => (
                  <button
                    key={`remote-${b.name}`}
                    type="button"
                    className={`branch-option ${b.name === value ? 'is-selected' : ''}`}
                    onClick={() => select(b.name)}
                  >
                    <div className="branch-option-top">
                      <span className="branch-option-name">{b.name}</span>
                      <span className="branch-option-meta">{b.commit}</span>
                    </div>
                    {b.subject && (
                      <div className="branch-option-sub">
                        <span className="branch-option-subject">{b.subject}</span>
                        <span className="branch-option-date">{b.date}</span>
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}

            {filtered.local.length === 0 && filtered.remote.length === 0 && (
              <div className="branch-empty">{t.noMatchingBranches}</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
