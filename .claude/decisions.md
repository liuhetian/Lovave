# v1 设计决策清单

> 通过 grill-me 访谈锁定，作为后续实现依据。

## 架构

1. **本地后端**：FastAPI + React，未来可改云端。
2. **多画布项目目录**：每个目录一个项目，包含：
   ```
   <project>/
   ├── canvas.json        # 节点 + 位置 + source 快照
   ├── library.json       # 项目级音色库元数据（实际为引用，库为全局）
   ├── audio/             # 生成音频，文件名 = sha256(text+voiceId+finalParams).mp3
   └── uploads/           # 拖入的原始 mp3
   ```
3. **音色库全局共享**：`~/.eleven-canvas/library/`，不做项目隔离。预设 + 克隆 + 设计音色统一存放。
4. **手动保存**：Cmd+S 写盘，不做自动节流。
5. **音频缓存**：不缓存, 重复生成就重新发送请求, 这样便于抽卡。
6. **API key**：放 `.env`，前端通过后端代理调用 11labs，浏览器永不接触 key。

## 对象模型

7. **文字对象 5 种子类型**保留枚举（speech / 音效描述 / 音色描述 / 音乐描述 / 音乐歌词），v1 只对 `speech` 和 `voice_description` 接 API；其他三种右键"生成"按钮置灰。
8. **音频对象 3 种子类型**（音色 / 音乐 / 音效），v1 产出语音和音色；拖入 mp3 创建普通音色音频对象（type=音色，不入库）。
9. **父子关系 = 内容快照匹配**：audio 存 `source: { textContent, voiceLibraryId, finalParams }`，不存 nodeId。运行时扫描画布查找匹配的父节点。
10. **编辑/换音色/改参数 → 旧音频变孤儿**：不主动删除，可选择重新生成或保留。无"陈旧"中间态，只有"已认亲"和"孤儿"。
11. **没有连接线**：父子关系仅在选中时通过高亮表达。

## 生成

12. **生成参数住在音色卡片上**：每个音色 = 一个稳定演法（model + stability + similarity + style + speaker_boost 等）。
13. **speech 节点支持参数覆盖**：节点上可覆盖部分参数，默认折叠隐藏；finalParams = voiceCard.params merge node.paramOverrides。
14. **多选生成只支持同类型**：例如 N 个 speech 文本 → 选音色 → 批量生成；混合类型暂不处理。
15. **异步只做 L1 + L2**：UI 不阻塞、节点带 `status: idle/pending/ready/failed`；不做 L3（队列/恢复/重试）。刷新即丢未完成请求。

## 交互

16. **Figma 派交互**：
    - 单击 = 选中
    - 双击 = 进入编辑（textarea 边框，Esc 退出）
    - 拖动 = 移位（5px 阈值判定）
17. **多选拖动**：选中多个再拖一个，所有选中一起移动。
18. **网格吸附**：拖动时按 Alt 切换"自由 / 32px 网格"。
19. **音色卡片不可编辑文本**，双击 = 试听。
20. **取消工具模式切换**：
    - 空白处直接拖动 = 框选
    - Space + 拖动 = 平移画布
    - 没有"手指/鼠标"切换按钮
21. **右键空白 = 立即创建 speech 文本节点**，进入编辑模式光标 ready，不弹类型选择菜单。

## 创建路径（仅这 4 条）

22. (a) 右键空白 → speech 文本节点
23. (b1) 拖 mp3 到画布 → 音频对象（type=音色，可播放，**不入库**）
24. (b2) 拖 mp3 到库面板 → 创建库条目（克隆音色）
25. (c) 从库面板拖音色 → 画布上引用卡片
26. (d) 生成结果 → 自动贴源对象右侧

## 库面板

27. 左侧库面板，列出全部音色（preset / cloned / designed 三类）。
28. 可拖出到画布；可接受拖入 mp3。
29. v1 picker 只读库；画布上未入库的音色音频对象不在 picker 中，只能播放，不能作为 speech 的音色源。

## 后端 API（粗略）

- `POST /api/projects` 新建项目
- `GET  /api/projects/<id>/canvas` 读 canvas.json
- `PUT  /api/projects/<id>/canvas` 写 canvas.json（全量）
- `POST /api/generate/speech` 生成语音（携带 projectId、text、voiceId、params）
- `POST /api/generate/voice-design` 文本描述生成音色
- `POST /api/library/clone` 上传 mp3 创建克隆音色
- `GET  /api/library/voices` 列出全部音色
- `GET  /api/audio/<projectId>/<sha256>` 取音频文件
- `GET  /api/library/presets/sync` 启动时同步 11labs 预设

## 砍掉（v1 不做）

- 挂机任务 Modal、收件箱、harvest 整套机制
- 工具模式切换栏
- 复制粘贴节点（Cmd+C/V）
- 拖入 .txt / 粘贴大段文本批量拆节点
- 节点之间连接线
- 同输入多次生成的历史版本对比
- 画布音频对象→库的快捷通道（必须走 b2 路径）
- 用户系统 / 多人协作

## v1 最小实现切片

1. **后端**：项目 CRUD、canvas 读写、`/generate/speech`、`/generate/voice-design`、库管理、音频静态文件
2. **前端画布**：pan/zoom/select/drag/edit/delete + speech 节点 + voice-card 节点 + voice-description 节点
3. **前端库面板**（左侧）+ 项目菜单（左上 New/Open/Save）
4. **配置**：`.env` 读 `ELEVENLABS_API_KEY`
