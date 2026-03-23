# 数据流

这份文档只描述当前仓库已经实现的运行时数据流。

它和 [architecture.md](./architecture.md) 里的“目标工作流”不同：

- 这里写的是当前前后端代码真实已经打通的链路
- 不把 `PAM / K-Medoids`、`robot_data_analysis`、`ProSemA` 当成已经接入的运行时步骤
- 重点回答三个问题：
  - 数据从哪里来
  - 在哪一层被整理和转换
  - 最后由哪个前端状态消费

## 1. 顶层总览

```mermaid
flowchart LR
    A[LandingPage / 用户输入 dataset] --> B[useDatasetDashboard]
    B --> C[/api/bootstrap]
    B --> D[/api/suggest]
    B --> E[/api/dataset]
    E --> F[FastAPI routes]
    F --> G[services]
    G --> H[Hugging Face APIs / dataset files]
    G --> I[algorithms]
    I --> J[统一 JSON payload]
    J --> K[AppRouter + DataReaderPage]
    K --> L[useRecordMode]
    K --> M[VideoPreviewPage]
    L --> N[/api/records]
    L --> O[/api/record]
    M --> P[useVideoPreview]
    P --> Q[/api/videos]
    O --> R[record summary + preview rows + joints + matched videos]
    Q --> S[video preview payload]
    R --> M
    S --> M
    M --> T[AnnotationWorkspaceCard]
    T --> U[前端本地 annotation state]
```

可以把当前项目理解成一条固定边界的数据通道：

```text
React hooks / pages
  -> /api/*
  -> FastAPI routes
  -> services 负责远程读取和编排
  -> algorithms 负责纯转换
  -> JSON payload 返回前端
  -> 页面状态驱动 reader / video / annotation UI
```

## 2. 状态归属

当前数据流的关键不是“有没有请求”，而是谁持有哪一份状态。

### 2.1 Dataset 级状态

`frontend/src/hooks/useDatasetDashboard.js`

负责：

- 初始化 `/api/bootstrap`
- 输入联想 `/api/suggest`
- dataset 主概览 `/api/dataset`

持有的前端状态：

- `bootstrap`
- `activeDataset`
- `query`
- `dashboard`
- `suggestions`
- `status`
- `error`

### 2.2 Record 级状态

`frontend/src/hooks/useRecordMode.js`

负责：

- dataset 变化后重置 record 相关状态
- 拉取 `/api/records`
- 根据 task / episode 选择拉取 `/api/record`

持有的前端状态：

- `indexPayload`
- `detailPayload`
- `selectedTaskValue`
- `selectedRecordKey`
- `taskQuery`
- `episodeQuery`
- `taskOptions`
- `episodeOptions`

### 2.3 Video 级状态

`frontend/src/hooks/useVideoPreview.js`

负责：

- 拉取 `/api/videos`
- 管理 stream 切换
- 管理视频分页
- 管理当前选中的视频 path

持有的前端状态：

- `payload`
- `selectedStream`
- `selectedVideoPath`
- `offset`
- `error`

### 2.4 Annotation 状态

`frontend/src/pages/VideoPreviewPage.jsx`

负责：

- 用 `useState` 保存 `annotations`
- 用 `useState` 保存 `selectedAnnotationId`
- 监听播放时间，把视频时间映射到 joint chart 与 annotation timeline

当前结论必须明确：

- annotation 只存在前端内存里
- dataset 或 record 切换时会被重置
- 现在没有 annotation API
- 现在没有持久化存储

## 3. 前端到后端的实际链路

### 3.1 启动与 bootstrap

入口从 `frontend/src/app/App.jsx` 开始：

1. `App` 调用 `useDatasetDashboard()`
2. `App` 再把 `datasetState.dashboard?.dataset || ""` 传给 `useRecordMode()`
3. `AppRouter` 根据 `dashboard` 是否存在决定先显示 `LandingPage`，还是跳到 `/reader/overview`

初始化时的数据流：

```text
App
  -> useDatasetDashboard useEffect
  -> GET /api/bootstrap
  -> 返回 defaultDataset + exampleDatasets
  -> LandingPage 渲染入口页
```

对应后端：

- `backend/app/api/routes/system.py`
- `/api/bootstrap` 不访问 Hugging Face
- 它只返回 `EXAMPLE_DATASETS`

### 3.2 dataset 搜索与主概览加载

用户在 `LandingPage` 输入 dataset id 后，数据流分成两条：

### A. 输入联想流

```text
LandingPage 输入框
  -> setQuery
  -> useDatasetDashboard debounce effect
  -> GET /api/suggest?query=...
  -> dataset_catalog_service.suggest_datasets()
  -> Hugging Face /api/quicksearch
  -> suggestions 返回前端
```

### B. dataset 主加载流

```text
LandingPage submit
  -> AppRouter.loadDatasetAndOpenReader()
  -> useDatasetDashboard.loadDataset()
  -> GET /api/dataset?dataset=owner/name
  -> dashboard_service.load_dataset_payload()
  -> dataset_catalog_service.fetch_dataset_bundle()
  -> Hugging Face metadata + meta/info.json + README.md + quicksearch
  -> algorithms.datasets.build_dashboard_payload()
  -> dashboard payload 返回前端
  -> navigate('/reader/overview')
```

这里真正被读取的数据源包括：

- Hugging Face dataset metadata
- `meta/info.json`
- `README.md`
- quicksearch 结果

这里真正被算法层产出的数据包括：

- `summary`
- `files`
- `storage`
- `feature_names`
- `feature_type_distribution`
- `metric_bars`
- `links`
- `readme_excerpt`

### 3.3 dataset 切到 record selector

当 `dashboard.dataset` 可用后，`useRecordMode(dataset)` 会自动开始第二阶段：

```text
dataset 改变
  -> useRecordMode reset state
  -> GET /api/records?dataset=owner/name
  -> dashboard_service.load_record_index_payload()
```

后端真实步骤如下：

1. `fetch_dataset_metadata()` 读取 dataset metadata
2. `fetch_dataset_viewer_split()` 调用 Hugging Face dataset viewer `splits`
3. `fetch_dataset_viewer_rows()` 读取第一页 rows
4. `extract_viewer_features()` 提取字段和 dtype
5. `detect_record_key_field()` 推断 record key 字段
6. `load_record_selector_payload()` 尝试读取：
   - `meta/tasks.parquet`
   - `meta/episodes/*.parquet`
7. 组装 selector payload 返回前端

这一步的核心产物是：

- `record_key_field`
- `task_key_field`
- `episode_key_field`
- `task_options`
- `episode_options_by_task`
- `default_task`
- `default_record`

也就是说，前端 task / episode 下拉的真实数据来源并不是页面自己拼出来的，而是后端用 viewer + parquet 元数据共同推断出来的。

### 3.4 选中 episode 后的 record detail 流

当 `selectedRecordKey` 被确定后，`useRecordMode` 会继续拉 `/api/record`：

```text
selectedRecordKey 改变
  -> GET /api/record?dataset=...&record_key=...
  -> dashboard_service.load_record_detail_payload()
```

这是当前仓库里最完整的一条明细数据流。

### 后端编排步骤

1. 读取 dataset metadata
2. 读取 viewer split
3. 读取少量 viewer rows，用于字段探测
4. 通过 `detect_record_key_field()` 确定筛选字段
5. 再次调用 `load_record_selector_payload()`，拿 task 描述和 episode 辅助信息
6. 调用 dataset viewer `filter`，按当前 `record_key` 抓取该 record 的首批 rows
7. 用 `build_record_context()` 推断：
   - `task_index`
   - `task_id`
   - `episode_index`
   - `episode_id`
   - `resolved_episode_index`
8. 读取 `meta/info.json`
9. 调用 `apply_single_task_fallback()` 处理单任务数据集兜底
10. 读取 `meta/episodes/*.parquet` 的视频窗口元数据
11. `fetch_complete_filtered_rows()` 分页补齐这个 record 的所有 rows
12. `build_joint_trajectory_payload()` 生成 action / state joint 曲线
13. `build_record_video_matches()` 把当前 episode 匹配到对应的视频文件
14. 汇总成 `summary + preview_rows + joint_trajectory + videos`

### 这一条流最终给前端的内容

- `summary`
  - 帧范围
  - 时间范围
  - task 信息
  - episode 信息
  - joint 维度
  - video 数量
- `preview_rows`
  - 首批预览行
- `joint_trajectory`
  - `time_values`
  - `frame_values`
  - 每个 joint 的 `action_values / state_values`
- `videos`
  - 当前 episode 对应的 stream 视频

这也是 `DataReaderPage` 和 `VideoPreviewPage` 共享的关键数据来源。

### 3.5 视频页的数据流

`VideoPreviewPage` 同时消费两路数据：

- `recordMode.detailPayload`
- `useVideoPreview(dataset, { recordKeyField, recordKey })`

两路数据的分工是不同的。

### A. record detail 这一路

来自 `/api/record`，重点提供：

- 当前 episode 的 `summary`
- 当前 episode 的 `joint_trajectory`
- 当前 episode 精确匹配后的视频 `videos`

### B. video preview 这一路

来自 `/api/videos`，重点提供：

- stream 列表
- 视频分页
- 当前 page 的视频清单

具体流如下：

```text
VideoPreviewPage
  -> useVideoPreview(dataset, { recordKeyField, recordKey })
  -> GET /api/videos
  -> dashboard_service.load_video_preview_payload()
```

`/api/videos` 有两种模式：

### 模式 1：只按 dataset 取视频清单

当没有 `record_key_field` 或 `record_key` 时：

1. `fetch_dataset_metadata()` 读取 siblings
2. `build_video_preview_payload()` 直接从 `.mp4` 文件列表生成：
   - `streams`
   - `videos`
   - `offset`
   - `limit`
   - `total_videos`

这是一条“数据集级视频浏览流”。

### 模式 2：按当前 record 精确筛视频

当带上 `record_key_field` 和 `record_key` 时：

1. 先做 dataset 级视频 payload
2. 再读 viewer split / rows / filtered row
3. 用 `build_record_context()` 推断 `resolved_episode_index`
4. 读 `meta/info.json`
5. 读 `meta/episodes/*.parquet` 的视频窗口信息
6. 用 `build_record_video_matches()` 只保留当前 episode 相关视频
7. 再按 stream 和 offset 做分页

### 页面最终采用哪一路视频

`VideoPreviewPage` 里有一条很关键的优先级：

```text
recordMode.detailPayload.videos 优先
  否则
useVideoPreview().payload.videos
```

也就是说：

- 如果 `/api/record` 已经精确匹配到当前 episode 的视频，页面优先使用这一批
- 如果 record detail 还没拿到或没有匹配结果，页面再退回 `/api/videos` 的分页结果

### 3.6 播放时间到 joints / annotation 的联动流

这条流完全发生在前端本地，不经过后端：

```text
video currentTime
  -> handlePlaybackTimeChange()
  -> playbackState { index, time }
  -> relativeTimeValues 中寻找最近采样点
  -> Joint Angles 图表更新播放指示线
  -> AnnotationWorkspaceCard 更新时间轴高亮
```

这里的关键映射关系是：

- 视频播放时间先换算成相对 clip 时间
- 相对时间再映射到 `joint_trajectory.time_values`
- 通过最近邻索引拿到当前 frame 和 joint 数值

因此 joint 图表不是自己播放，而是跟随视频播放时间同步。

### 3.7 annotation 本地编辑流

当前 annotation 工作台是一个纯前端交互回路：

```text
用户创建 / 修改 / 删除 annotation
  -> VideoPreviewPage local state
  -> AnnotationWorkspaceCard 重新渲染
  -> 可跳转视频时间
  -> 可继续编辑
```

具体行为：

- `createAnnotation()` 创建本地 annotation 对象
- `updateAnnotation()` 更新 `startTime / endTime / text / tags`
- `deleteAnnotation()` 从本地数组删除
- `seekToAnnotationTime()` 反向驱动视频跳转

这一步没有进入：

- FastAPI
- 数据库
- 文件存储
- operator pipeline

## 4. 后端分层里的数据职责

为了避免后面继续把数据流写散，可以把当前代码职责固定成下面这张表。

| 层 | 位置 | 当前职责 |
| --- | --- | --- |
| API 层 | `backend/app/api/routes/` | 接参数、调 service、转 HTTP 错误 |
| Service 层 | `backend/app/services/` | 访问 Hugging Face、读 parquet、跨来源拼装 payload |
| Algorithm 层 | `algorithms/` | 纯数据变换、字段推断、视频匹配、joint 整理 |
| Hook 层 | `frontend/src/hooks/` | 请求时机、页面状态、选择器状态 |
| Page / Component 层 | `frontend/src/pages/` + `frontend/src/components/` | 渲染数据、处理交互、同步视频与时间轴 |

这张表背后的规则是：

- React 页面不直接访问 Hugging Face
- FastAPI route 不做复杂数据推断
- parquet 读取和远程 I/O 留在 service
- 纯逻辑变换尽量下沉到 `algorithms/`

## 5. 当前运行时数据源清单

当前项目实际会读取这些上游数据源：

- Hugging Face `GET /api/quicksearch`
- Hugging Face `GET /api/datasets/{dataset}`
- Hugging Face dataset viewer:
  - `splits`
  - `rows`
  - `filter`
- dataset 仓库文件：
  - `meta/info.json`
  - `README.md`
  - `meta/tasks.parquet`
  - `meta/episodes/*.parquet`
- dataset file tree:
  - `siblings` 中的 `.mp4`
  - `siblings` 中的 `.parquet`

这些数据源进入系统后的主要去向如下：

- metadata / info / README -> dashboard
- tasks / episodes parquet -> task 与 episode selector
- viewer rows -> record detail 与 joint trajectory
- siblings + episode video metadata -> matched videos

## 6. 当前输出物清单

当前系统最终稳定输出的不是“全量语义标签数据”，而是下面几类前端消费对象：

### 6.1 dashboard payload

服务于：

- `Data Reader`
- 顶层统计图表
- dataset 资源链接

### 6.2 record index payload

服务于：

- task selector
- episode selector
- 默认 record 决策

### 6.3 record detail payload

服务于：

- 当前 record summary
- joint trajectory 图表
- 当前 episode 的视频匹配

### 6.4 video preview payload

服务于：

- stream 切换
- 视频分页
- overview / switch 两种视频浏览模式

### 6.5 annotation local state

服务于：

- 时间轴编辑
- 播放联动
- 临时审阅操作

但它现在还不是持久化业务对象。

## 7. 当前边界和缺口

如果只从“当前真实数据流”看，项目已经实现的是：

- dataset 读取
- dataset dashboard
- task / episode selector
- record detail
- video matching
- joint trajectory visualization
- 本地 annotation workspace

还没有进入当前运行时主链路的是：

- `PAM / K-Medoids` 聚类
- `robot_data_analysis` 过滤算子执行
- `ProSemA` 语义扩散
- annotation 持久化 API
- 数据库存储

所以更准确的结论是：

```text
当前真实数据流
  = Dataset Reader -> Record Selector -> Record Detail -> Video Preview -> Local Annotation UI

当前目标数据流
  = Dataset Reader -> Prototype Mining -> Manual Annotation -> Quality Filtering -> Semantic Propagation
```

前者已经有代码落地，后者还是下一阶段集成方向。

## 8. 图中已完成模块对照

如果严格按照图里的模块来对照当前仓库，结论不是“整张图都完成了”，而是只有前半段读链路和一部分标注 UI 已经落地。

### 8.1 已完成模块

#### A. Raw Data Acquisition

图中对应：

- `raw data`
- `Input: Dataset Overview`

当前已完成内容：

- dataset 入口页与 dataset id 输入
- dataset suggestion 联想
- Hugging Face metadata 读取
- `meta/info.json` 读取
- `README.md` 读取
- dataset overview / structure / resources 页面展示

仓库对应位置：

- `frontend/src/pages/LandingPage.jsx`
- `frontend/src/hooks/useDatasetDashboard.js`
- `backend/app/api/routes/system.py`
- `backend/app/api/routes/datasets.py`
- `backend/app/services/dataset_catalog_service.py`
- `backend/app/services/dashboard_service.py`
- `algorithms/datasets.py`
- `frontend/src/pages/DataReaderPage.jsx`

#### B. Filtered Episodes 进入审阅工作台前的读链路

图中对应：

- `Filtered Episodes`
- 从 dataset overview 进入后续可审阅 episode 的那一段链路

当前已完成内容：

- record key 自动推断
- task selector 构建
- episode selector 构建
- 默认 task / default record 推断
- 当前 record 的 viewer rows 拉取
- 当前 episode 的上下文推断

仓库对应位置：

- `frontend/src/hooks/useRecordMode.js`
- `backend/app/services/viewer_service.py`
- `backend/app/services/record_selector_service.py`
- `backend/app/services/dashboard_service.py`
- `algorithms/viewer.py`
- `algorithms/records.py`

#### C. Video Preview / Episode 审阅链路

图中虽然后续重点放在原型聚类和标注，但当前仓库已经完成了“把 episode 落到视频与轨迹审阅界面”这一步。

当前已完成内容：

- `/api/videos` 视频清单读取
- stream 维度分页浏览
- 当前 episode 对应视频匹配
- 单视频聚焦模式
- 多视频 overview 模式
- 播放时间与 joint chart 联动

仓库对应位置：

- `frontend/src/hooks/useVideoPreview.js`
- `frontend/src/pages/VideoPreviewPage.jsx`
- `backend/app/services/dashboard_service.py`
- `algorithms/videos.py`
- `algorithms/joints.py`

### 8.2 部分完成模块

#### D. Manual Core Annotation

图中对应：

- `Manual Core Annotation (6.4)`
- `Annotation Workspace`

当前已完成部分：

- annotation workspace UI
- annotation 创建、更新、删除
- annotation 与视频播放时间联动
- annotation 跳转到指定时间点

当前未完成部分：

- annotation 后端 API
- annotation 持久化
- annotation 保存 / 恢复
- annotation 结果进入传播或聚合流水线

仓库对应位置：

- `frontend/src/components/annotations/AnnotationWorkspaceCard.jsx`
- `frontend/src/pages/VideoPreviewPage.jsx`

因此这一块更准确地说是：

- 已完成“标注工作台原型”
- 尚未完成“标注系统”

### 8.3 还未完成的图中模块

#### E. 64-operator Quality Filtering

图中对应：

- `64-operator Quality Filtering`
- `Quality Filtering (6.5)`

当前状态：

- 尚未接入当前运行时主链路
- 仓库只有 operator registry 扩展位
- 默认注册的仍是 `noop`
- `robot_data_analysis` 目前是外部分析体系与文档参考，不是本仓库已执行模块

#### F. Prototype Discovery via PAM/K-Medoids

图中对应：

- `Prototype Discovery via PAM/K-Medoids (6.3)`

当前状态：

- 尚未在仓库中形成可执行后端模块
- 没有对应 API
- 没有对应算法实现接入当前页面流程

#### G. ProSemA Label Propagation & Final Aggregation

图中对应：

- `ProSemA Label Propagation & Final Aggregation (6.6 & 6.7)`

当前状态：

- 尚未进入运行时主链路
- 没有传播服务、聚合服务或结果存储
- 图中的 phase label / progress / confidence / anomaly score 还没有生成

#### H. Final Data Structure

图中对应：

- `Final Data Structure (6.7)`
- semantic tags + quality tags 的最终 episode 输出

当前状态：

- 还没有达到图中的最终结构
- 当前系统输出的是 dashboard、record detail、video preview 和本地 annotation state
- 还没有“每条 episode 都带 semantic tag + quality tag”的最终对象

### 8.4 一句话结论

如果只写“这张图里已经完成的模块”，最准确的说法是：

```text
已经完成：
  Raw Data Acquisition / Dataset Overview / Record & Episode Reader / Video Preview / Joint Trajectory Review

部分完成：
  Manual Core Annotation（仅前端标注工作台原型）

尚未完成：
  Quality Filtering / PAM-K-Medoids Prototype Discovery / ProSemA Label Propagation / Final Semantic+Quality Data Structure
```
