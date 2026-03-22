# 系统架构

## 1. 文档目标

这份文档用于说明 `Nexla` 当前的真实架构，并为下一阶段团队协作开发提供统一认知。

它不只是目录说明，而是要回答下面几个问题：

- 这个系统当前解决什么问题
- 前端、后端、算法层分别负责什么
- 数据是怎么从 Hugging Face 流到页面上的
- 哪些模块已经稳定，哪些只是扩展预留
- 团队应该如何按边界拆分开发任务

当前项目本质上是一个面向公开 LeRobot 数据集的分析与审阅工作台，已经具备以下能力：

- 数据集搜索与加载
- 数据集元信息、文件结构、特征分布展示
- record / episode 选择
- 单条 record 明细查看
- 视频预览与 record 级视频匹配
- action / state joint trajectory 可视化
- 前端本地标注工作台原型

## 2. 系统总览

当前系统可以理解为一个三层结构：

1. `frontend/`
   React + Vite 构建的交互界面，负责数据浏览、record 选择、视频审阅和标注交互。
2. `backend/`
   FastAPI 提供本地统一 API，对 Hugging Face 的多个接口和数据文件做聚合、裁剪和标准化。
3. `algorithms/`
   纯逻辑层，负责无副作用的数据转换、字段推断、视频匹配和轨迹整理。

目前系统还没有：

- 数据库
- 消息队列
- 持久化标注存储
- 多用户协作状态管理

运行时主要依赖 Hugging Face 侧资源：

- dataset metadata API
- dataset viewer API
- 数据仓库中的 `meta/info.json`
- 数据仓库中的 `README.md`
- 数据仓库中的 `meta/tasks.parquet`
- 数据仓库中的 `meta/episodes/*.parquet`

## 3. 仓库结构

```text
Nexla/
├── backend/                  FastAPI 应用
│   └── app/
│       ├── api/              HTTP 路由与错误处理
│       ├── core/             配置项
│       ├── operators/        operator 协议与注册表
│       ├── schemas/          Pydantic 响应模型
│       └── services/         Hugging Face 集成与业务编排
├── frontend/                 React + Vite 前端
│   ├── src/
│   │   ├── app/             应用根组件
│   │   ├── components/      可复用 UI 组件
│   │   ├── hooks/           异步状态与页面逻辑
│   │   ├── pages/           路由级页面
│   │   ├── routes/          路由定义
│   │   ├── services/        前端 API 调用封装
│   │   ├── styles/          全局样式
│   │   └── utils/           图表与格式化工具
│   └── dist/                构建产物，供 FastAPI 托管
├── algorithms/               纯数据变换逻辑
├── docs/                     项目文档
├── main.py                   本地启动入口
└── requirements.txt          后端依赖
```

## 4. 运行拓扑

```text
Browser
  -> React App
  -> /api/*
  -> FastAPI Routes
  -> Service Layer
  -> Hugging Face APIs / dataset files
  -> Algorithm Layer 进行标准化与整理
  -> FastAPI 返回统一 JSON
  -> React 渲染 dashboard / reader / video workspace
```

本地运行链路如下：

1. 在 `frontend/` 下执行 `npm run build`
2. 在仓库根目录执行 `.venv/bin/python main.py`
3. FastAPI 负责同时提供：
   - `/api/*`
   - `/health`
   - `frontend/dist` 的静态页面资源

`backend/app/main.py` 是运行期总装配入口，负责：

- 创建 FastAPI 应用
- 初始化 operator registry
- 挂载前端静态资源
- 为非 API 路径提供 SPA fallback

## 5. 架构边界

这个仓库现在最值得保留的优点，就是边界已经基本清晰了。

建议团队后续继续坚持以下原则：

- `api/routes` 只处理 HTTP 入口、参数校验和错误映射
- `services` 只处理远程 I/O、资源编排和聚合
- `algorithms` 只处理纯逻辑和无副作用的数据变换
- `frontend hooks` 只处理页面异步状态和交互状态
- `frontend pages/components` 只处理渲染和 UI 交互

换句话说：

- 不要把网络请求塞进算法层
- 不要把复杂 payload 拼装塞进 React 页面组件
- 不要让路由层承担业务推断逻辑

### 5.1 后端 API 层

路径：`backend/app/api/`

当前路由模块如下：

- `routes/system.py`
  - 提供 `/api/bootstrap`
  - 返回默认数据集与示例数据集
- `routes/datasets.py`
  - 提供 `/api/suggest`
  - 提供 `/api/dataset`
  - 提供 `/api/videos`
  - 提供 `/api/records`
  - 提供 `/api/record`
- `routes/operators.py`
  - 提供 `/api/operators`

这一层的职责应保持轻量：

- 校验 query 参数
- 调用 service
- 把异常转换成稳定的 HTTP 响应
- 尽量返回有 schema 约束的响应

不建议在这一层直接写：

- viewer 字段推断
- 视频匹配规则
- 轨迹拼装逻辑
- parquet 内容解析逻辑

### 5.2 后端 Service 层

路径：`backend/app/services/`

这是后端的业务编排层，也是当前系统最关键的一层。它知道该向 Hugging Face 的哪里拿数据，也知道该如何组合算法层输出。

核心模块如下：

- `hf_client.py`
  - 最底层 HTTP 访问封装
  - 提供 `fetch_json`、`fetch_text`、`fetch_bytes`
  - 支持可选 `HF_TOKEN`
- `dataset_catalog_service.py`
  - 数据集 quicksearch
  - dataset metadata 获取
  - dashboard 所需 bundle 组装
- `viewer_service.py`
  - viewer split 探测
  - viewer rows 获取
  - 带筛选条件的 viewer rows 获取
- `record_selector_service.py`
  - 读取 `meta/tasks.parquet`
  - 读取 `meta/episodes/*.parquet`
  - 构建 task selector 和 episode selector
  - 维护 selector 与视频元信息的内存缓存
- `dashboard_service.py`
  - 负责 `/api/dataset`
  - 负责 `/api/records`
  - 负责 `/api/record`
  - 负责 `/api/videos`
  - 统一编排 metadata、viewer rows、record context、joint trajectory 和视频匹配结果

这一层的规则建议固定为：

- 远程请求留在 service 层
- 多步骤拼装留在 service 层
- 纯变换逻辑下沉到 `algorithms/`

### 5.3 算法层

路径：`algorithms/`

这一层是当前仓库里最适合团队并行演进和补测试的部分，因为它基本是纯逻辑层。

现有模块如下：

- `datasets.py`
  - 文件结构摘要
  - feature type 分布统计
  - README 摘要提取
  - dashboard payload 生成
- `viewer.py`
  - dataset 标识规范化
  - viewer URL 生成
  - feature dtype 提取
  - record key field 推断
  - filter value 序列化
- `records.py`
  - record context 推断
  - 单任务数据集 fallback 处理
- `videos.py`
  - 视频 stream 提取
  - 视频条目生成
  - 视频预览 payload 生成
  - record 对应视频匹配
- `joints.py`
  - joint name 提取与归一
  - 点位采样
  - action / state 轨迹 payload 构建

这一层特别适合承载：

- 字段识别规则
- record / episode 对齐规则
- payload 标准化
- 时间序列抽样
- 视频片段匹配逻辑

约束建议非常明确：

- 不要在 `algorithms/` 里发 HTTP 请求
- 不要在 `algorithms/` 里依赖 FastAPI 或 React
- 尽量保持函数输入输出稳定，方便后续补单测

### 5.4 Schema 层

路径：`backend/app/schemas/`

这一层负责定义 API 输出契约。

当前已经有的响应模型覆盖了：

- bootstrap response
- suggest response
- video preview response
- record index response
- record detail response
- operator spec response

后续团队协作时建议一条原则：

- 只要某个 API 响应准备长期存在，就应该在这里定义显式 schema

### 5.5 Operator 层

路径：`backend/app/operators/`

这个模块目前更像“扩展位”而不是成熟子系统。

现在已经有：

- operator 协议定义
- operator spec 数据结构
- operator registry 构建逻辑
- `/api/operators` 暴露接口

但当前真实状态是：

- 默认只注册了一个 `noop` operator

所以这一块适合被视为“下一阶段能力入口”，而不是当前主流程依赖。

### 5.6 前端应用层

路径：`frontend/src/`

前端当前不是简单页面堆砌，而是已经有按职责分层的结构，这点对团队协作很重要。

核心模块如下：

- `app/App.jsx`
  - 统一初始化 dataset state 和 record state
  - 预计算图表配置
  - 挂载 Router
- `routes/AppRouter.jsx`
  - 负责 landing / reader / videos 三类路由切换
  - 管理 reader section 跳转
- `pages/LandingPage.jsx`
  - 数据集入口页面
  - 输入与建议选择
- `pages/DataReaderPage.jsx`
  - overview / structure / resources 三个阅读区块
- `pages/VideoPreviewPage.jsx`
  - 多视频同步预览
  - 单视频聚焦审阅
  - joint chart 联动展示
  - 标注工作台挂载
- `hooks/useDatasetDashboard.js`
  - bootstrap 加载
  - dataset 加载
  - suggestions 加载
- `hooks/useRecordMode.js`
  - task / episode 选择器状态
  - record detail 加载
- `hooks/useVideoPreview.js`
  - 视频分页加载
  - stream 切换
  - 当前视频选择
- `services/api.js`
  - 前端对 `/api/*` 的统一请求封装

### 5.7 标注工作台现状

当前前端里的标注工作台已经不是空壳，它已经具备一套可交互的时间轴体验：

- 多条 lane 分类
- 播放位置联动
- annotation 创建、更新、删除
- 跳转到指定时间点
- 选中与拖拽式调整

但这里要特别强调一个团队非常容易误判的事实：

- 现在的 annotation 状态只存在 `VideoPreviewPage.jsx` 的前端本地 state 中
- 没有后端 annotation API
- 没有持久化存储
- 没有用户、会话、协同锁等概念

因此更准确的描述是：

- 当前已经有一个“标注 UI 原型”
- 还没有“标注系统”

## 6. 核心数据流

### 6.1 Dataset Dashboard 流

目标：
让用户输入一个 dataset id 后，快速看到可读的整体概览。

流程：

1. 前端调用 `/api/bootstrap`
2. 页面获取示例 dataset 列表
3. 用户输入或点击 dataset id
4. 前端调用 `/api/dataset?dataset=owner/name`
5. 后端读取：
   - dataset metadata
   - `meta/info.json`
   - `README.md`
   - quicksearch 结果
6. `algorithms/datasets.py` 把原始数据整理成 dashboard payload
7. 前端渲染概览卡片、图表、链接、feature 列表和文件摘要

### 6.2 Record Selector 流

目标：
构建 task 和 episode 两级选择器，帮助用户从 dataset 进入具体 record。

流程：

1. 前端 `useRecordMode` 调用 `/api/records`
2. 后端先探测 viewer config 与 split
3. 后端读取少量 viewer rows，用于推断 `record_key_field`
4. 后端读取 `meta/tasks.parquet` 与 `meta/episodes/*.parquet`
5. service 层生成：
   - `task_options`
   - `episode_options_by_task`
   - `default_task`
   - `default_record`
6. 前端把这套结果用于 task / episode 联动选择

### 6.3 Record Detail 流

目标：
围绕单条 record 展示结构化上下文、轨迹和匹配视频。

流程：

1. 前端选中 record key
2. 前端调用 `/api/record`
3. 后端按 `record_key_field` 到 viewer 取过滤后的 rows
4. 后端推断：
   - task field / task value
   - episode field / episode value
   - resolved episode index
5. 后端读取 episode parquet 中的视频元信息
6. 后端进一步产出：
   - summary
   - preview rows
   - joint trajectory
   - matched videos
7. 前端渲染 record 概览与轨迹图表

### 6.4 Video Preview 流

目标：
既支持按 dataset 看全部视频，也支持按 record 看精确匹配到的片段。

流程：

1. 前端调用 `/api/videos`
2. 后端返回两种形态之一：
   - dataset 级分页视频列表
   - 带 `record_key_field` 和 `record_key` 时的 record 级匹配视频列表
3. 前端根据模式展示：
   - overview 网格同步预览
   - switch 模式单视频聚焦审阅
4. annotation workspace 在前端本地状态上工作

## 7. 当前 API 面

当前已经实现的接口如下：

- `GET /health`
- `GET /api/bootstrap`
- `GET /api/suggest?query=...`
- `GET /api/dataset?dataset=owner/name`
- `GET /api/videos?dataset=owner/name`
- `GET /api/records?dataset=owner/name`
- `GET /api/record?dataset=owner/name&record_key=...`
- `GET /api/operators`

建议后续继续保持一条原则：

- 前端只依赖本地 `/api/*`
- 核心数据流不要让前端直接访问 Hugging Face
- 后端统一做标准化和兼容处理

## 8. 团队协作拆分建议

如果下一步要正式召集团队并行开发，最适合按架构边界分组，而不是按页面零散切任务。

### 8.1 Backend Integration 组

建议 ownership：

- `backend/app/api/`
- `backend/app/services/`
- `backend/app/schemas/`
- `backend/app/core/`

负责内容：

- Hugging Face 接口兼容
- API 设计与 schema 稳定
- 错误处理与 fallback
- 缓存策略
- 新接口扩展

### 8.2 Algorithm / Data Logic 组

建议 ownership：

- `algorithms/`

负责内容：

- 字段推断规则
- record / episode 对齐逻辑
- trajectory 计算逻辑
- payload 结构归一化
- 单元测试优先建设

这一组非常适合先建立一套稳定的单测体系，因为绝大多数函数天然可测试。

### 8.3 Frontend Experience 组

建议 ownership：

- `frontend/src/pages/`
- `frontend/src/components/`
- `frontend/src/hooks/`
- `frontend/src/routes/`
- `frontend/src/styles/`

负责内容：

- 浏览流程优化
- 图表与工作台交互优化
- loading / error / empty state 完善
- 标注交互体验
- 信息组织与导航清晰度

### 8.4 Annotation Platform 预研组

这不是现成模块，但它已经是最明显的下一阶段扩展方向。

建议未来负责内容：

- annotation domain model 设计
- annotation CRUD API
- 存储层选型
- 版本与历史记录
- 多用户协作策略
- 与 operator 的联动接口

比较顺的建设顺序是：

1. 先定义 annotation 数据模型和 API
2. 再引入持久化
3. 最后把前端本地 state 替换成后端驱动状态

## 9. 当前缺口与风险

在团队开始规模化改动前，这些现实问题需要明确写清楚。

### 9.1 还没有持久化层

当前系统本质上是“远程读取 + 本地变换 + 前端展示”。
还没有数据库来存储：

- annotations
- 用户设置
- 团队协作状态
- 审阅历史

### 9.2 Operator 只是脚手架

虽然 operator registry 和 API 已经在，但目前只有 `noop` 这个占位 operator。

如果团队后面要做：

- AI operator
- 自动标注
- 审阅流程自动化

那么这一块需要重新做成真正可执行、可约束、可回溯的子系统。

### 9.3 标注仍是 UI 原型

当前标注工作台看起来已经很完整，但它还没有“保存”这个能力。
只要刷新页面、切换数据集或重建状态，标注就会丢失。

### 9.4 上游依赖波动风险

当前后端依赖 Hugging Face 的接口结构和文件组织约定，所以存在这些风险：

- 上游 schema 变化导致接口失效
- 某些 dataset 缺失 `meta/` 文件时体验不完整
- viewer 返回结构变化时字段推断可能失效

### 9.5 测试面还不够完整

当前代码分层已经非常适合加测试，但仓库里还没有看到明确的测试目录与测试体系。

建议优先补三类测试：

- `algorithms/` 单元测试
- `services/` 典型数据集编排测试
- `/api/*` smoke test

## 10. 建议的下一阶段路线

如果目标是让团队开始并行推进，建议按下面顺序进入下一阶段。

### Phase 1：稳住现有读链路

- 给 `algorithms/` 补单测
- 给 `/api/dataset`、`/api/records`、`/api/record`、`/api/videos` 补 smoke test
- 收紧部分异常数据集的 fallback 逻辑

### Phase 2：固定协作契约

- 冻结核心 response schema
- 为关键接口补充 payload 示例
- 明确 backend / algorithms / frontend 的 owner 边界

### Phase 3：落地 Annotation System

- 定义 annotation 数据模型
- 提供 annotation CRUD API
- 选定持久化方案
- 把前端 annotation 从本地 state 接到后端

### Phase 4：激活 Operator 体系

- 用真实 operator 替换 `noop`
- 约束 operator 输入输出协议
- 打通 operator 与审阅工作流

## 11. 团队开发守则

为了避免后续多人开发把边界打散，建议在团队启动时把下面几条直接写进协作规范里：

- 新接口默认走 `api -> services -> algorithms` 链路
- `algorithms/` 保持纯函数化
- 前端请求统一收敛在 `frontend/src/services/api.js`
- 页面组件不直接做复杂 payload 编排
- 远程 I/O 不直接放进 React 组件
- API 一旦稳定就补 schema
- annotation persistence 要作为新子系统建设，不要当成小 UI 改动处理

## 12. 总结

这个项目当前最有价值的地方，不是“已经做完很多功能”，而是“已经形成了可扩展的边界”。

它现在最强的几个点是：

- 前后端边界清晰
- 纯算法层已经独立出来
- record / video / trajectory 的主链路已经打通
- 前端标注工作台已经有较完整的交互原型

它下一阶段最值得投入的方向也非常明确：

- 增加测试
- 固定契约
- 做持久化
- 把标注工作台升级为真正的协作系统
- 把 operator 扩展位升级为可执行能力
