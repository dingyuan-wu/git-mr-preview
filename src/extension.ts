import path from 'node:path';
import * as vscode from 'vscode';
import { MrPreviewPanel } from './panel';

function isZh(): boolean {
  return vscode.env.language.toLowerCase().startsWith('zh');
}

async function resolveStartDir(): Promise<string | undefined> {
  const activeFile = vscode.window.activeTextEditor?.document.uri;
  if (activeFile && activeFile.scheme === 'file') {
    return path.dirname(activeFile.fsPath);
  }

  const folders = vscode.workspace.workspaceFolders;
  if (!folders || folders.length === 0) {
    vscode.window.showWarningMessage(
      isZh()
        ? 'Git MR Preview: 请先打开一个 Git 仓库文件夹。'
        : 'Git MR Preview: Please open a Git repository folder first.',
    );
    return undefined;
  }

  if (folders.length === 1) {
    return folders[0].uri.fsPath;
  }

  const picked = await vscode.window.showQuickPick(
    folders.map((f) => ({ label: f.name, description: f.uri.fsPath, folder: f })),
    {
      placeHolder: isZh()
        ? '选择要对比分支的仓库工作区'
        : 'Select a repository workspace to compare branches',
    },
  );
  return picked?.folder.uri.fsPath;
}

export function activate(context: vscode.ExtensionContext): void {
  const openCmd = vscode.commands.registerCommand('gitMrPreview.open', async () => {
    const startDir = await resolveStartDir();
    if (!startDir) return;
    await MrPreviewPanel.createOrShow(context, startDir);
  });

  context.subscriptions.push(openCmd);
}

export function deactivate(): void {
  MrPreviewPanel.currentPanel?.dispose();
}
