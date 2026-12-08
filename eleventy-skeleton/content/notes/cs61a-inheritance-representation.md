---
id: cs61a-inheritance-representation
type: notes
title: 'CS61A 笔记 4 · 继承、字符串表示与接口'
slug: cs61a-inheritance-representation
summary: 'CS61A L20–L21：继承与组合、repr 与 str、多态与特殊方法。'
tags: ['CS61A', 'Python', '继承', '组合', 'repr', 'str', '接口']
lang: zh-Hans
published_at: '2025-12-16'
updated_at: '2026-03-04'
status: approved
visibility: public
sources:
  - title: 'UC Berkeley CS 61A'
    url: 'https://cs61a.org/'
---
公开课学习笔记 · 来源：[UC Berkeley CS 61A](https://cs61a.org/)（自学笔记，录像学期待核实）。由 L20–L21 的笔记合并，课程截图改为文字图注，原图见课程幻灯片。

[[cs61a-index|系列索引]]

## L20 · 继承与面向对象设计

#### Inheritance 继承

*图：课程幻灯片：继承的定义与 `class <name>(<base class>)` 语法。*

*图：CS61A 第 20 讲幻灯片《Inheritance》第 7 页，见课程官网讲义*

self 是指代调用此方法的对象的名字

*图：CS61A 第 20 讲幻灯片《Inheritance》第 8 页，见课程官网讲义*

---

---

### Object-Orient Design

- don't repeat yourself 
- attributes that have been override are still accessible via class object
- look up attributes on instance whenever possible

##### Inheritance and composition 继承和组合
inheritance -> representing **is-a** relationship
composition -> representing **has-a** relationship

#### Multiple inheritance

*图：课程幻灯片：多重继承示例 `AsSeenOnTVAccount(CheckingAccount, SavingsAccount)`。*

A class may inherit from multiple base classes in Py

## L21 · 字符串表示、多态与接口

### string representation
str for human
repr for python
   
*图：课程幻灯片：`repr` 返回一个求值后等于原对象的 Python 表达式字符串。*

*图：课程幻灯片：`str` 返回给人读的字符串，对比 `Fraction(1, 2)` 的 `repr` 与 `str`。*

 
#### F-String
--string interpolation 字符插值方法
f 可以包含大括号内的其他表达式，并对这些表达式进行求值
结果包含每个子表达式的 str（）值 （当前环境）

*图：课程幻灯片：字符串拼接与 f-string 插值的对比。*

*不重要*

#### Polymorphic Functions 多态函数

*图：课程幻灯片：`str` 与 `repr` 都是多态函数，分别调用 `__str__` 与 `__repr__`。*

类属性
```python
def repr(x):
	return type(x).__repr__(x)
```
### interfaces 接口

*图：课程幻灯片：消息传递与接口，接口是一组共享的消息及其含义。*

 ##Special Method NAme
 
*图：课程幻灯片：特殊方法名 `__init__`、`__repr__`、`__add__`、`__bool__`、`__float__` 及等价调用。*

isinstance 类型分派
