// Positions before and including the current field stay left of new text.
// Later fields move right, even if two placeholders originally touched.
class Trail {
  constructor() {
    this.clear();
  }
  clear() {
    this.positions = [];
    this.i = 0;
    this.exitStop = false;
    this.end = null;
  }
  get active() {
    return this.positions.length > 0;
  }
  get fieldCount() {
    return this.positions.length - Number(this.exitStop);
  }
  map(changes) {
    // The last field stays at its start for backward navigation. Completion
    // must also remember its right edge after the user typed and returned.
    if (this.end !== null) this.end = changes.mapPos(this.end, 1);
    this.positions = this.positions.map((p, i) =>
      changes.mapPos(p, i <= this.i ? -1 : 1),
    );
  }
  enter(start, length, stops) {
    if (!stops.length) return;
    const fields = stops.map((s) => start + s.pos);
    // A trailing cursor position (e.g. after the closing brace) is not a field.
    if (!this.active || this.i === this.positions.length - 1) {
      this.exitStop = fields.at(-1) !== start + length;
      if (this.exitStop) fields.push(start + length);
    }
    if (!this.active) {
      this.end = start + length;
      this.positions = fields;
      this.i = 0;
    } else {
      this.positions.splice(this.i, 1, ...fields);
    }
  }
  move(back, finishAtLast = false) {
    const next = this.i + (back ? -1 : 1);
    if (!back && finishAtLast && this.active && next >= this.fieldCount) {
      const end = this.end;
      this.clear();
      return end;
    }
    if (next < 0 || next >= this.positions.length) {
      if (!back) this.clear();
      return null;
    }
    this.i = next;
    return this.positions[next];
  }
}
module.exports = { Trail };
