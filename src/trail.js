// Positions before and including the current field stay left of new text.
// Later fields move right, even if two placeholders originally touched.
class Trail {
  constructor() {
    this.clear();
  }
  clear() {
    this.positions = [];
    this.i = 0;
  }
  get active() {
    return this.positions.length > 0;
  }
  map(changes) {
    this.positions = this.positions.map((p, i) =>
      changes.mapPos(p, i <= this.i ? -1 : 1),
    );
  }
  enter(start, length, stops) {
    if (!stops.length) return;
    const fields = stops.map((s) => start + s.pos);
    if (!this.active) {
      if (fields.at(-1) !== start + length) fields.push(start + length);
      this.positions = fields;
      this.i = 0;
    } else {
      const atEnd = this.i === this.positions.length - 1;
      if (atEnd && fields.at(-1) !== start + length)
        fields.push(start + length);
      this.positions.splice(this.i, 1, ...fields);
    }
  }
  move(back) {
    const next = this.i + (back ? -1 : 1);
    if (next < 0 || next >= this.positions.length) {
      if (!back) this.clear();
      return null;
    }
    this.i = next;
    return this.positions[next];
  }
}
module.exports = { Trail };
