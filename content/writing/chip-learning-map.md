---
title: "芯片学习地图：从自己做一颗 CPU 开始"
description: "一份从数字逻辑、版图到微架构和小系统的五步学习计划，每一步只看一个过关标准。"
date: 2026-12-19
type: Note
topics:
  - Digital Circuits
  - Systems
status: working
lang: zh-CN
project: mini-cpu
---

**主线是一颗自己做的 CPU：先写出来，再画成版图，然后升级成 RISC-V，最后让它跑得更快。** 其他知识都挂在这条主线上，做到哪里需要，就学到哪里。

这是我接下来的学习计划，目前在第 1 步。开源的综合与布线流程已经用一颗开源的 TD4 参考设计走通，下一个目标是换上自己写的 RTL。

## 从软件到材料，一共十层

左侧标出每一层在哪一步学，点开可以看内容和过关标准。“随用随查”的几层不单独排期，上层遇到问题时再往下查。

<div class="layer-map">
<details><summary><span class="layer-step">第 3 步</span><span class="layer-name">系统软件</span><span class="layer-question">C 程序怎样变成机器的动作？</span></summary><dl><dt>学什么</dt><dd>汇编、调用约定、链接、虚拟内存、操作系统</dd><dt>过关</dt><dd>自己编译的 C 程序从复位启动</dd></dl></details>
<details><summary><span class="layer-step">第 5 步</span><span class="layer-name">SoC 与总线</span><span class="layer-question">CPU 怎样和外设、内存协作？</span></summary><dl><dt>学什么</dt><dd>地址映射、总线握手、DMA、中断、定时器、MMU</dd><dt>过关</dt><dd>中断驱动 GPIO，串口输出计数</dd></dl></details>
<details><summary><span class="layer-step">第 4 步</span><span class="layer-name">微架构</span><span class="layer-question">同一套指令怎样跑得更快？</span></summary><dl><dt>学什么</dt><dd>流水线、冒险与前递、分支预测、缓存、乱序执行、一致性</dd><dt>过关</dt><dd>流水线版与多周期版同条件对比</dd></dl></details>
<details class="now"><summary><span class="layer-step">第 1 步</span><span class="layer-name">指令集与处理器组织</span><span class="layer-question">一条指令怎样一拍拍执行？</span></summary><dl><dt>学什么</dt><dd>指令编码、数据通路、控制器、寄存器堆、多周期</dd><dt>过关</dt><dd>12 条指令逐拍对上参考模型</dd></dl></details>
<details open class="now"><summary><span class="layer-step">第 1 步</span><span class="layer-name">数字逻辑与 RTL</span><span class="layer-question">怎样用代码描述会记忆的电路？</span></summary><dl><dt>学什么</dt><dd>组合与时序、状态机、建立保持时间、复位、测试平台</dd><dt>过关</dt><dd>写出自己的 TD4 RTL</dd></dl></details>
<details><summary><span class="layer-step">第 2 步</span><span class="layer-name">物理实现与验证</span><span class="layer-question">代码怎样变成版图？</span></summary><dl><dt>学什么</dt><dd>综合、静态时序、布局布线、时钟树、DRC/LVS、寄生提取</dd><dt>过关</dt><dd>核心版图通过检查并完成后仿</dd></dl></details>
<details><summary><span class="layer-step">第 2 步</span><span class="layer-name">CMOS 电路</span><span class="layer-question">一个门为什么有这么快、这么耗电？</span></summary><dl><dt>学什么</dt><dd>延时、逻辑努力、功耗、互连、尺寸、PVT 工艺角</dd><dt>过关</dt><dd>解释进位链前后仿的差异</dd></dl></details>
<details><summary><span class="layer-step">随用随查</span><span class="layer-name">存储与混合信号</span><span class="layer-question">数据怎样存住，时钟从哪里来？</span></summary><dl><dt>学什么</dt><dd>SRAM、DRAM、闪存、灵敏放大器、PLL、高速接口</dd><dt>过关</dt><dd>讲清 6T SRAM 的读写稳定性</dd></dl></details>
<details><summary><span class="layer-step">随用随查</span><span class="layer-name">制造工艺</span><span class="layer-question">图纸怎样变成硅片？</span></summary><dl><dt>学什么</dt><dd>光刻、刻蚀、掺杂、金属互连、FinFET、GAA、良率</dd><dt>过关</dt><dd>从版图层次说出对应工序</dd></dl></details>
<details><summary><span class="layer-step">随用随查</span><span class="layer-name">材料与器件物理</span><span class="layer-question">晶体管为什么能当开关？</span></summary><dl><dt>学什么</dt><dd>能带、载流子、PN 结、MOS 电容、阈值电压、短沟道效应</dd><dt>过关</dt><dd>推出 I-V 关系并与 ngspice 对照</dd></dl></details>
</div>

## 五步走完主线，每步只看一个过关标准

前一步过关了，再开下一步。

### 第 1 步：写出 TD4

TD4 是一颗教学用的 4 位 CPU，只有 12 条指令，适合当第一颗自己写的处理器。

- 手画 D 触发器，讲清建立时间和保持时间
- 用 Verilog 写组合逻辑、时序逻辑和状态机，并知道什么写法会意外生成锁存器
- 定下 12 条指令的编码，以及进位、复位和暂停的规则
- **过关：自己的 RTL 逐拍对上参考模型，包括条件跳转 JNC 的两种结果**

主要资料：Harris & Harris《Digital Design and Computer Architecture, RISC-V Edition》第 1–5 章。

### 第 2 步：把它变成版图

- 读懂综合报告：单元数、面积、关键路径
- 读懂静态时序分析中的建立裕量和保持裕量
- 讲清布局、时钟树、布线和 DRC/LVS 各解决什么问题
- 用[逻辑努力](/writing/nand-nor-universal/)估算进位链延时，再与仿真对照
- **过关：核心版图通过 DRC/LVS，并能解释前后仿的差异**

主要资料：Weste & Harris《CMOS VLSI Design》第 4 版，重点是第 4 章（延时）、第 6 章（互连）和第 14 章（设计方法与工具）。

### 第 3 步：升级到 RISC-V，跑 C 程序

- 看懂 C 编译出的汇编，讲清调用约定和栈
- 用 4 位数据通路分 8 步完成 32 位加法
- 讲清链接脚本和启动代码的作用
- **过关：自己编译的 C 程序在自己的核上启动，并得到正确结果**

主要资料：

- Bryant & O'Hallaron《Computer Systems: A Programmer's Perspective》（CSAPP）第 3 版，第 2、3、7 章
- Harris & Harris 第 6–7 章
- [RISC-V 指令集手册](https://github.com/riscv/riscv-isa-manual)
- [南京大学 PA](https://nju-projectn.github.io/ics-pa-gitbook/)：先用软件写一个模拟器，之后可以当 RTL 的参考模型

### 第 4 步：进入微架构

这一步主题最多，按下表从上往下学。每个主题都先回答问题，再动手。

| 主题 | 要能回答的问题 | 动手 |
| --- | --- | --- |
| 五级流水线 | 为什么每条指令没变快，整体却变快了？ | 把多周期核改成流水线 |
| 冒险与前递 | 为什么紧跟在 load 后的指令有时必须停一拍？ | 加前递通路，统计停顿次数 |
| 分支预测 | 猜错时要撤销什么？代价是几拍？ | 实现 2 位饱和计数器，比较命中率 |
| 缓存 | 容量、块大小和相联度各减少哪类缺失？ | 写直接映射缓存，再改成 2 路组相联 |
| 超标量 | 同时发射两条指令，寄存器堆要多几个端口？ | 纸上推演双发射的冲突 |
| 乱序执行 | 重命名消除了哪些依赖？为什么仍要按序提交？ | 手推 Tomasulo 和重排序缓冲，再读 [BOOM](https://github.com/riscv-boom/riscv-boom) |
| 内存访问 | load 能不能越过前面的 store？ | 手推 store 缓冲和转发 |
| 多核一致性 | 两个核改同一个地址，谁说了算？ | 画 MESI 状态图，用 [gem5](https://www.gem5.org/) 观察 |
| 功耗与面积 | 性能提升值不值这些面积和能量？ | 在同一条件下比较两版核心 |

**过关：流水线版与多周期版在同一单元库、约束和程序下对比，并说明实际运行时间有没有变短。**

自己动手实现到缓存为止。从超标量往后，以推演、读源码和跑模拟器为主。

主要资料：

- Harris & Harris 第 7–8 章
- Hennessy & Patterson《Computer Architecture: A Quantitative Approach》
- ETH Zürich 的 [Digital Design and Computer Architecture](https://safari.ethz.ch/digitaltechnik) 公开课

### 第 5 步：组成一台小系统

- 讲清内存映射外设，以及总线握手怎样处理等待
- 讲清一次中断从发生到返回的全过程
- 讲清虚拟地址怎样经过 TLB 和页表变成物理地址
- **过关：定时器中断驱动 GPIO，串口输出计数**

主要资料：Harris & Harris 第 9 章（嵌入式 I/O）、CSAPP 第 6、8、9 章，以及 [RISC-V 指令集手册](https://github.com/riscv/riscv-isa-manual)的特权架构卷。

## 微电子知识从上层的问题往下查

| 上层遇到的问题 | 往下查什么 | 先看哪里 |
| --- | --- | --- |
| 门为什么有延时？ | 沟道电流、栅电容、RC | Weste & Harris 第 2、4 章 |
| 不干活为什么也耗电？ | 亚阈值漏电、DIBL、栅漏电 | 胡正明第 7 章；我用 Rust 写的 [BSIM4 模型](/projects/bsim4-rs/) |
| 连线为什么会比门还慢？ | 互连电阻、耦合电容、中继器 | Weste & Harris 第 6 章 |
| 缓存为什么占这么大面积？ | 6T SRAM、读写稳定性、灵敏放大器 | Weste & Harris 第 12 章 |
| 晶体管为什么变成立体的？ | 短沟道效应、FinFET、GAA | 胡正明第 7 章 |
| 载流子为什么能导电？ | 能带、有效质量、散射 | 胡正明第 1–2 章 |

“胡正明”指 Chenming Hu 的《Modern Semiconductor Devices for Integrated Circuits》，作者在[个人网站](https://www.chu.berkeley.edu/modern-semiconductor-devices-for-integrated-circuits-chenming-calvin-hu-2010/)上提供全书免费下载。

## 现在只做一件事

定下 TD4 的 12 条指令：每条的编码、对进位的影响，以及复位和暂停时的行为。其余内容等用到时再看。
