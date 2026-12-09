/**
 * Typed arrays that grow (ADR 0145 A7): a text model of 256 MB is read into these, never into a
 * JavaScript array of numbers.
 */

/** A growing list of 32-bit floats. */
export class FloatList {
  data: Float32Array;
  length = 0;

  constructor(capacity = 1024) {
    this.data = new Float32Array(Math.max(16, capacity));
  }

  /** Makes room for `more` values after the last. */
  reserve(more: number): void {
    const need = this.length + more;
    if (need <= this.data.length) return;
    let size = this.data.length;
    while (size < need) size = size < 1 << 24 ? size * 2 : size + (size >> 1);
    const next = new Float32Array(size);
    next.set(this.data.subarray(0, this.length));
    this.data = next;
  }

  push3(a: number, b: number, c: number): void {
    if (this.length + 3 > this.data.length) this.reserve(3);
    const data = this.data;
    data[this.length] = a;
    data[this.length + 1] = b;
    data[this.length + 2] = c;
    this.length += 3;
  }

  push2(a: number, b: number): void {
    if (this.length + 2 > this.data.length) this.reserve(2);
    this.data[this.length] = a;
    this.data[this.length + 1] = b;
    this.length += 2;
  }

  /** Adds `count` copies of a value. */
  fill(value: number, count: number): void {
    this.reserve(count);
    this.data.fill(value, this.length, this.length + count);
    this.length += count;
  }

  /** The values, in an array of exactly their length. */
  done(): Float32Array {
    return this.data.length === this.length ? this.data : this.data.slice(0, this.length);
  }
}

/** A growing list of 32-bit ints. */
export class IntList {
  data: Int32Array;
  length = 0;

  constructor(capacity = 1024) {
    this.data = new Int32Array(Math.max(16, capacity));
  }

  push(value: number): void {
    if (this.length === this.data.length) {
      const size = this.length < 1 << 24 ? this.length * 2 : this.length + (this.length >> 1);
      const next = new Int32Array(size);
      next.set(this.data);
      this.data = next;
    }
    this.data[this.length] = value;
    this.length += 1;
  }

  /** Adds `count` copies of a value. */
  fill(value: number, count: number): void {
    for (let i = 0; i < count; i += 1) this.push(value);
  }

  done(): Int32Array {
    return this.data.length === this.length ? this.data : this.data.slice(0, this.length);
  }
}
