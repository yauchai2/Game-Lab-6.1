// Run the tray with its shipped physics engine. Rendering is checked separately in the browser.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Matter = require('../vendor/matter-0.20.0.min.js');

const code = ['rules.js', 'reserve.js'].map(file =>
  fs.readFileSync(path.join(__dirname, '..', file), 'utf8')
).join('\n');
const ReserveTray = vm.runInNewContext(code + '\nReserveTray', {
  Matter, ResizeObserver: class { observe() {} }, matchMedia: () => ({matches:false})
});
function makeTray() {
  const area = {
    clientWidth: 68, clientHeight: 190, append() {},
    getBoundingClientRect() { return {left:0, top:0, width:this.clientWidth}; }
  };
  const tray = new ReserveTray(area, () => ({
    style:{setProperty() {}}, classList:{add() {}, remove() {}}, remove() {}
  }));
  tray.sync([]);
  return tray;
}
const slash = {uid:1, id:'slash', x:null, y:null, rot:0};
const fire = {uid:2, id:'fire', x:null, y:null, rot:0};

test('Pieces fall, collide with one another and lose support when the lower rune is picked up', () => {
  const tray = makeTray();
  tray.sync([slash]);
  const lower = tray.entries.get(1).body;
  const start = lower.position.y;
  tray.advance(50);
  assert.ok(lower.position.y > start);
  tray.settle();
  let contact = false;
  Matter.Events.on(tray.engine,'collisionStart',({pairs}) => {
    if (pairs.some(p => !p.bodyA.isStatic && !p.bodyB.isStatic)) contact = true;
  });
  tray.sync([slash,fire]);
  tray.toss(2, lower.position.x, 22, 0, 0);
  tray.settle();
  const upper = tray.entries.get(2).body;
  assert.ok(contact);
  assert.ok(upper.bounds.max.y < tray.height - 8);
  const stackedAt = upper.position.y;
  tray.pickUp(1);
  tray.settle();
  assert.ok(upper.position.y > stackedAt + 4);
  tray.release();
  tray.sync([fire]);
  assert.equal(tray.entries.size,1);
  assert.equal(tray.engine.world.bodies.filter(b => !b.isStatic).length,1);
});

test('A resize restores a reachable pile and tossing never changes combat grid orientation', () => {
  const tray = makeTray();
  tray.sync([slash,fire]);
  tray.toss(2, 999, -60, 7, -5);
  assert.ok(tray.entries.get(2).body.velocity.x > 0);
  tray.element.clientWidth = 52;
  tray.element.clientHeight = 140;
  tray.sync([slash,fire]);
  for (const {body} of tray.entries.values()) {
    assert.ok(body.isSleeping);
    assert.ok(body.bounds.min.x >= -1 && body.bounds.max.x <= tray.width + 1);
    assert.ok(body.bounds.min.y >= -1 && body.bounds.max.y <= tray.height + 1);
  }
  assert.deepEqual([fire.x,fire.y,fire.rot], [null,null,0]);
});

test('A compact tray fits ten loose pieces and releases any one of them', () => {
  const tray = makeTray();
  tray.element.clientWidth = 48;
  tray.element.clientHeight = 130;
  const items = Array.from({length:10}, (_, n) => ({...fire,uid:n+1,rot:n%4}));
  tray.sync(items);
  assert.equal(tray.entries.size,10);
  for (const {body} of tray.entries.values()) {
    assert.ok(body.bounds.min.x >= -1 && body.bounds.max.x <= tray.width + 1);
    assert.ok(body.bounds.min.y >= -1 && body.bounds.max.y <= tray.height + 1);
  }
  tray.pickUp(6);
  assert.equal(tray.engine.world.bodies.filter(body => !body.isStatic).length,9);
  tray.release();
  assert.equal(tray.engine.world.bodies.filter(body => !body.isStatic).length,10);
});
