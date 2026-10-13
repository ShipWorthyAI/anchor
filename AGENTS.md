# Rules

- Inspect the checkout and Git status before editing; preserve unrelated changes.
- Work in the worktree where this thread was created. Create or switch worktrees only when the user explicitly instructs you to.
- Do not switch branches in the primary checkout unless explicitly instructed by the human. In a separate worktree, agents may create or switch branches unless the human specifies otherwise.
- **NO MERGE COMMITS.** Keep Git history linear: rebase local commits onto the updated target branch and use fast-forward integration. Never create merge commits, including when pulling or resolving divergence.
- Keep `AGENTS.md` as a bulleted list of rules, with no large paragraphs.
