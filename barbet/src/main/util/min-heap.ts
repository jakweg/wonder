export class MinHeap<T> {
  private readonly items: T[] = []

  public constructor(private readonly isHigherPriority: (a: T, b: T) => boolean) {}

  public get size(): number {
    return this.items.length
  }

  public push(item: T): void {
    const items = this.items
    items.push(item)
    let index = items.length - 1

    while (index > 0) {
      const parentIndex = (index - 1) >> 1
      const parent = items[parentIndex]!
      if (!this.isHigherPriority(item, parent)) break
      items[index] = parent
      index = parentIndex
    }
    items[index] = item
  }

  public pop(): T | undefined {
    const items = this.items
    if (items.length === 0) return undefined

    const root = items[0]!
    const last = items.pop()!
    if (items.length === 0) return root

    let index = 0
    while (true) {
      const leftIndex = index * 2 + 1
      if (leftIndex >= items.length) break

      const rightIndex = leftIndex + 1
      const bestChildIndex =
        rightIndex < items.length && this.isHigherPriority(items[rightIndex]!, items[leftIndex]!)
          ? rightIndex
          : leftIndex
      const bestChild = items[bestChildIndex]!
      if (!this.isHigherPriority(bestChild, last)) break

      items[index] = bestChild
      index = bestChildIndex
    }
    items[index] = last
    return root
  }
}
