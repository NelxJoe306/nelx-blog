---
id: java-6092-loops-arrays-classes
type: notes
title: 'MIT 6.092 Java 笔记 2 · 循环、数组、类与访问控制'
slug: java-6092-loops-arrays-classes
summary: 'MIT 6.092 L3–L5：编程风格、循环与数组、类与对象、引用与静态成员、访问控制与包。'
tags: [Java, MIT 6.092]
lang: zh-Hans
published_at: '2025-11-18'
updated_at: '2025-12-01'
status: approved
visibility: public
sources:
  - title: 'MIT OCW 6.092 Introduction to Programming in Java (IAP 2010)'
    url: 'https://ocw.mit.edu/courses/6-092-introduction-to-programming-in-java-january-iap-2010/pages/lecture-notes/'
---
公开课学习笔记 · 来源：[MIT OCW 6.092 Introduction to Programming in Java（IAP 2010）](https://ocw.mit.edu/courses/6-092-introduction-to-programming-in-java-january-iap-2010/pages/lecture-notes/)（自学笔记）。由 L3–L5 的笔记合并，讲义截图只保留页码，原图见课程讲义。

[[java-6092-index|系列索引]]

## L3 · 循环与数组

*图：6.092 Lecture 3 讲义第 4 页*

### Good programming style
Rule #1: use good (meaningful) names
Rule #2: Use indentation(缩进)
Rule #3: Use whitespaces（空格）
Rule #4: Do not duplicate tests

### Loops

*图：6.092 Lecture 3 讲义第 22 页*

*图：6.092 Lecture 3 讲义第 24 页*

### Arrays
e.g. double[]

*图：6.092 Lecture 3 讲义第 34 页*

*图：6.092 Lecture 3 讲义第 35 页*

e.g. int[] values = { 12, 24, -23, 47 };

*图：6.092 Lecture 3 讲义第 39 页*

## L4 · 对象与类

#### Object Oriented Programming
use classes

*图：6.092 Lecture 4 讲义第 21 页*

##### Defining classes

*图：6.092 Lecture 4 讲义第 27 页*

*图：6.092 Lecture 4 讲义第 28 页*

• Class names are Capitalized 
• 1 Class = 1 file 
• Having a main method means the class can be run
class contains field and method

### 构造函数

*图：6.092 Lecture 4 讲义第 37 页*

 • Constructor name == the class name
  • No return type – never returns anything 
  • Usually initialize fields 
  • All classes need at least one constructor 
	  – If you don’t write one, defaults to
```java
	  CLASSNAME(){
	  }
```
e.g.
```java
//baby constructor
public class Baby{
	String name;
	boolen isMale;
	baby(String myname, boolen malebaby){
		name = myname;
		isMale = malebaby;
	}
}

//baby methods
public class Baby { 
	String name = “Slim Shady”; 
	... 
	void sayHi() { 
	System.out.println( “Hi, my name is.. “ + name); 
	} 
}

public class Baby { 
	String weight = 5.0; 
	void eat(double foodWeight) { 
	if (foodWeight >= 0 && foodWeight < weight) { 
		weight = weight + foodWeight; 
		}
	} 
}

//baby class
public class Baby { 
	String name; 
	double weight = 5.0; 
	boolean isMale; 
	int numPoops = 0; 
	Baby[] siblings; 
	void sayHi() {…} 
	void eat(double foodWeight) {…} 
}

```
#### Using Class

*图：6.092 Lecture 4 讲义第 44 页*

*图：6.092 Lecture 4 讲义第 45 页*

*图：6.092 Lecture 4 讲义第 46 页*

#### References vs Values
原始类型 vs 引用类型

*图：6.092 Lecture 4 讲义第 48 页*

*图：6.092 Lecture 4 讲义第 53 页*

*图：6.092 Lecture 4 讲义第 59 页*

#### static types and methods

*图：6.092 Lecture 4 讲义第 62 页*

```java
public class Baby { 
	static int numBabiesMade = 0; 
} 
Baby.numBabiesMade = 100; 
Baby b1 = new Baby(); 
Baby b2 = new Baby(); 
Baby.numBabiesMade = 2;

>>> b1.numBabiesMade=2
>>> b2.numBabiesMade=2
```

*图：6.092 Lecture 4 讲义第 64 页*

*图：6.092 Lecture 4 讲义第 65 页*

*图：6.092 Lecture 4 讲义第 66 页*

非静态方法可以引用静态方法，但反之则不行

> 注（整理时补充）：上面 `Baby` 示例里的 `boolen` 应为 `boolean`，`String weight = 5.0` 应为 `double weight = 5.0`，构造函数名应与类名一致写作 `Baby`。这些是抄写时的笔误，课程讲义原文以官方 PDF 为准。

## L5 · 访问控制、类作用域、包与 Java API

### Access Control

*图：6.092 Lecture 5 讲义第 15 页*

*图：6.092 Lecture 5 讲义第 12 页*

Public: others can use this
Private: only the class can use this

public/private applies to any *field and method

###### Access Control 

- protect private info
- clarify how others should use your class
- keep implementation separate from interface

### Class scope

*图：6.092 Lecture 5 讲义第 18 页*

*图：6.092 Lecture 5 讲义第 20 页*

*图：6.092 Lecture 5 讲义第 23 页*

*图：6.092 Lecture 5 讲义第 24 页*

*图：6.092 Lecture 5 讲义第 25 页*

### Packages

- Each class belongs to a package 
- Classes in the same package serve a similar purpose 
- Packages are just directories
- Classes in other packages need to be imported

*图：6.092 Lecture 5 讲义第 28 页*

### packages 具体使用方法？？

*图：6.092 Lecture 5 讲义第 32 页*

### ？

*图：6.092 Lecture 5 讲义第 33 页*

### Java API
Java includes lots of packages/classes 
Reuse classes to avoid extra work

##### Arrays with items
Create the array bigger than you need   Track the next “available” slot

```java
Book[] books = new Book[10]; 
int nextIndex = 0; 

books[nextIndex] = b; 
nextIndex = nextIndex + 1;
```

*图：6.092 Lecture 5 讲义第 38 页*

*图：6.092 Lecture 5 讲义第 39 页*

*图：6.092 Lecture 5 讲义第 40 页*

---

 
*图：6.092 Lecture 5 讲义第 41 页*

*图：6.092 Lecture 5 讲义第 41 页*

*图：6.092 Lecture 5 讲义第 42 页*

*图：6.092 Lecture 5 讲义第 43 页*

*图：6.092 Lecture 5 讲义第 44 页*
