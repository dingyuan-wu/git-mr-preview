# Git MR Preview

Riffle-inspired Git branch MR diff preview extension for **VS Code** and **RSCode**.

## Features

- **Pick Two Branches & Compare**: Select any local or remote base/head branch with searchable dropdowns, one-click swap (`⇆`), and instant toggle between **MR Merge-Base (`base...head`)** and **Direct (`base..head`)** comparison.
- **Riffle-Style Side-by-Side Diff**:
  - Compact left & right panes with **no blank spacer rows**, connected by live **curved SVG Bézier ribbons**.
  - Active hunk highlighting with electric blue borders, curved connector emphasis, and pill line numbers.
  - Intra-line **word-level highlights** harmonized with syntax highlighting.
  - Collapsible **unchanged code sections** (`Show N lines` / `N unchanged lines`).
  - Overview ruler on the right edge for quick jumping.
- **Directory-Grouped File Sidebar**: Collapsible folder groups, `A / M / D / R` status badges, filename search, and status filter chips.
- **Commits View**: Switch between `Files` and `Commits` to browse commits in the branch range and jump directly to changed files.
- **Unified Mode & Navigation**: Toggle Side-by-Side / Unified, whitespace markers, word wrap, and step across hunks & files (`[` / `]` or `⌥↑` / `⌥↓`).

## Usage

- Command Palette: `Git MR Preview: Compare Branches (MR Preview)`
- Shortcut: `Cmd+Alt+M` (macOS) / `Ctrl+Alt+M` (Windows/Linux)
- Source Control & Editor Title Bar: click the `$(git-compare)` icon.
