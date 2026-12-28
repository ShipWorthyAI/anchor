# Rules

- Before you plan or build anything, look for what already does the same job: features of the desktop app, commands, settings, docs and open pull requests. Improve that where you can, instead of adding a second one next to it. In the pull request, say what exists today and what changes.
- Inspect the checkout and Git status before editing; preserve unrelated changes.
- Work in the worktree where this thread was created. Create or switch worktrees only when the user explicitly instructs you to.
- Do not switch branches in the primary checkout unless explicitly instructed by the human. In a separate worktree, agents may create or switch branches unless the human specifies otherwise.
- **NO MERGE COMMITS.** Keep Git history linear: rebase local commits onto the updated target branch and use fast-forward integration. Never create merge commits, including when pulling or resolving divergence.
- Keep `AGENTS.md` as a bulleted list of rules, with no large paragraphs.
- Put only source files in `src/`.
- Put only test files, with their fixtures and stand-ins, in the `test/` folder of the package they test.
- Name every Blood file in `test/` `*_tests.blood`, stand-ins and helpers too. Blood goes by the name, not the folder, to leave tests out of builds.
- Put only end-to-end tests in `test/e2e/`.
- Do not store ADRs (architecture decision records) in the repository. Put what contributors need to know in the normal docs.
