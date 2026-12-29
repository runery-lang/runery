import type { Shape, Point, BracketOptions } from '../dist/index.js'
export * from '../dist/index.js'
export { oval as O } from '../dist/index.js'
export type Cubic = readonly [number, number, number, number, number, number]
export type Instruction =
  | Point
  | readonly [number, number, number]
  | readonly [number, number, 'hv' | 'vh' | Shape, number]
  | Cubic
export type Direction = number | 'E' | 'N' | 'W' | 'S'
export type Knot = readonly [x: number, y: number, direction: Direction, incoming?: number, outgoing?: number]
export type ProfileEdge = (x: number, y: number, depth?: number) => readonly [number, number, Shape, number]
/** Start an outline at this point. */
export function point(x: number, y: number): Point
/** Continue to an absolute position. */
export function line(x: number, y: number): Point
/** Arc with signed midpoint displacement to the right of travel. */
export function bow(x: number, y: number, bend: number): readonly [number, number, number]
/** Two absolute controls followed by the endpoint. */
export function cubic(x1: number, y1: number, x2: number, y2: number, x: number, y: number): Cubic
export function outline(start: Point, ...edges: Instruction[]): Shape
export function stroke(start: Point, ...edges: Instruction[]): Shape
export function punch(outer: Shape, ...holes: Shape[]): Shape
export function profile(shape: Shape): ProfileEdge
export function horizontal(x: number, y: number, k?: number): readonly [number, number, 'hv', number]
export function vertical(x: number, y: number, k?: number): readonly [number, number, 'vh', number]
export function extract(shape: Shape, first: number, count?: number, contour?: number): Shape
export interface Route<K extends string> {
  readonly names: readonly K[]
  part(name: K): Shape
  edge(name: K): ProfileEdge
  replace(patch: Partial<Record<K, readonly Instruction[]>>, options?: { detach?: boolean }): Route<K>
  open(): Shape
  close(): Shape
}
export function route<K extends string>(start: Point, sections: Record<K, readonly Instruction[]>): Route<K>
export function sweep(...knots: Knot[]): Cubic[]
export type Attachment = (controlA: Point, controlB: Point, end: Point, amount?: number) => [Cubic, Cubic]
export function crossing(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  reach?: number,
): Record<'top' | 'right' | 'bottom' | 'left', Attachment>
export type Cap = Omit<BracketOptions, 'y' | 'end' | 'left' | 'right'> &
  ({ reach: number; left?: number; right?: number } | { reach?: number; left: number; right: number }) & {
    ease?: boolean
  }
export function stem(
  from: Point,
  to: Point,
  weight: number,
  options?: { bottom?: Cap; top?: Cap; measure?: 'normal' | 'horizontal' },
): Shape
export interface BridgeSettings {
  leave?: number
  arrive?: number
  maxGap?: number
}
export function bridge(before: Shape, after: Shape, settings?: BridgeSettings): Shape
export function splice(
  parts: readonly Shape[],
  options?: { joins?: readonly ('line' | BridgeSettings)[]; close?: boolean },
): Shape
export interface Recipe<A, T> {
  (options?: Partial<A>): T
  readonly defaults: Readonly<A>
  with(options: Partial<A>): Recipe<A, T>
}
export function part<A extends Record<string, number | string | boolean>, T>(
  defaults: A,
  draw: (settings: Readonly<A>) => T,
): Recipe<A, T>
export { outline as D, punch as C, horizontal as H, vertical as V }

import type { Policy, Expectations, Target, Profile, DesignRule } from '../dist/index.js'
type KeyList = Iterable<string>
export type Brief = Omit<Policy, 'ops'>
export type HorizontalRow = {
  y: number
  name?: string
  ink?: Target[]
  gaps?: Target[]
  count?: Target
  tolerance?: number
}
export type Measurements = Expectations & {
  top?: Target
  bottom?: Target
  advance?: Target
  width?: Target
  leftBearing?: Target
  rightBearing?: Target
  inkShare?: Target
  rows?: HorizontalRow[]
  strokes?: (Profile & { name: string; target: Target | ((t: number) => Target) })[]
}
export interface Uniqueness {
  only?: (k: string) => boolean
  allow?: (a: string, b: string) => boolean
  stations?: number
  tolerance?: number
}
export function distinct(options?: Uniqueness): DesignRule
export function contracts(
  options?: Omit<Brief, 'expect' | 'required'> & {
    defaults?: Measurements
    classes?: [KeyList, Measurements][]
    unique?: boolean | Uniqueness
  },
): (selected: KeyList) => Brief
