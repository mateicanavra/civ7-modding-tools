/**
 * @file ring-buffer.ts
 * @copyright 2026 Firaxis Games
 * @description Provides a ring buffer utility.
 *
 */
export declare class RingBuffer<T> {
    readonly capacity: number;
    private buffer;
    private start;
    private end;
    constructor(capacity: number);
    clear(): void;
    push(item: T): void;
    pop(): T | undefined;
    get(index: number): T | undefined;
    size(): number;
    isEmpty(): boolean;
    isFull(): boolean;
    toArray(): T[];
}
