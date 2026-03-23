
# Robot Data Analysis 七个核心算子算法规格说明书

本规格说明书详细定义了 `robot_data_analysis` 系统中用于机器人数据质检（QA）与分析的 7 个核心算子。文档按统一格式编排，涵盖数学公式、变量定义、逻辑判定及输出映射。

---

## 目录

1. [元数据算子](#1-元数据算子)
2. [时间同步算子](#2-时间同步算子)
3. [动作数据算子](#3-动作数据算子)
4. [视觉质量算子](#4-视觉质量算子)
5. [深度数据算子](#5-深度数据算子)
6. [末端轨迹算子](#6-末端轨迹算子)
7. [时长分布算子](#7-时长分布算子)

---

## 1. 元数据算子 (Metadata Operator)

**实现引用**: `metadata.py`
**核心目标**: 验证 Episode 结构完整性及基础描述字段的合法性。

### 1.1 变量符号表

| 符号     | 含义                                               | 单位   |
| :------- | :------------------------------------------------- | :----- |
| $R, S$ | 必需字段集合 (Required) / 推荐字段集合 (Suggested) | -      |
| $P$    | 当前 Episode 实际解析出的字段集合                  | -      |
| $F, O$ | 必需文件集合 (Files) / 可选文件集合 (Optional)     | -      |
| $E$    | 磁盘上实际存在的文件集合                           | -      |
| $T$    | Episode 总时长                                     | 秒 (s) |

### 1.2 数学公式

- **字段完整率**: $C_{\text{req}} = \frac{|R \cap P|}{|R|}, \quad C_{\text{rec}} = \frac{|S \cap P|}{|S|}$
- **文件完整率**: $C_{\text{file}} = \frac{|F \cap E|}{|F|}$
- **时长合法性**: $I_{\text{dur}} = \mathbb{1}(T_{\min} \le T \le T_{\max})$

### 1.3 判定准则与输出

| 实现检查项 / 输出 | 判定准则 | 业务含义 |
| :--- | :--- | :--- |
| `必需字段: field_name` | 必需字段缺失记为 `MAJOR` 失败；字段存在但值为空时记为 `MINOR` 通过 | 保证新格式 episode 至少具备最小可解释结构 |
| `推荐字段: field_name` | 推荐字段缺失记为 `MINOR` 失败 | 不阻断，但提示补全元数据 |
| `必需文件: metadata.json / observation.state.parquet` | 必需文件缺失记为 `CRITICAL` 失败 | 新格式 episode 的硬前提 |
| `Action 数据文件` | `action.parquet` 或 `action.base.parquet` 至少存在一个，否则记为 `MAJOR` 失败 | Action 文件是当前实现中特别单独检查的可选组 |
| `最小时长限制 / 最大时长限制` | 仅当配置了 `duration_min / duration_max` 时启用 | 排除时长越界样本 |

补充说明：

- 当前实现并不会真的输出 `required_field_ratio`、`file_integrity_score` 这类显式字段。
- 实际输出形式是 `ValidationIssue[] + ValidationResult(score, passed, details)`。
- HDF5 旧格式下，视频文件缺失不会阻断整体通过，它只会被记为 `INFO/MINOR`。

---

## 2. 时间同步算子 (Timing Operator)

**实现引用**: `timing.py`
**核心目标**: 检测数据流在时间维度上的单调性、均匀度与稳定性。

### 2.1 变量符号表

| 符号                     | 含义                        | 单位   |
| :----------------------- | :-------------------------- | :----- |
| $t_i$                  | 第$i$ 帧的时间戳序列      | s / ms |
| $\Delta t_i$           | 帧间时间差$t_i - t_{i-1}$ | s / ms |
| $\text{CV}_{\Delta t}$ | 时间差变异系数 (std/mean)   | 无次元 |
| $\hat f$               | 估计采样频率                | Hz     |

### 2.2 数学公式

- **单调性评分**: $M = 1 - \frac{\sum_{i=1}^n \mathbb{1}(\Delta t_i \le 0)}{n}$
- **去噪一致性 (Trimmed CV)**:
  对 $\Delta t$ 序列剔除首尾各 10% 的极值得到 $\Delta t_{\text{trim}}$，则：
  $S_{\text{consistency}} = 1 - \frac{\text{std}(\Delta t_{\text{trim}})}{\text{mean}(\Delta t_{\text{trim}})}$
- **断流比例**: $G = \frac{\sum \mathbb{1}(\Delta t_i > 1.0s)}{n}$

### 2.3 判定准则与输出

| 实现检查项 / 输出 | 判定准则 | 业务含义 |
| :--- | :--- | :--- |
| `monotonic_ratio` | $M \ge 0.99$ | 时间戳是否存在倒退或重复 |
| `interval_cv` | $\text{CV}_{\Delta t} < 0.05$ | 采样间隔一致性 |
| `estimated_freq` | $\hat f \ge 30$ Hz | 采样频率是否达标 |
| `gap_ratio` | $G < 0.01$ | 大于 1 秒的断流占比不能超过 1% |
| `consistency_score` | $S_{\text{consistency}} \ge 0.98$ | 去头去尾后的频率稳定性 |

补充说明：

- 当前实现不是“只要出现一个 gap 就失败”，而是允许 `gap_ratio < 1%`。
- `frequency_consistency` 的真实默认阈值是 `0.98`，不是 `0.90`。

---

## 3. 动作数据算子 (Action Operator)

**实现引用**: `action.py`
**核心目标**: 基于关节空间数据分析机器人的运动学安全性与数值质量。

### 3.1 变量符号表

| 符号                              | 含义                                   | 单位         |
| :-------------------------------- | :------------------------------------- | :----------- |
| $Q \in \mathbb{R}^{T \times d}$ | 关节位置矩阵（$T$ 帧，$d$ 自由度） | rad 或 m     |
| $\delta_{t,j}$                  | 第$t$ 帧第 $j$ 关节的位移增量      | rad 或 m     |
| $v_{t,j}$                       | 第$t$ 帧第 $j$ 关节的速度          | rad/s 或 m/s |
| $\tau_{\text{static}}$          | 静态判定阈值（实现默认值为 $10^{-3}$） | -            |

### 3.2 数学公式

- **全关节静止判定**: $\mathbb{1}(\max_j \delta_{t,j} < \tau_{\text{static}})$
- **特征最大速度 (99th percentile)**: $v_{\max} = \max_j \{ P_{99}(\{v_{t,j}\}_{t=1}^T) \}$
- **缺失值率**: $r_{\text{NaN}} = \frac{\text{Count}(Q = \text{NaN})}{T \cdot d}$

### 3.3 判定准则与输出

| 实现检查项 / 输出 | 判定准则 | 业务含义 |
| :--- | :--- | :--- |
| `all_static_duration` | $T_{\text{all-static}} \le 3.0s$ | 所有关节同时长期静止会被判为异常 |
| `key_static_duration` | $T_{\text{key-static}} \le 5.0s$ | 关键关节长期静止会被判为异常 |
| `max_velocity` | $v_{\max} < 3.14$ rad/s | 当前实现使用全局关节速度上限 |
| `duration` | $T_{\text{duration}} \ge 1.0s$ | 数据时长至少 1 秒 |
| `nan_ratio` | $r_{\text{NaN}} < 0.01$ | NaN 比例不能超过 1% |

补充说明：

- 当前实现是“两级静止检测”，不是单一 `5.0s` 门限。
- 速度限制当前不是逐关节不同阈值，而是统一使用 `3.14 rad/s`。

---

## 4. 视觉质量算子 (Visual Operator)

**实现引用**: `visual.py`
**核心目标**: 通过图像统计特性评估相机画面是否清晰、可用。

### 4.1 变量符号表

| 符号                                  | 含义                    | 取值范围     |
| :------------------------------------ | :---------------------- | :----------- |
| $g(x,y)$                            | 像素灰度值 (Gray)       | $[0, 255]$ |
| $r_{\text{over}}, r_{\text{under}}$ | 过曝率 / 欠曝率         | $[0, 1]$   |
| $s_{\text{color}}$                  | 颜色偏置度 (Color Skew) | $[0, 1]$   |

### 4.2 数学公式

- **过曝率**: $r_{\text{over}} = \frac{1}{HW}\sum \mathbb{1}(g(x,y) > 250)$
- **欠曝率**: $r_{\text{under}} = \frac{1}{HW}\sum \mathbb{1}(g(x,y) < 5)$
- **色偏度**: $s_{\text{color}} = \frac{\text{std}(\bar{R}, \bar{G}, \bar{B})}{255}$ （其中 $\bar{R}$ 为当前帧 R 通道均值）

### 4.3 判定准则与输出

| 实现检查项 / 输出 | 判定准则 | 业务含义 |
| :--- | :--- | :--- |
| `resolution` | $W \ge 640,\ H \ge 480$ | 分辨率下限 |
| `duration` | $T \ge 1.0s$ | 视频持续时间下限 |
| `fps` | $\hat f \ge 20$ Hz | 相机帧率下限 |
| `avg_over` | $r_{\text{over}} \le 0.05$ | 过曝像素比例不能超过 5% |
| `avg_under` | $r_{\text{under}} \le 0.10$ | 欠曝像素比例不能超过 10% |
| `avg_black / avg_white` | $\max(r_{\text{black}}, r_{\text{white}}) < 0.95$ | 全黑/全白异常图像检测 |
| `avg_shift` | $s_{\text{color}} \le 0.10$ | 色偏检测 |

补充说明：

- 当前实现对每个 camera file 单独产出 issue，不是统一的单一 `color_consistency` 字段。
- 文档里原来的 `0.15 / 0.25` 与实现默认阈值不一致，已修正为 `0.05 / 0.10`。

---

## 5. 深度数据算子 (Depth Operator)

**实现引用**: `depth.py`
**核心目标**: 检查深度图的有效性以及多帧深度流的连贯性。

### 5.1 变量符号表

| 符号    | 含义                               | 单位       |
| :------ | :--------------------------------- | :--------- |
| $D_t$ | 第$t$ 帧深度图                   | mm         |
| $M_t$ | 有效像素掩码 (Value > 0 & not NaN) | 二值矩阵   |
| $c_t$ | 深度连贯性 (Depth Continuity)      | $[0, 1]$ |

### 5.2 数学公式

- **无效像素比**: $r_{\text{invalid}} = 1 - \frac{\sum M_t}{HW}$
- **深度连贯性 (Jaccard Similarity)**: $c_t = \frac{|M_t \cap M_{t-1}|}{|M_t \cup M_{t-1}|}$

### 5.3 判定准则与输出

| 实现检查项 / 输出 | 判定准则 | 业务含义 |
| :--- | :--- | :--- |
| `avg_invalid` | $r_{\text{invalid}} \le 0.10$ | 无效深度像素比例不能超过 10% |
| `avg_continuity` | $\bar c \ge 0.90$ | 相邻帧有效区域连续性要足够高 |

补充说明：

- 当前实现默认阈值是 `0.10 / 0.90`，不是 `0.30 / 0.80`。

---

## 6. 末端轨迹算子 (EE Trajectory Operator)

**实现引用**: `ee_trajectory.py`
**核心目标**: 验证机器人是否执行了具体的任务语义动作（抓取/放置）。

### 6.1 数学模型

- **事件指示器**: $I_{\text{grasp}} = \mathbb{1}(\exists t \in [T_{\text{start}}, T_{\text{end}}] : \text{Action}_{\text{gripper}} > \text{Threshold})$
- **运动范围 (Range)**: $R_{\max} = \max_j (\max_t q_{t,j} - \min_t q_{t,j})$

### 6.2 判定逻辑

1. **主路径**: 当前实现固定调用 `detect_grasp_events(..., strategy='action_threshold', threshold=0.5)`，即通过 action threshold 识别抓取事件。
2. **位置提取**: 记录 $\mathbf{p}_{\text{grasp}} = f_{fk}(Q_{t_{\text{grasp}}})$，其中 $f_{fk}$ 为正运动学方程。
3. **回退路径**: 仅在 HDF5 旧格式中，使用 $R_{\max} > 0.1$ 判定是否存在物理位移。

### 6.3 输出映射

| 实现输出字段 | 含义 |
| :--- | :--- |
| `has_grasp_events` | 主流程下是否检测到抓取/放置语义事件 |
| `grasp_positions` | 左右手抓取位置坐标 |
| `place_positions` | 左右手放置位置坐标 |
| `has_motion` | HDF5 回退模式下是否检测到明显关节运动 |
| `has_grasp_motion` | HDF5 回退模式下手部是否存在明显运动 |

---

## 7. 时长分布算子 (Duration Analyzer)

**实现引用**: `duration_analyzer.py`
**核心目标**: 基于统计学分布将单条 Episode 时长划分为正常、亚健康或异常。

### 7.1 数学公式

- **核密度估计 (KDE)**: $\hat f(x) = \frac{1}{nh}\sum K(\frac{x-d_i}{h})$
- **双峰判定**: 统计 $\hat f(x)$ 的局部极大值个数 $N_{\text{peaks}}$。
- **GMM 切分**: 若 $N_{\text{peaks}} \ge 2$，使用双组分高斯混合模型拟合，求均值中点 $v = \frac{\mu_1 + \mu_2}{2}$ 为谷点。

### 7.2 分类准则

根据时长 $d$ 所在区间进行标记：

1. **Normal (正常)**: $d \in [P_{10}, P_{90}]$
2. **Suboptimal (亚健康)**: $d \in [P_1, P_{10})$ 或 $(P_{90}, P_{99}]$
3. **Outlier (异常)**: $d < P_1$ 或 $d > P_{99}$ 或 $d > v$

### 7.3 输出映射

| 实现输出字段 / 结果 | 含义 |
| :--- | :--- |
| `is_bimodal` | 时长分布是否为双峰 |
| `p1, p10, p50, p90, p99` | 任务时长分布的关键百分位数 |
| `valley_point` | 若为双峰分布，则为两个高斯均值的中点 |
| `kde_x, kde_y` | KDE 曲线采样点 |
| `classify_duration(d, stats)` | 返回 `normal / suboptimal / outlier` |
| `get_classification_label(category)` | 返回带中文/颜色语义的展示文案 |
