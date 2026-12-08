// The sky's PMREM lookups a material creates while its shader builds (one per build: the
// main pass, the mirror, the pre-passes), swapped to the new environment when it is
// rebuilt. Held weakly: a build three.js drops takes its lookup with it, where a plain
// array grew with every rebuild and kept updating dead nodes.
export class EnvNodes {
  constructor() { this.refs = []; }
  push(node) { this.refs.push(new WeakRef(node)); return node; }
  get size() { return this.refs.length; }
  *[Symbol.iterator]() {
    const live = [];
    for (const r of this.refs) { const n = r.deref(); if (n) { live.push(r); yield n; } }
    this.refs = live;
  }
}
