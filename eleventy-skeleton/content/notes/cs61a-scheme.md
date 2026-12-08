---
id: cs61a-scheme
type: notes
title: 'CS61A 笔记 6 · Scheme 与特殊形式'
slug: cs61a-scheme
summary: 'CS61A L28：Scheme 语言与特殊形式，为写解释器做准备。'
tags: ['CS61A', 'Python', 'Scheme', '解释器']
lang: zh-Hans
published_at: '2026-03-10'
updated_at: '2026-03-10'
status: approved
visibility: public
sources:
  - title: 'UC Berkeley CS 61A'
    url: 'https://cs61a.org/'
---
公开课学习笔记 · 来源：[UC Berkeley CS 61A](https://cs61a.org/)（自学笔记，录像学期待核实）。由 L28 的笔记合并，课程截图改为文字图注，原图见课程幻灯片。

[[cs61a-index|系列索引]]

## L28 · Scheme 与特殊形式

### New language *Scheme

a dialect of List
simplicity

### Interpreters
(在 Project4 中实现)（学会构建解释器）

### （special forms）

*图：课程幻灯片：Scheme 的特殊形式 `if`、`and`、`or`、`define`。*

#### Lambda 

*图：课程幻灯片：Scheme 的 `lambda` 表达式，运算符本身也可以是调用表达式。*

#### More Special
 
*图：课程幻灯片：`cond` 与 `begin` 特殊形式，对照 Python 的 if-elif-else。*

*图：课程幻灯片：`let` 只在一个表达式内临时绑定符号。*

#### example

*图：课程录像：在 CS 61A Scheme 解释器里用海龟绘图画谢尔宾斯基三角形。*
