+++
date = '2026-12-23T16:15:00+08:00'
draft = false
title = '八面体法线压缩（Octahedral Normal Encoding）：G-Buffer RG 通道交互图解'
tags = ['图形学', 'G-Buffer', '法线压缩', '交互科普']
categories = ['科普教学']
+++

在延迟渲染（Deferred Shading）的 G-Buffer 中，如何只用 **2 个通道（R, G）** 无奇点、全向均匀地存下完整的 3D 世界空间单位法线 `(x, y, z)`，从而把省出来的 B / A 通道留给 Roughness、Metallic 等 PBR 参数？

![八面体法线压缩双向映射预览](cover.png)

## 交互式图解演示

> 💡 支持直接在下方窗口交互操作（拖动 3D 球面、点击 G-Buffer RG 平面、切换量化位深与高光球对比），也可点击工具栏右上角按钮**在新窗口全屏打开**。

{{< htmlview src="demos/octahedral-normal-encoding.html" title="八面体法线压缩（G-Buffer RG）交互图解" height="860" >}}

---

## 核心要点速记

- **L1 归一化投影**：将单位法线 `n` 除以 `|n.x| + |n.y| + |n.z|`，沿原点射线精确落到正八面体表面。
- **下半球对角折叠**：上半球（`n.z >= 0`）直接落入中央菱形；下半球（`n.z < 0`）沿菱形 4 条斜边向外翻折到正方形四角，彻底避免重叠且无两极奇点。
- **工程避坑**：编码必须使用 `SignNotZero`（避免原生 `sign(0) == 0` 导致坐标轴折叠断裂）；解码可用 `t = saturate(-n.z)` 实现无分支折回；`R8G8_UNORM` 无法精确表示 `0.5`，对高精度镜面反射建议用 `R10G10` 或配合 2×2 邻域精确量化。
