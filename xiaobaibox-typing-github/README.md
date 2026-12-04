# 小白书记员听打训练系统 · Xiaobai Typing

**轻量化、免费、面向书记员速录考试的听打训练工具。**

[在线使用](https://xiaobaibox.cn/tools/typing/) · [小白百宝箱](https://xiaobaibox.cn/) · [GitHub](https://github.com/shuttlesworth666/xiaobaibox-typing)

## 项目简介

小白书记员听打训练系统是一款基于浏览器的中文听打训练工具，面向法院书记员速录考试备考及日常打字练习。项目希望通过轻量化的设计，让使用者直接打开网页即可练习，不需要下载客户端、注册账号或购买课程。

## 核心功能

- **轻量化**：开发采用模块化 HTML、CSS、JavaScript，发布为单文件，无业务后端和数据库依赖，无需安装额外运行环境。
- **自定义语速**：基础语速可在 70–160 字/分钟之间设置（含标点计速），适合循序渐进训练。
- **随机变速**：支持匀速和 0–10 档变速，可自定义变速上下限，并重新生成随机变速方案，练习应对不同分句的快慢变化。
- **自然语音**：推荐使用 Microsoft Edge，浏览器提供相应语音时自动优先选择 Microsoft Yunyang（云扬）男声或 Xiaoxiao（晓晓）女声，模拟接近考试的播报体验；其他浏览器会尝试使用可用的普通话语音。
- **多种练习材料**：含三篇原创示例，支持自行粘贴和保存练习文本。
- **自定义录音**：可导入 MP3、WAV、M4A 等浏览器支持的音频文件进行听打练习。
- **训练与复盘**：支持日常练习和模拟考试，交卷后统计准确率、打字速度、正确字数、漏打、多打及回退等信息，并提供原文对照。
- **免费使用**：无需注册，所有训练功能免费；官网如提供赞赏入口，完全自愿，不影响功能使用。

![听打训练界面](docs/screenshot.png)

## 使用方法

1. 推荐使用电脑版 Microsoft Edge 打开 [在线训练系统](https://xiaobaibox.cn/tools/typing/)。
2. 选择内置练习材料，或导入自己的练习文本、录音。
3. 设置基础语速，按需开启随机变速。
4. 选择音色，点击试听，确认播报效果。
5. 开始听打训练，完成后交卷查看成绩及复盘结果。

微软自然语音的可用性取决于浏览器、操作系统、语音服务和网络环境；若不可用，程序会尝试回退到其他语音。实际考试音色、速度及评分标准以考试组织方为准，本项目不是官方考试系统。

## 本地运行与部署

- 使用者可下载 Releases 里的单文件 `index.html`，双击打开，也可将它上传到 Nginx 等静态服务器。
- 开发版入口是仓库根目录的 `index.html`。在仓库目录运行 `python -m http.server 8000`，然后打开 `http://localhost:8000/`。
- 使用 Node.js 22 或更高版本运行 `node --test` 和 `node scripts/build.mjs`。构建生成 `dist/index.html`，无需安装 npm 依赖。

[English README](README.en.md) · [架构说明](docs/architecture.md) · [贡献指南](CONTRIBUTING.md) · [更新记录](CHANGELOG.md)

## 技术实现

- HTML / CSS / JavaScript
- Web Speech API（语音合成）
- Web Audio / 浏览器音频播放功能
- LocalStorage（自定义练习材料等本地设置）
- Tailwind CSS（内嵌样式）

主要训练及评分逻辑在浏览器中运行，不需要自建语音 API。在线语音引擎可能通过网络处理待朗读文本，请勿导入涉密或敏感个人信息。

## 反馈与贡献

欢迎通过 GitHub Issues 提交 Bug、功能建议及使用反馈，也欢迎 Pull Request。

如果这个项目对你有帮助，欢迎在 GitHub 点击 Star，支持项目持续维护。

## 作者

- 小白百宝箱（Xiaobai Box）
- 官网：https://xiaobaibox.cn/
- GitHub：https://github.com/shuttlesworth666

## 许可证与材料说明

项目代码与原创示例采用 MIT License，见 [LICENSE](LICENSE)。内嵌 Tailwind CSS 4.1.10 的授权见 [第三方许可](THIRD_PARTY_NOTICES)。小白百宝箱名称及品牌权益另行保留。公开包使用原创示例和官网链接。

本项目是面向备考者的非官方训练工具。


