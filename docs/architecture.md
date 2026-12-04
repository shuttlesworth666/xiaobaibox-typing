# 技术架构

- **页面与样式**：根目录 index.html 加载 src/styles 中的 Tailwind 和应用样式。
- **状态与材料**：state.js 保存当前训练状态，presets.js 提供示例，materials.js 管理本地自定义材料。
- **断句与节奏**：text.js 清理练习文本，pacing.js 安排分句与变速节奏。
- **评分**：scoring.js 归一化数字并使用最长公共子序列对齐输入与原文。
- **播放与视图**：speech.js 控制语音、声音提示和播放流程，ui.js 渲染训练界面与成绩。
- **事件和入口**：events.js 绑定用户操作，main.js 初始化应用。播放与视图相互调用只发生在初始化完成或用户操作之后。
- **发布**：scripts/build.mjs 按明确顺序内联 CSS 和 JavaScript，将模块绑定放进单文件脚本的局部作用域，并附带许可文本。新增模块时同步更新构建顺序，保持顶层名称唯一。
