import React, { useMemo, useState } from 'react';
import type { CommitSummary } from '../../../src/types';
import type { Messages } from '../utils/i18n';
import { FilterIcon } from './Icons';

interface CommitsViewProps {
  commits: CommitSummary[];
  t: Messages;
  onOpenFileDiff: (path: string) => void;
}

const AVATAR_COLORS = [
  '#4f7df3',
  '#3fb950',
  '#a371f7',
  '#d29922',
  '#e06c75',
  '#2ea0a8',
];

function avatarColor(author: string): string {
  let hash = 0;
  for (let i = 0; i < author.length; i++) {
    hash = (hash * 31 + author.charCodeAt(i)) | 0;
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

export const CommitsView: React.FC<CommitsViewProps> = ({ commits, t, onOpenFileDiff }) => {
  const [filter, setFilter] = useState('');
  const [selectedHash, setSelectedHash] = useState<string | null>(commits[0]?.hash ?? null);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return commits;
    return commits.filter(
      (c) =>
        c.subject.toLowerCase().includes(q) ||
        c.author.toLowerCase().includes(q) ||
        c.shortHash.toLowerCase().includes(q),
    );
  }, [commits, filter]);

  const active =
    filtered.find((c) => c.hash === selectedHash) ?? filtered[0] ?? null;

  return (
    <div className="commits-layout">
      <aside className="commits-sidebar">
        <div className="commits-list">
          {filtered.length === 0 ? (
            <div className="sidebar-empty">{t.noCommitsInRange}</div>
          ) : (
            filtered.map((c) => {
              const isSelected = active?.hash === c.hash;
              return (
                <button
                  key={c.hash}
                  type="button"
                  className={`commit-row ${isSelected ? 'is-active' : ''}`}
                  onClick={() => setSelectedHash(c.hash)}
                >
                  <span
                    className="commit-avatar"
                    style={{ backgroundColor: avatarColor(c.author) }}
                  >
                    {c.initials}
                  </span>
                  <div className="commit-row-content">
                    <div className="commit-row-top">
                      <span className="commit-author">{c.author}</span>
                      <span className="commit-hash">{c.shortHash}</span>
                    </div>
                    <div className="commit-row-bottom">
                      <span className="commit-subject">{c.subject}</span>
                      <span className="commit-date">{c.shortDate}</span>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
        <div className="sidebar-footer">
          <div className="filter-input-wrap">
            <FilterIcon size={13} />
            <input
              type="text"
              className="filter-input"
              placeholder={t.filterCommits}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </div>
        </div>
      </aside>

      <section className="commit-detail">
        {!active ? (
          <div className="empty-pane">{t.selectCommitPrompt}</div>
        ) : (
          <div className="commit-detail-inner">
            <div className="commit-detail-header">
              <div className="commit-detail-author">
                <span
                  className="commit-avatar commit-avatar-lg"
                  style={{ backgroundColor: avatarColor(active.author) }}
                >
                  {active.initials}
                </span>
                <div>
                  <div className="commit-detail-name">{active.author}</div>
                  <div className="commit-detail-date">{active.date}</div>
                </div>
              </div>
              <span className="commit-sha-pill">{active.shortHash}</span>
            </div>

            <h2 className="commit-detail-subject">{active.subject}</h2>
            {active.body && <pre className="commit-detail-body">{active.body}</pre>}

            <div className="commit-files-section">
              <div className="commit-files-title">
                {t.commitFilesCount(active.files.length)}
              </div>
              <div className="commit-files-list">
                {active.files.map((f) => (
                  <button
                    key={`${active.hash}-${f.path}`}
                    type="button"
                    className="commit-file-item"
                    onClick={() => onOpenFileDiff(f.path)}
                  >
                    <span className={`status-badge status-${f.status.toLowerCase()}`}>
                      {f.status}
                    </span>
                    <span className="commit-file-path">
                      {f.oldPath ? `${f.oldPath} → ${f.path}` : f.path}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
