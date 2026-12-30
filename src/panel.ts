import crypto from 'node:crypto';
import path from 'node:path';
import * as vscode from 'vscode';
import { computeFileDiff } from './diffEngine';
import {
  compareBranches,
  findGitRoot,
  listBranches,
  pickDefaultBranches,
  readFileAtRef,
} from './git';
import type {
  ExtensionToWebviewMessage,
  FileDiffPayload,
  FileStatus,
  Locale,
  WebviewToExtensionMessage,
} from './types';

const LOCALE_STORAGE_KEY = 'gitMrPreview.locale';

function detectDefaultLocale(): Locale {
  return vscode.env.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

export class MrPreviewPanel {
  public static currentPanel: MrPreviewPanel | undefined;

  private readonly panel: vscode.WebviewPanel;
  private readonly context: vscode.ExtensionContext;
  private readonly extensionUri: vscode.Uri;
  private readonly repoRoot: string;
  private readonly disposables: vscode.Disposable[] = [];

  public static async createOrShow(
    context: vscode.ExtensionContext,
    startDir: string,
  ): Promise<void> {
    let repoRoot: string;
    try {
      repoRoot = await findGitRoot(startDir);
    } catch (err) {
      const isZh = detectDefaultLocale() === 'zh';
      vscode.window.showErrorMessage(
        isZh
          ? `Git MR Preview: 当前目录不是 Git 仓库 (${err instanceof Error ? err.message : String(err)})`
          : `Git MR Preview: Current folder is not a Git repository (${err instanceof Error ? err.message : String(err)})`,
      );
      return;
    }

    const column = vscode.window.activeTextEditor?.viewColumn ?? vscode.ViewColumn.One;

    if (MrPreviewPanel.currentPanel && MrPreviewPanel.currentPanel.repoRoot === repoRoot) {
      MrPreviewPanel.currentPanel.panel.reveal(column);
      return;
    }

    if (MrPreviewPanel.currentPanel) {
      MrPreviewPanel.currentPanel.dispose();
    }

    const panel = vscode.window.createWebviewPanel(
      'gitMrPreview',
      `MR Preview · ${path.basename(repoRoot)}`,
      column,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'media')],
      },
    );

    MrPreviewPanel.currentPanel = new MrPreviewPanel(panel, context, repoRoot);
  }

  private constructor(
    panel: vscode.WebviewPanel,
    context: vscode.ExtensionContext,
    repoRoot: string,
  ) {
    this.panel = panel;
    this.context = context;
    this.extensionUri = context.extensionUri;
    this.repoRoot = repoRoot;

    this.panel.webview.html = this.getHtmlForWebview(this.panel.webview);

    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);

    this.panel.webview.onDidReceiveMessage(
      (msg: WebviewToExtensionMessage) => {
        void this.handleMessage(msg);
      },
      null,
      this.disposables,
    );
  }

  private post(message: ExtensionToWebviewMessage): void {
    void this.panel.webview.postMessage(message);
  }

  private async buildOneFileDiff(
    filePath: string,
    oldPath: string | undefined,
    status: FileStatus,
    leftRef: string,
    rightRef: string,
  ): Promise<FileDiffPayload> {
    const leftPath = oldPath ?? filePath;
    const [leftFile, rightFile] = await Promise.all([
      status === 'A'
        ? Promise.resolve({ content: '', binary: false, tooLarge: false })
        : readFileAtRef(this.repoRoot, leftRef, leftPath),
      status === 'D'
        ? Promise.resolve({ content: '', binary: false, tooLarge: false })
        : readFileAtRef(this.repoRoot, rightRef, filePath),
    ]);

    return computeFileDiff({
      path: filePath,
      oldPath,
      status,
      leftContent: leftFile.content,
      rightContent: rightFile.content,
      binary: leftFile.binary || rightFile.binary,
      tooLarge: leftFile.tooLarge || rightFile.tooLarge,
    });
  }

  private getSavedLocale(): Locale {
    const saved = this.context.globalState.get<Locale>(LOCALE_STORAGE_KEY);
    return saved === 'zh' || saved === 'en' ? saved : detectDefaultLocale();
  }

  private async handleMessage(msg: WebviewToExtensionMessage): Promise<void> {
    try {
      switch (msg.type) {
        case 'ready': {
          const { branches, currentBranch } = await listBranches(this.repoRoot);
          const { defaultBase, defaultHead } = pickDefaultBranches(branches, currentBranch);
          this.post({
            type: 'init',
            payload: {
              repoName: path.basename(this.repoRoot),
              repoRoot: this.repoRoot,
              branches,
              currentBranch,
              defaultBase,
              defaultHead,
              defaultMode: 'three-dot',
              locale: this.getSavedLocale(),
            },
          });
          if (defaultBase && defaultHead) {
            const summary = await compareBranches(
              this.repoRoot,
              defaultBase,
              defaultHead,
              'three-dot',
            );
            this.post({ type: 'compareResult', payload: summary });
          }
          break;
        }

        case 'setLocale': {
          await this.context.globalState.update(LOCALE_STORAGE_KEY, msg.locale);
          break;
        }

        case 'compare': {
          const summary = await compareBranches(
            this.repoRoot,
            msg.baseBranch,
            msg.headBranch,
            msg.mode,
          );
          this.panel.title = `MR: ${msg.baseBranch} ← ${msg.headBranch}`;
          this.post({ type: 'compareResult', payload: summary });
          break;
        }

        case 'refresh': {
          const { branches, currentBranch } = await listBranches(this.repoRoot);
          this.post({
            type: 'init',
            payload: {
              repoName: path.basename(this.repoRoot),
              repoRoot: this.repoRoot,
              branches,
              currentBranch,
              defaultBase: msg.baseBranch,
              defaultHead: msg.headBranch,
              defaultMode: msg.mode,
              locale: this.getSavedLocale(),
            },
          });
          const summary = await compareBranches(
            this.repoRoot,
            msg.baseBranch,
            msg.headBranch,
            msg.mode,
          );
          this.post({ type: 'compareResult', payload: summary });
          break;
        }

        case 'loadFileDiff': {
          const payload = await this.buildOneFileDiff(
            msg.path,
            msg.oldPath,
            msg.status,
            msg.leftRef,
            msg.rightRef,
          );
          this.post({ type: 'fileDiffResult', payload });
          break;
        }

        case 'loadBatchDiffs': {
          const CONCURRENCY = 6;
          const payloads: Awaited<ReturnType<MrPreviewPanel['buildOneFileDiff']>>[] = new Array(
            msg.files.length,
          );
          let cursor = 0;
          const worker = async () => {
            while (cursor < msg.files.length) {
              const i = cursor++;
              const f = msg.files[i];
              payloads[i] = await this.buildOneFileDiff(
                f.path,
                f.oldPath,
                f.status,
                msg.leftRef,
                msg.rightRef,
              );
            }
          };
          await Promise.all(
            Array.from({ length: Math.min(CONCURRENCY, Math.max(1, msg.files.length)) }, () =>
              worker(),
            ),
          );
          this.post({
            type: 'batchDiffsResult',
            requestId: msg.requestId,
            payloads,
          });
          break;
        }

        case 'openFile': {
          const absPath = path.resolve(this.repoRoot, msg.path);
          if (!absPath.startsWith(this.repoRoot + path.sep) && absPath !== this.repoRoot) {
            return;
          }
          const uri = vscode.Uri.file(absPath);
          try {
            await vscode.window.showTextDocument(uri, { preview: false });
          } catch {
            const isZh = this.getSavedLocale() === 'zh';
            vscode.window.showWarningMessage(
              isZh
                ? `文件当前不在工作区中: ${msg.path}`
                : `File is not present in the current working tree: ${msg.path}`,
            );
          }
          break;
        }
      }
    } catch (err) {
      this.post({
        type: 'error',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  private getHtmlForWebview(webview: vscode.Webview): string {
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'media', 'webview.js'),
    );
    const styleUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'media', 'webview.css'),
    );
    const nonce = crypto.randomBytes(16).toString('hex');

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}'; font-src ${webview.cspSource};" />
  <title>Git MR Preview</title>
  <link rel="stylesheet" href="${styleUri}" />
</head>
<body>
  <div id="root"></div>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }

  public dispose(): void {
    MrPreviewPanel.currentPanel = undefined;
    this.panel.dispose();
    while (this.disposables.length) {
      this.disposables.pop()?.dispose();
    }
  }
}
