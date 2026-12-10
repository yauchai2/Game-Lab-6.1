'use strict';

// Ownership and grid orientation belong to the run. These bodies only represent loose pieces.
class ReserveTray {
  constructor(element, makeButton) {
    this.element = element;
    this.makeButton = makeButton;
    this.engine = Matter.Engine.create({enableSleeping: true});
    this.entries = new Map();
    this.items = [];
    this.width = 0;
    this.height = 0;
    this.dense = false;
    this.elapsed = 0;
    this.held = null;
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    new ResizeObserver(() => this.sync(this.items)).observe(element);
  }

  resize(width, height) {
    Matter.Composite.clear(this.engine.world, false);
    Matter.Engine.clear(this.engine);
    for (const entry of this.entries.values()) entry.button.remove();
    this.entries.clear();
    this.width = width;
    this.height = height;
    const wall = (x, y, w, h) => Matter.Bodies.rectangle(x, y, w, h, {isStatic: true});
    const walls = [
      wall(-20, height / 2, 40, height + 80), wall(width + 20, height / 2, 40, height + 80),
      wall(width / 2, -20, width + 80, 40), wall(width / 2, height + 20, width + 80, 40)
    ];
    Matter.Composite.add(this.engine.world, walls);
  }

  sync(items) {
    this.items = items;
    const width = this.element.clientWidth, height = this.element.clientHeight;
    if (!width || !height) return;
    const dense = items.length > 4;
    const resized = width !== this.width || height !== this.height || dense !== this.dense;
    this.dense = dense;
    if (resized) this.resize(width, height);
    for (const [uid, entry] of this.entries) {
      const item = items.find(i => i.uid === uid);
      if (item && item.rot === entry.rot && item.id === entry.id) continue;
      Matter.Composite.remove(this.engine.world, entry.body);
      entry.button.remove();
      this.entries.delete(uid);
      this.wake();
    }
    for (const [index, item] of items.entries()) {
      if (this.entries.has(item.uid)) continue;
      const {cells,w,h} = Rift.geometry(item.id, item.rot);
      // Scale crowded trays by their available area, leaving room for irregular shapes to settle.
      const areaSize = dense ? Math.sqrt(width * height / (Rift.reserveLimit * 6)) : 34;
      const size = Math.max(1, Math.floor(Math.min(areaSize, (width - 3) / Math.hypot(w,h), height * .43 / Math.hypot(w,h))));
      const parts = cells.map(([x,y]) => Matter.Bodies.rectangle((x+.5)*size, (y+.5)*size, size, size));
      const body = Matter.Body.create({parts, restitution: .28, friction: .52, frictionAir: .016, sleepThreshold: 32});
      const button = this.makeButton(item);
      const entry = {body, button, id: item.id, rot: item.rot, ox: body.position.x, oy: body.position.y};
      button.style.setProperty('--sq', size+'px');
      button.style.transformOrigin = entry.ox+'px '+entry.oy+'px';
      this.element.append(button);
      this.entries.set(item.uid, entry);
      if (this.held === item.uid) button.classList.add('is-held');
      else Matter.Composite.add(this.engine.world, body);
      const x = dense ? width * (index%2 ? .72 : .28) : width * (index ? .66 : .34);
      const y = dense ? height * (.12 + Math.floor(index/2)*.14) : size * (index ? 2.6 : .8);
      this.position(entry, x, y, index%2 ? -.1 : .13);
    }
    if (resized && this.entries.size) this.settle();
    this.paint();
  }

  position(entry, x, y, angle) {
    const {body} = entry;
    Matter.Body.setAngle(body, angle);
    Matter.Body.setPosition(body, {x, y});
    // Clamp the rotated silhouette at its release point, including when dropped on a rim.
    const dx = Math.max(1-body.bounds.min.x, 0) + Math.min(this.width-1-body.bounds.max.x, 0);
    const dy = Math.max(1-body.bounds.min.y, 0) + Math.min(this.height-1-body.bounds.max.y, 0);
    Matter.Body.translate(body, {x: dx, y: dy});
    this.wake();
  }

  wake() {
    for (const {body} of this.entries.values()) Matter.Sleeping.set(body, false);
  }

  pickUp(uid) {
    const entry = this.entries.get(uid);
    if (!entry) return;
    this.held = uid;
    Matter.Composite.remove(this.engine.world, entry.body);
    entry.button.classList.add('is-held');
    this.wake();
  }

  release() {
    const entry = this.entries.get(this.held);
    if (entry) {
      Matter.Composite.add(this.engine.world, entry.body);
      entry.button.classList.remove('is-held');
      this.wake();
    }
    this.held = null;
  }

  toss(uid, clientX, clientY, vx, vy) {
    const entry = this.entries.get(uid);
    if (!entry) return;
    const rect = this.element.getBoundingClientRect();
    const scale = this.width / rect.width;
    this.position(entry, (clientX-rect.left)*scale, (clientY-rect.top)*scale, entry.body.angle);
    const speed = n => Math.max(-6, Math.min(6, n*scale));
    Matter.Body.setVelocity(entry.body, {x: speed(vx), y: speed(vy)});
    Matter.Body.setAngularVelocity(entry.body, speed(vx)*.025);
    this.paint();
  }

  settle() {
    for (let i=0; i<210; i++) Matter.Engine.update(this.engine, 1000/60);
    for (const {body} of this.entries.values()) Matter.Sleeping.set(body, true);
  }

  advance(delta) {
    if (!Array.from(this.entries).some(([uid, entry]) => uid !== this.held && !entry.body.isSleeping)) return false;
    const step = 1000/60;
    if (this.reducedMotion.matches) {
      // Advance offscreen to the resting pose before painting.
      this.settle();
    } else {
      this.elapsed += Math.min(delta, 66);
      while (this.elapsed >= step) {
        Matter.Engine.update(this.engine, step);
        this.elapsed -= step;
      }
    }
    this.paint();
    return true;
  }

  paint() {
    for (const {body, button, ox, oy} of this.entries.values()) {
      button.style.transform = 'translate('+(body.position.x-ox)+'px,'+(body.position.y-oy)+'px) rotate('+body.angle+'rad)';
    }
  }
}
