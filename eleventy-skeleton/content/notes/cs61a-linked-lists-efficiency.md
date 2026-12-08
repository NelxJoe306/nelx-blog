---
id: cs61a-linked-lists-efficiency
type: notes
title: 'CS61A 笔记 5 · 链表、效率与复习'
slug: cs61a-linked-lists-efficiency
summary: 'CS61A L22–L25：链表、记忆化与增长阶、模块化设计，以及复习课例题。'
tags: ['CS61A', 'Python', '链表', '记忆化', '时间复杂度', '复习']
lang: zh-Hans
published_at: '2026-03-05'
updated_at: '2026-03-06'
status: approved
visibility: public
sources:
  - title: 'UC Berkeley CS 61A'
    url: 'https://cs61a.org/'
---
公开课学习笔记 · 来源：[UC Berkeley CS 61A](https://cs61a.org/)（自学笔记，录像学期待核实）。由 L22–L25 的笔记合并，课程截图改为文字图注，原图见课程幻灯片。

[[cs61a-index|系列索引]]

## L22 · 链表与 Tree 类

### Link list 链表

isinstance 是一个 py 内置函数，输入两个参数，返回一个对象是否是类或是其子类的实例
```python
isinstance(rest,Link)
```
#### processing

递归  

### Mutation

*图：课程幻灯片：修改 `Link` 的 `first` 与 `rest` 属性，可以让链表指回自身。*

### Tree class

## L23–24 · 效率与模块化设计

### Measuring efficiency

#### Memoization
加速程序运行

*图：课程幻灯片：`memo` 记忆化，用字典把参数映射到返回值。*

### Exponentiation 乘方
 

*图：课程幻灯片：`exp` 与 `exp_fast`，指数为偶数时先算一半再平方。*

### Order of growth notation
=时间复杂度
**Space**
___

### Modular Design 模块化设计

**separation of concerns**
 
*review it again

## L25 · 复习：列表、对象、迭代器与链表

### CS61A L25  Review

#### List

*图：课程复习表：`append`、`extend`、加法与切片、`list()`、切片赋值对列表的影响。*

*图：课程复习表：`pop`、`remove` 与切片赋值删除元素的效果。*

### Object
 

*图：课程例题：`Worker` 与 `Bourgeoisie` 的类属性、实例属性查找顺序。*

### Iterables & Iterators

*图：课程例题：`min_abs_indices` 返回绝对值最小元素的下标。*

*图：课程例题：`largest_adj_sum` 与 `digit_dict` 的推导式写法。*

*图：课程交互示例：用 `zip(s[:-1], s[1:])` 求相邻元素和的最大值。*

*图：课程例题：`all_have_an_equal` 的几种写法，包括 `count` 与推导式。*

 
### Linked List

*图：课程例题：`ordered` 判断链表是否有序，支持 `key` 函数。*

*图：课程例题：`merge` 递归合并两个有序链表，返回新链表。*

*图：课程例题：`merge_in_place` 原地合并两个有序链表。*
