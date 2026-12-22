/**
 * Dijkstra's shortest paths over a graph given by an edge callback, with a
 * binary heap: O((V + E) log V). Nodes are 0..nodeCount-1; weights must be ≥ 0.
 */
export type Edge = { to: number; weight: number };

export type ShortestPaths = {
  /** Cost from the source to each node (Infinity when unreachable). */
  dist: Float64Array;
  /** Previous node on the cheapest path (-1 for the source and unreachable nodes). */
  prev: Int32Array;
};

class MinHeap {
  private nodes: number[] = [];
  private keys: number[] = [];

  get size(): number {
    return this.nodes.length;
  }

  push(node: number, key: number): void {
    this.nodes.push(node);
    this.keys.push(key);
    let index = this.nodes.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (this.keys[parent] <= this.keys[index]) break;
      this.swap(index, parent);
      index = parent;
    }
  }

  pop(): { node: number; key: number } {
    const top = { node: this.nodes[0], key: this.keys[0] };
    const lastNode = this.nodes.pop() as number;
    const lastKey = this.keys.pop() as number;
    if (this.nodes.length > 0) {
      this.nodes[0] = lastNode;
      this.keys[0] = lastKey;
      let index = 0;
      for (;;) {
        const left = index * 2 + 1;
        const right = left + 1;
        let smallest = index;
        if (left < this.nodes.length && this.keys[left] < this.keys[smallest]) smallest = left;
        if (right < this.nodes.length && this.keys[right] < this.keys[smallest]) smallest = right;
        if (smallest === index) break;
        this.swap(index, smallest);
        index = smallest;
      }
    }
    return top;
  }

  private swap(a: number, b: number): void {
    [this.nodes[a], this.nodes[b]] = [this.nodes[b], this.nodes[a]];
    [this.keys[a], this.keys[b]] = [this.keys[b], this.keys[a]];
  }
}

/** Stops early once `target` is settled, when one is given. */
export function dijkstra(nodeCount: number, edges: (node: number) => Iterable<Edge>, source: number, target?: number): ShortestPaths {
  const dist = new Float64Array(nodeCount).fill(Number.POSITIVE_INFINITY);
  const prev = new Int32Array(nodeCount).fill(-1);
  const settled = new Uint8Array(nodeCount);
  const heap = new MinHeap();
  dist[source] = 0;
  heap.push(source, 0);
  while (heap.size > 0) {
    const { node, key } = heap.pop();
    if (settled[node] || key > dist[node]) continue;
    settled[node] = 1;
    if (node === target) break;
    for (const edge of edges(node)) {
      if (edge.weight < 0) throw new Error('Dijkstra needs non-negative weights');
      const next = key + edge.weight;
      if (next < dist[edge.to]) {
        dist[edge.to] = next;
        prev[edge.to] = node;
        heap.push(edge.to, next);
      }
    }
  }
  return { dist, prev };
}

/** Node sequence from the source to `target`, or [] when it can't be reached. */
export function pathTo(paths: ShortestPaths, target: number): number[] {
  if (!Number.isFinite(paths.dist[target])) return [];
  const nodes: number[] = [];
  for (let node = target; node !== -1; node = paths.prev[node]) nodes.push(node);
  return nodes.reverse();
}
