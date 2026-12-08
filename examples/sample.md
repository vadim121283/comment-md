# Document review example

Open this file with **Open Comment Preview**. Select the sentence below and add feedback.

You can change the interface language in Settings.

For example, ask your agent to explain how to find the language setting. Click **Copy** on the comment, paste the context into your agent, review the edit, and delete the processed comment.

## Workflow

```mermaid
flowchart LR
    A[Read document] --> B[Select quote]
    B --> C[Add comment]
    C --> D[Copy]
    D --> E[Send to agent]
    E --> F[Review edit]
    F --> G[Delete]
```

## Relocation check

Add a comment to the following sentence, then insert a new paragraph above it:

This quote should stay anchored after text is inserted above it.

| Action | Result |
| --- | --- |
| Copy | One comment with a quote and relative path |
| Edit | Update the feedback text |
| Go to | Navigate to the matched quote |
| Delete | Manually remove a processed comment |
