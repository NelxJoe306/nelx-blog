---
id: java-6092-basics
type: notes
title: 'MIT 6.092 Java 笔记 1 · 类型、变量、方法与条件'
slug: java-6092-basics
summary: 'MIT 6.092 L1–L2：程序结构、类型与运算、类型转换、方法、作用域与条件语句。'
tags: [Java, MIT 6.092]
lang: zh-Hans
published_at: '2025-10-29'
updated_at: '2025-10-30'
status: approved
visibility: public
sources:
  - title: 'MIT OCW 6.092 Introduction to Programming in Java (IAP 2010)'
    url: 'https://ocw.mit.edu/courses/6-092-introduction-to-programming-in-java-january-iap-2010/pages/lecture-notes/'
---
公开课学习笔记 · 来源：[MIT OCW 6.092 Introduction to Programming in Java（IAP 2010）](https://ocw.mit.edu/courses/6-092-introduction-to-programming-in-java-january-iap-2010/pages/lecture-notes/)（自学笔记）。由 L1–L2 的笔记合并，讲义截图只保留页码，原图见课程讲义。

[[java-6092-index|系列索引]]

## L1 · 类型、变量与运算符

### Types, Variables, Operators
#### Program Structure
```java
class CLASSNAME { 
	public static void main(String[] arguments) { 
		STATEMENTS 
	} 
}

# Output
System.out.println(some String) outputs to the console 
Example: 
	System.out.println(“output”);

#String Concatenation (+) 
String text = "hello" + " world"; 
text = text + " number " + 5; 
// text = "hello world number 5"

```

## L2 · 更多类型、方法与条件

### More types, Methods, Conditionals

##### Division
```java
Example: 
double a = 5.0/2.0; // a = 2.5 
int b = 4/2; // b = 2 
int c = 5/2; // c = 2 
double d = 5/2; // d = 2.0
```
#### Conversion by casting
```java
int a = 2; // a = 2 
double a = 2; // a = 2.0 (Implicit) 
int a = 18.7; // ERROR 
int a = (int)18.7; // a = 18
double a = 2/3; // a = 0.0 
double a = (double)2/3; // a = 0.6666…
```

### Methods

```java
public static void main(String[] arguments)    {
System.out.println(“hi”)
}
```
#### Adding Methods
```java
public static void NAME() { 
    STATEMENTS 
}
#To call a method:
NAME();
EP:
class NewLine { 
	public static void newLine() { system.out.println(""); 
	} 
	public static void threeLines() { 
	newLine(); newLine(); newLine(); 
	} 
	public static void main(String[] arguments) { System.out.println("Line 1"); threeLines(); System.out.println("Line 2"); 
	} 
}

```

#### Parameters
```java
public static void NAME(TYPE NAME) { 
STATEMENTS 
} 

To call:
 NAME(EXPRESSION);
 
EP:
class Square {
 public static void printSquare(int x) { System.out.println(x*x); 
 } 
 
 public static void main(String[] arguments) {
  int value = 2; 
  printSquare(value); 
  printSquare(3); 
  printSquare(value*2); 
  } 
}
```

#### Multiple Parameters

```java
[…] NAME(TYPE NAME, TYPE NAME) {
 STATEMENTS 
 } 
 
 To call: 
 NAME(arg1, arg2);
 
 ep:
 class Multiply { 
 public static void times (double a, double b) { System.out.println(a * b); 
 } 
 public static void main(String[] arguments) { 
   times (2, 2); 
   times (3, 4);
  } 
}
 
```

#### Return Values
```java
public static TYPE NAME() { 
STATEMENTS 
return EXPRESSION; 
}

###void means “no type”

ep:
class Square3 { 
public static void printSquare(double x) {  System.out.println(x*x); } 
public static void main(String[] arguments) {   printSquare(5); 
   }
 }
 
 
class Square4 { 
public static double square(double x) { 
return x*x;
 } 
 public static void main(String[] arguments) { System.out.println(square(5)); System.out.println(square(2)); 
  }
}
```

### Variable Scope 变量域
Variables live in the block ({}) where they are defined (**scope**) 

Method parameters are like defining a new variable in the method

#### Mathematical Functions
Math.sin(x) 
Math.cos(Math.PI / 2) 
Math.pow(2, 3) 
Math.log(Math.log(x + y)）

### Conditionals
##### if statement
```java
public static void test(int x) { 
    if (x > 5) { 
          System.out.println(x + " is > 5");
     }
} 
  public static void main(String[] arguments) {
  test(6); 
  test(5); 
  test(4); 
}

if (CONDITION) {
 STATEMENTS 
 } else if(CONDITION) {
	 STATEMENT
} else { 
 STATEMENTS 
 }
 
 
 
```

&&: logical AND 
||: logical OR

> 注（整理时补充）：Division 一节的代码块原笔记用三个单引号包代码，已改成代码围栏。
