# Lovave

基于 ElevenLabs API 的**无限画布式语音/音频生成工具**。在画布上创建文字对象和音频对象,通过右键菜单调用 ElevenLabs 完成语音合成、音色克隆、音色设计、音乐生成、音效生成与人声分轨,所有素材按项目落盘,可剪辑、拼接、打包导出。

🌐 **在线体验**:<https://lovave.liuhetian.work>

![Lovave 画布预览](./lovave.jpg)

## 主要功能

- **无限画布**:自由拖拽、框选、缩放;`#proj=<name>` URL 哈希直达项目。
- **文字对象**(右键生成对应类型):
  - `speech`(默认) — 选择音色后生成语音
  - `sfx_desc` — 音效描述,生成音效
  - `voice_desc` — 音色描述,生成新音色
  - `music_desc` — 音乐描述,生成音乐/纯音乐
  - `music_lyrics` — 歌词,生成带人声音乐
  - 通过下拉框可随时切换文字类型
- **音频对象**:
  - `voice` — 上传或克隆得到的音色,右键可生成语音/音乐
  - `music`、`sfx` — 一般作为生成结果落点,支持人声分轨(stems)
- **空白处右键** 直接创建任意类型节点。
- **底栏控制**:手指图标(拖动平移)/ 鼠标图标(框选);任务队列、Toast 提示。
- **音色库**(`Library Panel`):同步 ElevenLabs 预设、IVC 克隆上传、Voice Design 文本生音、参数微调(stability / similarity / style / speaker boost)。
- **音频编辑**:音量调整、裁剪、片段、拼接(`pydub`)。
- **批量生成 / Composition Plan** 对话框,支持多段配方式生成音乐。
- **打包下载**:多选音频导出为 zip,可自定义导出文件名。

## 技术栈

| 层 | 选型 |
| --- | --- |
| 前端 | React 19 + TypeScript + Vite + Tailwind CSS v4 + Zustand + lucide-react |
| 后端 | FastAPI + Pydantic v2 + Uvicorn,Python ≥ 3.13 |
| 音频 | `elevenlabs` SDK、`pydub`(依赖 ffmpeg) |
| 包管理 | 后端 `uv`,前端 `npm` |

## 目录结构

```
.
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app + 静态托管 frontend/dist
│   │   ├── config.py            # .env 加载、PROJECTS_DIR、LIBRARY_DIR
│   │   ├── deps.py              # 项目路径校验 + ElevenLabs 客户端
│   │   ├── hashing.py           # 内容哈希(去重 / 缓存命名)
│   │   ├── storage.py           # 原子写 JSON
│   │   ├── models.py            # CanvasDoc / Node / Library / Request 模型
│   │   └── routers/
│   │       ├── projects.py      # 项目 CRUD + canvas.json 读写 + 文件上传
│   │       ├── library.py       # 音色库:同步预设、克隆、参数、删除
│   │       ├── generate.py      # speech / music / sfx / voice-design / stems
│   │       ├── audio.py         # 音频文件下发、批量 zip 导出
│   │       └── edit.py          # volume / trim / clip / concat
│   ├── run.sh                   # 开发模式:uvicorn --reload
│   └── run-prod.sh              # 生产模式:先构建前端,再单端口托管
├── frontend/
│   └── src/
│       ├── App.tsx              # 路由(hash)+ 全局 overlay
│       ├── canvas/              # 画布、节点、交互、上下文菜单
│       ├── menu/                # 首页、顶栏、底栏、任务条、Toast
│       ├── library/             # 音色库面板
│       ├── store/               # zustand:canvas / library / tasks / toast / ui
│       ├── api/                 # 与 /api/* 对应的 fetch 封装
│       ├── hooks/               # 全局快捷键、文件拖拽
│       └── utils/               # id、布局、孤儿匹配
├── projects/                    # 运行时项目数据(已在 .gitignore)
├── pyproject.toml
├── uv.lock
└── .env.example
```

## 运行

### 1. 准备环境变量

```bash
cp .env.example .env
# 编辑 .env,填入:
#   ELEVENLABS_API_KEY=sk_xxx
#   BACKEND_PORT=8000
```

### 2. 开发模式(前后端分离,Vite 代理 `/api`)

```bash
# 后端:http://localhost:8000
cd backend && ./run.sh

# 前端:http://localhost:5173 (vite 已配置 proxy → :8000)
cd frontend && npm install && npm run dev
```

打开 `http://localhost:5173` 即可。

### 3. 生产模式(前端构建产物由后端单端口托管)

```bash
./backend/run-prod.sh
```

脚本会先 `npm install && npm run build`,随后 uvicorn 在 `BACKEND_HOST:BACKEND_PORT`(默认 `0.0.0.0:8000`)同时提供 `/api/*` 与构建后的 SPA。

### 4. 系统依赖

- **ffmpeg** —— `pydub` 在执行音量/裁剪/拼接时需要,Ubuntu 下 `sudo apt install ffmpeg`。
- **Python 3.13+** 与 `uv`(已在 `pyproject.toml` 锁定)。
- **Node.js**(任何能跑 Vite 8 的版本即可)。

## 数据存放

| 内容 | 位置 |
| --- | --- |
| 项目文件(画布、生成音频、上传音频) | `projects/<name>/{canvas.json, audio/, uploads/}` |
| 音色库 | `~/.eleven-canvas/library/library.json` |
| API Key | 仓库根 `.env`(已 gitignore) |

生成出的音频文件名采用 `<sha256>_<rand>.mp3`,sha 由生成参数(text + voiceId + 参数)规范化后哈希得到,既能去重又能在画布刷新时重新匹配孤儿节点。

## API 速览(`/api/*`)

| 模块 | Method & Path | 说明 |
| --- | --- | --- |
| 健康检查 | `GET /api/health` | |
| 项目 | `GET/POST /api/projects`、`DELETE /api/projects/{name}` | 列表 / 创建 / 删除 |
| 画布 | `GET/PUT /api/projects/{name}/canvas` | `CanvasDoc` JSON 读写 |
| 上传 | `POST /api/projects/{name}/uploads` | 上传 mp3/wav/m4a/ogg/flac |
| 音色库 | `GET /api/library/voices`、`POST /api/library/presets/sync`、`POST /api/library/clone`、`PUT /api/library/voices/{id}/params`、`DELETE /api/library/voices/{id}` | |
| 生成 | `POST /api/generate/{speech\|music\|music-stream\|music-plan\|music-from-plan\|sfx\|voice-design\|stems}` | |
| 音频下发 | `GET /api/audio/{project}/{filename}`(支持 `?as=` 重命名)、`POST /api/audio/download-zip` | |
| 编辑 | `POST /api/edit/{volume\|trim\|clip\|concat}` | |

更多请求/响应字段见 `backend/app/models.py`,或运行后端后访问 `http://localhost:8000/docs`(FastAPI 自动文档)。

## 实现要点

- **路径安全**:`resolve_project_dir` 通过白名单正则 + `is_relative_to` 阻断目录穿越;音频文件名用严格正则区分生成产物与上传文件。
- **原子落盘**:JSON 与音频均先写 `*.tmp/*.part`,再 `os.replace`,避免半文件。
- **孤儿匹配**:页面重载后,前端通过 `utils/matchOrphan.ts` 用音频内容哈希把无主音频自动归位到对应文字节点。
- **CORS**:仅在开发模式生效(`vite :5173 → :8000`),生产由同源 SPA 托管,无跨域。
- **网络抖动重试**:`voice-design` 等接口对 DNS / 连接错误做了 3 次指数退避。
