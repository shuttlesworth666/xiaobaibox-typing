# 贡献指南

1. 在仓库根目录运行 `python -m http.server 8000`，打开 http://localhost:8000/。
2. 按 [架构说明](docs/architecture.md) 修改源文件，避免直接修改 dist 中的生成文件。
3. 运行 `node --test` 和 `node scripts/build.mjs`。双击 dist/index.html 检查修改涉及的交互。
4. 提交 PR 时描述改动和验证步骤。练习示例应为原创或已明确获得再分发授权。
