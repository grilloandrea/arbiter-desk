/**
 * Serialises reads and writes through one promise chain. better-sqlite3 is
 * synchronous, but backup, restore and file operations are asynchronous; the
 * queue guarantees a single logical writer for the tournament session.
 */
export class CommandQueue {
  private tail: Promise<unknown> = Promise.resolve()

  run<T>(task: () => T | Promise<T>): Promise<T> {
    const next = this.tail.then(task, task)
    this.tail = next.then(
      () => undefined,
      () => undefined
    )
    return next
  }
}
