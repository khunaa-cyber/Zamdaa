/**
 * Dijkstra / A* over any graph whose states the caller describes.
 *
 * The search keeps, per state key, every label that no other label beats
 * (`dominates`). With the default rule (lower cost wins) that is plain
 * Dijkstra; a richer rule turns it into a label-setting search for problems
 * with side limits, such as the stop sequencer's ride-time limit. A
 * `heuristic` that never overestimates the remaining cost makes it A*.
 *
 * Edge costs must be non-negative. Pure and synchronous.
 */

export type Edge<S> = { to: S; cost: number };
export type Label<S> = { state: S; cost: number };

export type SearchProblem<S> = {
  start: S;
  /** States with the same key are the same node of the graph. */
  key: (state: S) => string;
  neighbors: (state: S) => readonly Edge<S>[];
  isGoal: (state: S) => boolean;
  /** A lower bound on the cost still to go; 0 (the default) is Dijkstra. */
  heuristic?: (state: S) => number;
  /** Whether label `a` makes `b` (same key) useless. Default: a.cost ≤ b.cost. */
  dominates?: (a: Label<S>, b: Label<S>) => boolean;
  /** Orders labels of equal priority; earlier first. Default: insertion order. */
  tieBreak?: (a: S, b: S) => number;
};

export type SearchResult<S> = { found: true; path: S[]; cost: number; expanded: number } | { found: false; expanded: number };

type Node<S> = { label: Label<S>; parent: Node<S> | null; priority: number; serial: number; dead: boolean };

/** A binary min-heap. */
class Heap<T> {
  private items: T[] = [];
  constructor(private readonly before: (a: T, b: T) => boolean) {}
  get size(): number {
    return this.items.length;
  }
  push(item: T): void {
    const items = this.items;
    items.push(item);
    let at = items.length - 1;
    while (at > 0) {
      const up = (at - 1) >> 1;
      if (!this.before(items[at], items[up])) break;
      [items[at], items[up]] = [items[up], items[at]];
      at = up;
    }
  }
  pop(): T | undefined {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (items.length > 0 && last !== undefined) {
      items[0] = last;
      let at = 0;
      for (;;) {
        const left = at * 2 + 1;
        const right = left + 1;
        let best = at;
        if (left < items.length && this.before(items[left], items[best])) best = left;
        if (right < items.length && this.before(items[right], items[best])) best = right;
        if (best === at) break;
        [items[at], items[best]] = [items[best], items[at]];
        at = best;
      }
    }
    return top;
  }
}

const EPSILON = 1e-9;
const lowerCost = <S>(a: Label<S>, b: Label<S>) => a.cost <= b.cost + EPSILON;

/** The cheapest path from `start` to a goal state, or `found: false` when none is reachable. */
export function shortestPath<S>(problem: SearchProblem<S>): SearchResult<S> {
  const heuristic = problem.heuristic ?? (() => 0);
  const dominates = problem.dominates ?? lowerCost;
  const tieBreak = problem.tieBreak;
  const heap = new Heap<Node<S>>((a, b) => {
    if (Math.abs(a.priority - b.priority) > EPSILON) return a.priority < b.priority;
    // Equal estimates: the label further along first (only matters for A*).
    if (Math.abs(a.label.cost - b.label.cost) > EPSILON) return a.label.cost > b.label.cost;
    const order = tieBreak ? tieBreak(a.label.state, b.label.state) : 0;
    return order !== 0 ? order < 0 : a.serial < b.serial;
  });
  const labels = new Map<string, Node<S>[]>();
  let serial = 0;
  let expanded = 0;

  const offer = (state: S, cost: number, parent: Node<S> | null) => {
    if (!Number.isFinite(cost) || cost < -EPSILON) return;
    const key = problem.key(state);
    const label = { state, cost };
    const kept = labels.get(key) ?? [];
    if (kept.some((other) => !other.dead && dominates(other.label, label))) return;
    for (const other of kept) if (!other.dead && dominates(label, other.label)) other.dead = true;
    const node: Node<S> = { label, parent, priority: cost + heuristic(state), serial: serial++, dead: false };
    labels.set(key, [...kept.filter((other) => !other.dead), node]);
    heap.push(node);
  };

  offer(problem.start, 0, null);
  while (heap.size > 0) {
    const node = heap.pop() as Node<S>;
    if (node.dead) continue;
    expanded += 1;
    if (problem.isGoal(node.label.state)) {
      const path: S[] = [];
      for (let at: Node<S> | null = node; at; at = at.parent) path.unshift(at.label.state);
      return { found: true, path, cost: node.label.cost, expanded };
    }
    for (const edge of problem.neighbors(node.label.state)) {
      if (edge.cost < -EPSILON) throw new Error('Edge costs must be non-negative');
      offer(edge.to, node.label.cost + edge.cost, node);
    }
  }
  return { found: false, expanded };
}

/** Plain Dijkstra between two nodes of a weighted graph given as adjacency lists. */
export function shortestRoute(graph: Readonly<Record<string, readonly { to: string; cost: number }[]>>, from: string, to: string): { found: true; nodes: string[]; cost: number } | { found: false } {
  const result = shortestPath<string>({
    start: from,
    key: (node) => node,
    neighbors: (node) => graph[node] ?? [],
    isGoal: (node) => node === to,
  });
  return result.found ? { found: true, nodes: result.path, cost: result.cost } : { found: false };
}
