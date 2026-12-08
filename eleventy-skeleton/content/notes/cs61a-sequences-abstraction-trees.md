---
id: cs61a-sequences-abstraction-trees
type: notes
title: 'CS61A 笔记 2 · 序列、数据抽象与树'
slug: cs61a-sequences-abstraction-trees
summary: 'CS61A L12–L14：列表与切片、字典、数据抽象与抽象屏障、树。'
tags: ['CS61A', 'Python', '列表', '切片', '字典', '数据抽象', '抽象屏障', '树', '递归']
lang: zh-Hans
published_at: '2025-10-21'
updated_at: '2025-10-31'
status: approved
visibility: public
sources:
  - title: 'UC Berkeley CS 61A'
    url: 'https://cs61a.org/'
---
公开课学习笔记 · 来源：[UC Berkeley CS 61A](https://cs61a.org/)（自学笔记，录像学期待核实）。由 L12–L14 的笔记合并，课程截图改为文字图注，原图见课程幻灯片。

[[cs61a-index|系列索引]]

## L12 · 盒子与指针、切片、序列聚合与字典

### Box & Pointer notation

*图：课程幻灯片：盒子与指针表示法，`pair` 与 `nested_list` 的环境图。*

### Slicing 切片

索引包含下限，不包含上限

*图：课程交互示例：`odds` 列表的切片，例如 `odds[1:3]` 得到 `[5, 7]`。*

### Sequence Aggregation 序列聚合

*图：课程幻灯片：`sum`、`max`、`all` 等内置聚合函数的签名与说明。*

min，any

### Strings

strings are list

 
### Dictionaries
{'Dem':0}
字典是键值对的集合
Sequence of keys
numeral.values()

不能重复一个 key， key 本身不能是列表或字典
##### Dictionary Comprehensions 字典推导式
```text
{<key exp>:<value exp> for <name> in <iter exp> if <filter exp>}
```

*图：课程幻灯片：字典推导式的求值步骤，新建帧、逐个绑定元素、按过滤条件加入键值对。*

```python
{x*x:x for x in [1,2,3,4,5] if x>2} evaluates to {9:3, 16:4,25:5} 
```

*图：课程例题：`index(keys, values, match)` 用字典推导式嵌套列表推导式实现。*

## L13 · 数据抽象与有理数

### Data Abstraction
##### Data Representation 数据表示
###### *Constructor and selector*
构造函数和选择器必须是彼此的补充
```python
def ratioanal(n,d):
	def select(name):
		if name =='n':
			return n
		elif name =='d':
			return d
return select

def numer(x):
	return x("n")

def demon(x):
	return x('d')

>>> x= rational(3,8)
>>> numer(x)
>>> 3
 
def mul_rational(x,y):
	return rational (numer(x)*numer(y),
					 demon(x)*demon(y))

def add_rational (x,y):
	...
	return rational(nx*nd + ny*dx,dx*dy)

def equal_rational(x,y):
	return numer(x)*demon(y)==numer(y)*demon(x)
```

#### Data abstraction
可以将复合对象作为一个单元来操作
允许隔离使用数据和程序两个部分
###### EP: Rational numbers
rational(n,d) returns numerator and demon

#### Abstraction barriers

*图：课程幻灯片：有理数的抽象屏障，三层程序分别用哪些函数操作有理数。*

保持不越过边界的情况下，修改程序更加容易
*在实现 rational 的 selector 和 constructor 的任何地方不需要考虑列表的实现，只需知道可以创建列表并从中选择

##### Pairs
###### Representing Pairs

*图：课程幻灯片：列表字面量、解包、下标选择与 `operator.getitem`。*

```python
def rational(n,d):
	return [n,d]
	
	
def numer(x):
	return x[0]
def demon(x):
	return x[1]

# reducing to lower terms
from fractions import gcd
def rational(n,d):
	g=gcd(n,d)
	return [n//g,d//g]

```

> 注（整理时补充）：Python 3.9 起 `fractions.gcd` 已移除，现在用 `math.gcd`。上面代码里的 `demon`、`ratioanal` 是原笔记拼写，课程里对应 `denom`、`rational`。

## L14 · 树

### Trees

*图：课程录像翻拍：树抽象的实现，包括 `tree`、`label`、`branches`、`is_tree`。*

*图：课程录像翻拍：`fib_tree` 示例及交互输出。*

*图：课程录像翻拍：在树抽象上运行 `print_sums` 的示例。*

### 递归加法
```python
def count_paths(t,total):  
    if label(t) == total:  
        found=1  
    else:  
        found=0  
    return found+sum([ count_paths(b,total-label(t)) for b in branches(t)])
    
>>>t=tree(3,[tree(-1),tree(1,[tree(2,[tree(1)]),tree(3)]),tree(1,[tree(-1)])])  
>>>print(count_paths(t,3))
>>>2
```
