# Xiaobai Typing

A browser-based Chinese dictation and typing trainer for court clerk exam preparation. It offers practice and mock exam modes, adjustable and randomized speaking rates, custom text and recordings, and automated scoring with side-by-side review.

[Online app](https://xiaobaibox.cn/tools/typing/) · [Chinese README](README.md)

Download the standalone index.html from Releases when available and open it in a browser. Microsoft Edge is recommended for the Yunyang and Xiaoxiao voices when available. Voice availability depends on your browser, OS and network.

For development, run `python -m http.server 8000` from the repository root and visit http://localhost:8000/. With Node.js 22 or later, run `node --test` and `node scripts/build.mjs`. The build produces dist/index.html for offline use or static hosting. Browser-provided online voices may still require a network connection.

MIT licensed. See [third-party notices](THIRD_PARTY_NOTICES).
