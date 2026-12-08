# Comment MD

**Read Markdown. Annotate selections. Send one comment at a time to your development agent.**

A VS Code extension for reviewing documentation, specifications, and implementation plans. Select text in a rendered document, leave feedback, and click **Copy**. Paste the comment, workspace-relative path, current line hints, and original quote into any development agent.

Project: [vadim121283/comment-md](https://github.com/vadim121283/comment-md). Currently distributed as a local VSIX; no Marketplace installation is required.

## Features

- Rendered Markdown with tables, code blocks, and bundled Mermaid diagrams.
- Selection comments, a review sidebar, and navigation to anchored quotes.
- **Copy per comment**: no Submit step, automatic chat handoff, or automatic deletion.
- Quote-based anchors with surrounding context instead of stale line numbers.
- Automatic relocation of remaining comments after document edits.
- Explicit missing and ambiguous quote states.
- Workspace-relative paths for working across checkouts and worktrees.
- Preview opens in the current editor group.
- Persistent local comments without modifying the Markdown source.

## Installation

Build from source:

```sh
npm ci
npm test
npm run package
```

In VS Code, select **Extensions → … → Install from VSIX…** and choose `comment-md-0.3.1.vsix`. Reload the window if prompted.

Alternatively:

```sh
code --install-extension ./comment-md-0.3.1.vsix --force
```

### Migrating from upstream or early fork builds

The extension ID is `vadim121283.comment-md`. Builds before 0.3.0 used `Fr4nZ82.comment-md`: disable or uninstall that extension to avoid duplicate commands and editors. Existing workspace comments in `.comment-md-cache/` remain compatible. Global storage for standalone files is not automatically migrated between extension IDs.

The manifest's `publisher` identifies the local package; it does not imply a registered Marketplace publisher or a published release.

## Workflow

1. Open a `.md` or `.markdown` file and click **Open Comment Preview** in the editor title bar. Alternatively, run **Comment MD: Open Comment Preview** from the Command Palette.
2. Select text → **＋ Add comment** → write feedback → **Save**. You can also save with `Cmd+Enter` / `Ctrl+Enter`.
3. Click **Copy** on a comment and paste the result into your agent.
4. After the agent edits the document, review the changes. Remaining comments relocate by their quotes.
5. Click **Delete** on the processed comment and continue with the next one.

To open a file directly in this view, choose **Reopen Editor With… → Comment MD Preview**. Choose **Text Editor** to return to the source.

## Clipboard format

```md
User comment:
Explain how to change the interface language.

File: docs/user-guide.md
Lines: 22–28

Selected quote:
> You can change the interface language in Settings.
```

Paths are relative to the workspace folder containing the document. Open the project or worktree root in VS Code to keep copied paths independent of its absolute location. In a multi-root workspace, the containing folder is used. Standalone files outside a workspace use only their filename.

The quote is the primary anchor. `Lines` provides current, 1-based, block-level source hints, not exact character ranges. Missing or ambiguous anchors export a warning instead of line numbers.

## Quote anchoring

Matching uses rendered document text. Whitespace and line wrapping are normalized; inline formatting does not break matching. New comments capture surrounding text to help distinguish repeated quotes.

If a quote is removed or rewritten, the extension does not guess a new location from old line numbers. The comment remains visible, but highlights and **Go to** are disabled. You can copy it, delete it, or create a new comment on the updated passage. Legacy comments without surrounding context may become ambiguous when their quotes occur more than once.

For reliable anchors, select document text rather than labels inside generated Mermaid diagrams.

## Storage and privacy

Workspace comments are saved under `.comment-md-cache/`. Standalone files use VS Code's global extension storage. Comments survive editor restarts, and the extension does not modify the source `.md` files.

To keep review notes out of version control, add:

```gitignore
.comment-md-cache/
```

Copy writes to the system clipboard without invoking a model or agent chat. No API keys are required. Markdown may contain external images; loading those depends on the document and webview.

## Development

```sh
npm ci
npm run compile
npm test
npm run package
```

Open the repository in VS Code and press **F5** to start the Extension Development Host. Automated tests cover quote relocation, repeated passages, missing anchors, formatted selections, Copy messages, highlights, and navigation in a DOM harness. Perform a separate interactive smoke test inside VS Code.

Use English for project documentation, UI text, metadata, code comments, and examples. Keep examples generic and independent of private projects. User-authored quotes and feedback retain their original language.

Report bugs and suggestions in [Issues](https://github.com/vadim121283/comment-md/issues).

## Origin and license

An independently maintained fork of [Fr4nZ82/comment-md](https://github.com/Fr4nZ82/comment-md), adapted by Vadim for sequential document review with development agents. This is not an official upstream release.

MIT licensed. Upstream and fork copyright notices are preserved in [LICENSE](LICENSE).
