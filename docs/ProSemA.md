.



# 基于多原型 DTW 的语义阶段对齐算法 (SPAA)：完整方法论

## 0. 符号表 (Notation)

| 符号                                   | 含义                                                                     |
| :------------------------------------- | :----------------------------------------------------------------------- |
| $\mathcal{D}_\tau = \{X_i\}_{i=1}^N$ | 任务$\tau$ 下的 $N$ 条演示轨迹集合                                   |
| $x_t \in \mathbb{R}^{20}$            | 第$t$ 帧特征向量 (包含位置、旋转、夹爪及其一阶差分)                    |
| $K$                                  | 原型数量 (运动范式数量)                                                  |
| $B_k$                                | 第$k$ 个簇的重心轨迹 (Barycenter)                                      |
| $L_k$                                | $B_k$ 上的密集语义标签序列                                             |
| $C_i^t = (z, p, k, q, a)$            | 第$i$ 条轨迹第 $t$ 帧的输出元组 (标签, 进度, 原型ID, 置信度, 异常分) |

---

## 1. Stage 1：多模态特征空间构造 (Preprocessing)

1. **特征提取**：
   * 通过正运动学 (FK) 获取末端位置 $\mathbf{p} \in \mathbb{R}^3$ 和旋转矩阵 $R \in SO(3)$。
   * **旋转表示**：采用 6D 连续表示 $\mathbf{r} \in \mathbb{R}^6$ (取 $R$ 的前两列)。
   * **拼接与差分**：构造基本特征 $[ \mathbf{p}, \mathbf{r}, g ]$ 及其一阶差分，形成 $d=20$ 维特征向量。
2. **标准化**：
   * 重采样至统一帧率 (如 10Hz)。
   * 执行 **鲁棒归一化 (Robust Normalization)**：利用全量数据的 Median 和 IQR 进行缩放，抑制传感器离群值。

## 2. Stage 2：DTW 核心对齐引擎 (Engine)

1. **组加权 Huber 代价函数**：
   $$
   c(x, y) = \sum_{g \in \mathcal{G}} \lambda_g \cdot \text{Huber}(\|x^{(g)} - y^{(g)}\|_2, \delta)
   $$

   **权重配置 ($\lambda_g$)**：$\text{pos}=1.0$, $\text{rot6d}=0.8$, $\text{gripper}=1.5$；$\Delta \text{pos}=0.5$, $\Delta \text{rot6d}=0.3$, $\Delta \text{gripper}=0.8$。
2. **带宽约束**：应用 Sakoe-Chiba Band，限制对齐搜索范围在时间轴偏移的 15% 以内。
3. **距离定义**：归一化总代价 $d(X, Y) = D(T_x, T_y) / |P^*|$，其中 $|P^*|$ 为最优路径长度。

## 3. Stage 3：原型发现与最优 $K$ 值挖掘 (Mining)

1. **距离矩阵**：在 $N$ 条轨迹中分层采样子集 $M=100$，构建 $M \times M$ DTW 距离矩阵。
2. **聚类**：运行 K-Medoids (PAM) 算法。
3. **最优性判定**：通过扫描 $K \in [3, 15]$ 并计算 **轮廓系数 (Silhouette Score)**，选取得分最高的 $K$ 作为该任务的运动范式总数。

## 4. Stage 4：聚类精炼 (Refinement - EM)

基于 **DTW 重心平均 (DBA)** 执行迭代优化：

1. **初始化**：以 K-Medoids 选出的 Medoids 作为初始 Barycenters。
2. **迭代**：
   * **E-step (分配)**：计算全量轨迹 $X_i$ 到所有 $B_k$ 的距离，将其分配给最近的簇 $k_i$。
   * **M-step (更新)**：对每个簇执行 DBA 更新重心 $B_k$。**关键**：旋转特征 (6D) 在均值化后执行 **Gram-Schmidt 正交化** 以恢复旋转约束。
3. **收敛判定**：重心位移 $\text{Shift} < 1e-3$ 或达到 5 次迭代。

## 5. Stage 5：锚点锁定与人工标注 (Anchoring & Labeling)

1. **锚点锁定**：在收敛后的每个簇内，寻找离重心 $B_k$ 最近的真实轨迹作为标注锚点：
   $$
   \text{Anchor}_k = \arg\min_{i \in C_k} d_{DTW}(X_i, B_k)
   $$
2. **人工标注**：仅对 $K$ 条 Anchor 轨迹进行语义阶段划分。
3. **标签迁移 (Anchor $\to$ Barycenter)**：
   * 通过 DTW 路径 $P_k$ 将标签从锚点投射到 $B_k$。
   * 执行后处理（填补空洞、去除 <3 帧的碎片、强制阶段单调性）。
   * **产出**：$B_k$ 上的密集标签序列 $L_k$ 及各阶段边界坐标。

## 6. Stage 6：全量标签传播与质量评价 (Propagation & Metrics)

对于任意演示轨迹 $X_i$，与其对应的重心 $B_{k_i}$ 对齐：

1. **标签投射**：
   * $z_i^t = L_{k_i}[\hat{u}_t]$，其中 $\hat{u}_t$ 为 $t$ 帧对齐到的重心帧索引中位数。
   * 阶段进度 $p_i^t = \text{clamp}((\hat{u}_t - a_\ell) / (b_\ell - a_\ell + \epsilon), 0, 1)$。
2. **置信度计算**：
   * **帧级置信度 ($q_i^t$)**：$q_i^t = \exp(-cost_i^t / \sigma)$。
   * **序列级置信度 ($Q_i$)**：引入簇间距修正 $Q_i = \text{mean}(q_i) \cdot \text{sigmoid}(d_{2nd} - d_{best})$。
3. **滞后与异常检测 ($A_i$)**：
   * **局部斜率 ($\text{slope} = \Delta u / \Delta t$)**：
     * $\text{slope} \approx 0$：**停滞/卡顿** (演示时间流逝但进度不动)。
     * $\text{slope} \gg 1$：**跳步/过快** (单帧跨越模板过多步)。
   * **异常分数 ($A_i$)**：组合 $d_i$, $(1-Q_i)$, 阶段时长偏差和最大停滞长度，经簇内 Z-score 归一化后加权求和。

---

### 方法论核心修正总结 (Final Diff)

1. **EM 逻辑正名**：明确分配为 E-step，重心更新为 M-step。
2. **DBA 严谨化**：补全了旋转部分的 Gram-Schmidt 正交化约束。
3. **权重优化**：$\Delta \text{pos}$ 降权至 0.5 以确保噪声鲁棒性。
4. **标注锚点化**：采用“收敛重心 $\to$ 最近真实轨迹”的锚点锁定机制。
5. **指标完备化**：输出包含标签、进度、置信度以及物理意义明确的异常分数。
