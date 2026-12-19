---
title: "One gate is enough: NAND, NOR and the smallest unit of logic"
description: "Why CMOS favours NAND over NOR, and a short proof that either two-input gate can build every combinational logic function."
date: 2026-12-19
type: "Note"
topics:
  - Digital Circuits
status: published
---

The simplest CMOS gate is the inverter: one PMOS transistor and one NMOS transistor. It has a single input, so it can never combine two signals. Chain as many inverters as you like and the output is still A or its complement.

The smallest useful building block therefore needs two inputs. NAND2 and NOR2 each take four transistors, and **either one, used alone, can build any combinational logic function**. Between the two, CMOS designers prefer NAND. This note explains the preference first, then proves the claim.

## NAND wins because it stacks the faster transistor

A static CMOS gate has a PMOS network that pulls the output up and an NMOS network that pulls it down. One network is in parallel and the other is in series.

<div class="table-scroll"><img src="/assets/writing/nand-nor-universal/transistors.svg" width="760" height="372" style="min-width:640px" alt="Transistor schematics. NAND2 has two parallel PMOS of width 2 above two series NMOS of width 2. NOR2 has two series PMOS of width 4 above two parallel NMOS of width 1."></div>

Two transistors in series have twice the resistance of one, so each must be twice as wide to deliver the same current. The cost depends on which type is stacked. In the textbook model, electrons move about twice as easily as holes, so a PMOS already needs width 2 to match an NMOS of width 1.

- **NAND2 stacks NMOS.** Each NMOS grows from 1 to 2 and each PMOS stays at 2. One input drives a total width of 4.
- **NOR2 stacks PMOS.** Each PMOS grows from 2 to 4 and each NMOS stays at 1. One input drives a total width of 5.

An inverter with the same drive presents a width of 3. Dividing by it gives the *logical effort*, the extra input load a gate costs for the same output current: 4/3 for NAND2 and 5/3 for NOR2 ([Harris, logical effort lecture](https://pages.hmc.edu/harris/research/letalk.pdf)). NAND2 is also smaller, with a total transistor width of 8 against 10.

### FinFETs narrow the gap without closing it

The 2:1 ratio belongs to older planar processes. In the FinFET nodes studied by [Guo et al. (2017)](https://sites.gc.sjtu.edu.cn/xinfei-guo/wp-content/uploads/sites/27/2021/05/pdf.pdf), PMOS and NMOS devices with the same number of fins drive nearly equal current. Their simulations still found NOR slower than NAND:

| Process | NAND logical effort | NOR logical effort |
| --- | ---: | ---: |
| Textbook, 2:1 | 1.33 | 1.67 |
| 130 nm bulk | 1.14 | 1.54 |
| 28 nm FDSOI | 1.11 | 1.52 |
| 1× nm FinFET | 1.06 | 1.34 |
| 7 nm FinFET | 1.35 | 1.59 |

### Real chips use both, and much more

A standard-cell library offers far more than one gate. The open [Nangate 45 nm library](https://github.com/The-OpenROAD-Project/OpenROAD/blob/master/test/Nangate45/Nangate45_stdcell.lef), for example, has inverters, NAND and NOR gates with two to four inputs, XOR gates, multiplexers and compound AND-OR-invert cells. A synthesis tool picks the mix that meets the timing, area and power targets. NAND is the usual preference when either gate would do, and NOR appears wherever it makes the surrounding logic simpler.

## Proof, step 1: AND, OR and NOT build everything

Any combinational function can be written as a truth table, with one output for each combination of inputs. Turn the table into a circuit in two moves:

1. For each row whose output is 1, AND all the inputs together, inverting those that are 0 in that row. This term is 1 for that row and 0 for every other row.
2. OR all the terms together. The result is 1 exactly on the rows where the table says 1.

If no row outputs 1, the function is the constant 0, which is A AND (NOT A).

Take XOR, which is 1 for the rows 01 and 10. The recipe gives (NOT A AND B) OR (A AND NOT B). The same steps work for any number of inputs, so AND, OR and NOT are enough. Gates with more inputs are chains of two-input gates.

## Proof, step 2: one gate builds all three

It remains to make NOT, AND and OR from a single gate type.

| Target | From NAND2 only | Gates | From NOR2 only | Gates |
| --- | --- | ---: | --- | ---: |
| NOT A | NAND(A, A) | 1 | NOR(A, A) | 1 |
| A AND B | NOT of NAND(A, B) | 2 | NOR(NOT A, NOT B) | 3 |
| A OR B | NAND(NOT A, NOT B) | 3 | NOT of NOR(A, B) | 2 |

The three-gate entries are De Morgan's laws. NAND(NOT A, NOT B) is 0 only when NOT A and NOT B are both 1, meaning A and B are both 0. That is OR. Swap the roles of 0 and 1 and the same argument gives AND from NOR.

Step 1 reduces every function to AND, OR and NOT. Step 2 reduces those to NAND2 alone, or to NOR2 alone. **So each gate is universal by itself.** ∎

As a check, I ran both constructions by script on every function of one, two and three inputs. All 276 truth tables matched, for NAND2 and for NOR2.

## Four NAND gates make an XOR

The proof guarantees that a circuit exists, not that it is small. Followed literally, the recipe builds XOR from nine NAND2 gates: two for the inversions, four for the two ANDs and three for the OR. Sharing one intermediate signal brings it down to four.

<div class="table-scroll"><img src="/assets/writing/nand-nor-universal/xor.svg" width="700" height="300" style="min-width:600px" alt="XOR from four NAND2 gates. Gate 1 takes A and B and produces M. Gate 2 takes A and M and produces P. Gate 3 takes B and M and produces Q. Gate 4 takes P and Q and produces Y."></div>

| A | B | M | P | Q | Y |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 0 | 1 | 1 | 1 | 0 |
| 0 | 1 | 1 | 1 | 0 | 1 |
| 1 | 0 | 1 | 0 | 1 | 1 |
| 1 | 1 | 0 | 1 | 1 | 0 |

Finding the smaller circuit is the synthesis tool's job, and a richer cell library gives it more ways to do so.

## Memory needs feedback

The proof covers combinational logic, where the output depends only on the present inputs. A processor also has to remember. The same gate can do that once its output feeds back: cross-couple two NAND2 gates, each output driving an input of the other, and they form an SR latch that holds one bit. Flip-flops and registers can be built from latches like this.

So NAND2 gates and wires are enough, in principle, for all the digital logic in a processor, storage included.

One name causes confusion. *NAND flash* is called that because its memory cells sit in series, like the NMOS stack in a NAND gate. It describes how a storage array is wired and has no bearing on which logic gates a chip uses.
