---
id: cs61a-recursion
type: notes
title: 'CS61A 笔记 1 · 递归与树形递归'
slug: cs61a-recursion
summary: 'CS61A L8–L10：print 与名称求值、递归函数、树形递归。'
tags: ['CS61A', 'Python', '复习', 'print', '环境', '递归', '环境图', '树形递归']
lang: zh-Hans
published_at: '2025-10-10'
updated_at: '2025-10-13'
status: approved
visibility: public
sources:
  - title: 'UC Berkeley CS 61A'
    url: 'https://cs61a.org/'
---
公开课学习笔记 · 来源：[UC Berkeley CS 61A](https://cs61a.org/)（自学笔记，录像学期待核实）。由 L8–L10 的笔记合并，课程截图改为文字图注，原图见课程幻灯片。

[[cs61a-index|系列索引]]

## L8 · 复习：print 与名称求值

### Review
print function always returns none

*图：课程幻灯片：表达式 `5`、`print(5)`、`print(print(5))` 的求值结果与交互输出对比，`print` 返回 `None`。*

*图：课程录像字幕：名称求值为当前环境中最早找到该名称的帧里绑定的值。*

## L9 · 递归函数

### Recursive Function 递归函数
  Call itself directly or indirectly

```python
def split(n):
	return n//10, n%10

def last_sums(n):
	if n<10:
		return n
	else:
		remain, last=split(n)
		return last_sums(remain)+last

```

### recursion in environmental diagram

```python
def fact(n):
	if n==0:
		return 1
	else:
		return n*fact(n-1)

example:
fact(3)

```

### Iteration vs Recursion

*图：课程幻灯片：用 `while` 写的 `fact_iter` 与递归版 `fact` 对照。*

## L10 · 树形递归

### Tree Recursion

*图：课程幻灯片：递归函数体内多次调用自身时，就形成树形递归过程。*

there's repetition in the tree recursion
