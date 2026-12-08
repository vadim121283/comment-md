import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { createHash } from 'crypto';
import { createRenderer } from './markdown';
import { CommentStore, Comment } from './commentStore';

/**
 * Manages a single preview surface (either a panel we created via command,
 * or an external panel passed to us by VSCode's custom editor provider).
 */
export class PreviewPanel {
  private static commandPanels: Map<string, PreviewPanel> = new Map();
  private static instances: Set<PreviewPanel> = new Set();
  static current: PreviewPanel | undefined;

  private readonly panel: vscode.WebviewPanel;
  private readonly mdUri: vscode.Uri;
  private readonly context: vscode.ExtensionContext;
  private readonly store: CommentStore;
  private readonly md = createRenderer();
  private readonly tracked: boolean;
  private disposables: vscode.Disposable[] = [];
  private watcher?: vscode.FileSystemWatcher;
  private disposed = false;

  /** Opens (or reveals) a Comment MD preview panel for the given .md file. */
  static createOrShow(context: vscode.ExtensionContext, mdUri: vscode.Uri) {
    const key = mdUri.toString();
    const existing = PreviewPanel.commandPanels.get(key);
    if (existing) {
      existing.panel.reveal(vscode.ViewColumn.Active);
      PreviewPanel.current = existing;
      return;
    }
    const panel = vscode.window.createWebviewPanel(
      'commentMdPreview',
      `Comment MD: ${path.basename(mdUri.fsPath)}`,
      vscode.ViewColumn.Active,
      PreviewPanel.webviewOptions(context)
    );
    const wrapper = new PreviewPanel(panel, mdUri, context, true);
    PreviewPanel.commandPanels.set(key, wrapper);
    PreviewPanel.current = wrapper;
  }

  /** Binds to a panel that VSCode created for us (custom editor path). */
  static attach(panel: vscode.WebviewPanel, mdUri: vscode.Uri, context: vscode.ExtensionContext): PreviewPanel {
    panel.webview.options = PreviewPanel.webviewOptions(context);
    const wrapper = new PreviewPanel(panel, mdUri, context, false);
    PreviewPanel.current = wrapper;
    return wrapper;
  }

  static disposeAll() {
    for (const p of [...PreviewPanel.instances]) p.dispose();
    PreviewPanel.commandPanels.clear();
    PreviewPanel.instances.clear();
  }

  private static webviewOptions(context: vscode.ExtensionContext): vscode.WebviewOptions & vscode.WebviewPanelOptions {
    return {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'media')],
    };
  }

  private constructor(panel: vscode.WebviewPanel, mdUri: vscode.Uri, context: vscode.ExtensionContext, tracked: boolean) {
    this.panel = panel;
    this.mdUri = mdUri;
    this.context = context;
    this.tracked = tracked;
    this.store = new CommentStore(mdUri, context);
    PreviewPanel.instances.add(this);

    this.panel.webview.html = this.buildHtml();
    this.sendUpdate();
    vscode.commands.executeCommand('setContext', 'commentMd.previewOpen', true);

    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);
    this.panel.onDidChangeViewState(() => {
      if (this.panel.active) PreviewPanel.current = this;
    }, null, this.disposables);

    this.panel.webview.onDidReceiveMessage((msg) => this.onMessage(msg), null, this.disposables);

    this.watcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(path.dirname(mdUri.fsPath), path.basename(mdUri.fsPath))
    );
    const refresh = () => this.sendUpdate();
    this.watcher.onDidChange(refresh, null, this.disposables);
    this.watcher.onDidCreate(refresh, null, this.disposables);
    this.disposables.push(this.watcher);

    const docChange = vscode.workspace.onDidSaveTextDocument((doc) => {
      if (doc.uri.toString() === this.mdUri.toString()) this.sendUpdate();
    });
    this.disposables.push(docChange);
    this.disposables.push(vscode.workspace.onDidChangeTextDocument((event) => {
      if (event.document.uri.toString() === this.mdUri.toString()) this.sendUpdate();
    }));
  }

  private dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.tracked) PreviewPanel.commandPanels.delete(this.mdUri.toString());
    PreviewPanel.instances.delete(this);
    if (PreviewPanel.current === this) PreviewPanel.current = undefined;
    while (this.disposables.length) {
      const d = this.disposables.pop();
      try { d?.dispose(); } catch { /* noop */ }
    }
    if (this.tracked) {
      try { this.panel.dispose(); } catch { /* noop */ }
    }
    if (PreviewPanel.instances.size === 0) {
      vscode.commands.executeCommand('setContext', 'commentMd.previewOpen', false);
    }
  }

  private readMarkdown(): string {
    try {
      const doc = vscode.workspace.textDocuments.find((d) => d.uri.toString() === this.mdUri.toString());
      if (doc) return doc.getText();
      return fs.readFileSync(this.mdUri.fsPath, 'utf8');
    } catch {
      return `# Error\nCould not read \`${this.mdUri.fsPath}\``;
    }
  }

  private sendUpdate() {
    const source = this.readMarkdown();
    const html = this.md.render(source);
    this.panel.webview.postMessage({
      type: 'update',
      html,
      comments: this.store.getAll(),
      file: this.mdUri.fsPath,
      revision: createHash('sha256').update(source).digest('hex'),
    });
  }

  private async onMessage(msg: any) {
    switch (msg?.type) {
      case 'ready':
        this.sendUpdate();
        break;
      case 'addComment': {
        const c = this.store.add({
          startLine: msg.startLine,
          endLine: msg.endLine,
          selectedText: msg.selectedText ?? '',
          comment: msg.comment ?? '',
          prefix: typeof msg.prefix === 'string' ? msg.prefix : '',
          suffix: typeof msg.suffix === 'string' ? msg.suffix : '',
        });
        this.panel.webview.postMessage({ type: 'commentAdded', comment: c });
        break;
      }
      case 'updateComment': {
        const c = this.store.update(msg.id, msg.comment ?? '');
        if (c) this.panel.webview.postMessage({ type: 'commentUpdated', comment: c });
        break;
      }
      case 'deleteComment': {
        if (this.store.remove(msg.id)) {
          this.panel.webview.postMessage({ type: 'commentDeleted', id: msg.id });
        }
        break;
      }
      case 'copyComment': {
        const c = this.store.getAll().find((item) => item.id === msg.id);
        if (!c) break;
        if (msg.revision !== createHash('sha256').update(this.readMarkdown()).digest('hex')) {
          this.sendUpdate();
          vscode.window.showInformationMessage('Document changed. Preview refreshed; click Copy again for the current location.');
          break;
        }
        const location = msg.anchorStatus === 'matched' && Number.isInteger(msg.startLine)
          ? `Lines: ${msg.startLine + 1}–${msg.endLine}`
          : `Location: ${msg.anchorStatus === 'ambiguous' ? 'ambiguous quote — verify the intended occurrence' : 'quote no longer found — the document may already have changed'}`;
        const folder = vscode.workspace.getWorkspaceFolder(this.mdUri);
        const file = folder
          ? path.relative(folder.uri.fsPath, this.mdUri.fsPath).split(path.sep).join('/')
          : path.basename(this.mdUri.fsPath);
        const text = [
          'User comment:', c.comment, '', `File: ${file}`, location,
          '', 'Selected quote:',
          ...c.selectedText.split('\n').map((line) => '> ' + line),
        ].join('\n');
        try {
          await vscode.env.clipboard.writeText(text);
          this.panel.webview.postMessage({ type: 'commentCopied', id: c.id });
        } catch {
          vscode.window.showErrorMessage('Comment MD: could not copy the comment. Please try again.');
        }
        break;
      }
      case 'log':
        console.log('[comment-md webview]', msg.payload);
        break;
    }
  }

  private buildHtml(): string {
    const webview = this.panel.webview;
    const mediaRoot = vscode.Uri.joinPath(this.context.extensionUri, 'media');
    const cssUri = webview.asWebviewUri(vscode.Uri.joinPath(mediaRoot, 'preview.css'));
    const jsUri = webview.asWebviewUri(vscode.Uri.joinPath(mediaRoot, 'preview.js'));
    const anchorUri = webview.asWebviewUri(vscode.Uri.joinPath(mediaRoot, 'anchors.js'));
    const mermaidUri = webview.asWebviewUri(vscode.Uri.joinPath(mediaRoot, 'mermaid.min.js'));
    const nonce = getNonce();
    const csp = [
      `default-src 'none'`,
      `img-src ${webview.cspSource} https: data:`,
      `style-src ${webview.cspSource} 'unsafe-inline'`,
      `font-src ${webview.cspSource} data:`,
      `script-src 'nonce-${nonce}'`,
    ].join('; ');

    return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="${csp}" />
  <title>Comment MD</title>
  <link rel="stylesheet" href="${cssUri}" />
</head>
<body>
  <header class="toolbar">
    <div class="title" id="title">Comment MD</div>
    <div class="actions">
      <span class="counter" id="counter">0 comments</span>
      <span>Copy a comment → apply with your agent → Delete</span>
    </div>
  </header>
  <main class="layout">
    <section class="preview" id="preview"></section>
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-header">Comments</div>
      <div class="comment-list" id="commentList"></div>
    </aside>
  </main>
  <div class="floater" id="floater" hidden>
    <button id="btnAdd">＋ Add comment</button>
  </div>
  <div class="modal" id="modal" hidden>
    <div class="modal-box">
      <div class="modal-header">
        <span id="modalTitle">New comment</span>
        <button class="icon" id="modalClose">✕</button>
      </div>
      <div class="modal-snippet" id="modalSnippet"></div>
      <textarea id="modalInput" placeholder="Write a comment..."></textarea>
      <div class="modal-actions">
        <button id="modalCancel">Cancel</button>
        <button id="modalSave" class="primary">Save</button>
      </div>
    </div>
  </div>
  <script nonce="${nonce}" src="${mermaidUri}"></script>
  <script nonce="${nonce}" src="${anchorUri}"></script>
  <script nonce="${nonce}" src="${jsUri}"></script>
</body>
</html>`;
  }
}

function getNonce(): string {
  let text = '';
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) text += chars.charAt(Math.floor(Math.random() * chars.length));
  return text;
}
