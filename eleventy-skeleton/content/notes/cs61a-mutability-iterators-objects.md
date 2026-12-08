---
id: cs61a-mutability-iterators-objects
type: notes
title: 'CS61A 笔记 3 · 可变性、迭代器、生成器与对象'
slug: cs61a-mutability-iterators-objects
summary: 'CS61A L15–L19：可变性与身份、迭代器、生成器、类与属性。'
tags: ['CS61A', 'Python', '对象', '可变性', '元组', '迭代器', 'zip', '生成器', '类', '属性']
lang: zh-Hans
published_at: '2025-11-18'
updated_at: '2025-12-01'
status: approved
visibility: public
sources:
  - title: 'UC Berkeley CS 61A'
    url: 'https://cs61a.org/'
---
公开课学习笔记 · 来源：[UC Berkeley CS 61A](https://cs61a.org/)（自学笔记，录像学期待核实）。由 L15–L19 的笔记合并，课程截图改为文字图注，原图见课程幻灯片。

[[cs61a-index|系列索引]]

## L15 · 对象、元组与可变性

### Objects 
用 “ . ” 访问对象的属性
behavior and data, bundled to abstractions
class
Object-oriented programing  面向对象编程：
	metaphor for organizing large programs
	 has special syntax

### Mutation Operations  突变操作
can happen within a function call

### Tuples 元组
不可变的序列
e.g.（3，4，5，6）
	tuple()
	 tuple([3,4,5])
能相加，能判断某元素是否存在于元组之中，can slice
tips 不允许使用列表作为字典的键
不能使用在某一位置包含一个列表的元组
 受到突变的保护

```text
object mutation
>>>x=[1,2]
>>>x+x
[1,2,1,2]
>>>x.append(3)
>>>x+x
[1,2,3,1,2,3]

```

可以在元组内部更改列表
*图：课程交互示例：元组里的列表仍可修改，`s[0][0] = 4` 后 `s` 变为 `([4, 2], 3)`。*

### Mutation
sameness and change

*图：课程幻灯片：对象的身份与内容，`b = a` 与两个内容相同的列表在 `append` 后的区别。*

identity operators

*图：课程幻灯片：`is` 判断是否同一对象，`==` 判断值是否相等，同一对象必然值相等。*

mutable default arguments are dangerous

### Mutable functions

## L16 · 迭代器

### Iterators 迭代器

*图：课程幻灯片：`iter` 与 `next`，同一列表上的两个迭代器各自推进。*

#### dictionary iteration

*图：课程幻灯片：字典的键、值、项都可迭代，Python 3.6 起按插入顺序。*

#### For statement
可以使用 For 对迭代器遍历

#### Built in Iterator functions
compute result lazily 被请求时才会计算结果（惰性计算）

#### Zip

*图：课程幻灯片：`zip` 返回按位置配对的元组迭代器，长度取最短的输入。*

## L17–18 · 生成器与类

### Generator
```python
>>> def plus_minus(x):
	 ... yield x 
	 ... yield -x 
>>> t = plus_minus(3) 
>>> next(t) 
3
>>> next(t) 
-3 
>>>t 
<generator object plus_minus ...>
```

*图：CS61A 第 17 讲幻灯片《Generators》第 9 页，见课程官网讲义*

generator can yield from iterators
```python
def countdown(k):
	if k>0:
		yield k
		yield from countdown(k-1)
		
		
def prefixes(s):
	if s:
		yield from prefixes(s[:-1])
		yield s

def partitions(n,m):
	if n>0 and m>0:
		if n==m:
			yield str(m)
		for p in partitions(n-m,m):
			yield p+ '+' +str(m)
		yield from partitions(n,m-1)

```

### Objects
  ##### Classes
  
*图：CS61A 第 18 讲幻灯片《Objects》第 4 页，见课程官网讲义*

*图：CS61A 第 18 讲幻灯片《Objects》第 5 页，见课程官网讲义*

## L19 · 类属性与实例属性

### Class attributes

*图：CS61A 第 19 讲幻灯片《Attributes》第 8 页，见课程官网讲义*

```text
getattr(name,attributes)
>>>10
hasattr(name,attributes)
>>> True
```

#### attribute assignments
instance assignment

*图：课程幻灯片：`tom_account.interest = 0.08` 是给实例新增属性，不会查找类属性。*
