## Limitations

NEVER perform work beyond the user’s explicit goals; ALWAYS minimize changes and avoid unnecessary refactoring or large-scale modifications.
Avoid redundant labels, captions, and explanations; let the layout communicate through visual hierarchy.
NEVER mix languages within the UI, except for proper nouns and established technical terms.
When refactoring, ALWAYS remove obsolete code, unused imports, and unreferenced assets introduced by the changes; NEVER retain dead code or legacy implementations.

## 项目工作流

使用 Bun 安装依赖并运行开发、检查和构建命令。每完成一个任务，运行 `bun run check` 和 `bun run build`，通过后将本任务的改动提交到本地 Git。
