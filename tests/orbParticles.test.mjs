import test from 'node:test';
import assert from 'node:assert/strict';
import {createOrbParticles} from '../src/orbParticles.js';

const SIGNAL = {time: 2.3, energy: 0.5, bass: 0.4, mids: 0.6, highs: 0.3};

test('produces one particle per requested count, deterministically', () => {
  const first = createOrbParticles({...SIGNAL, count: 200});
  const second = createOrbParticles({...SIGNAL, count: 200});
  assert.equal(first.length, 200);
  assert.deepEqual(first, second);
});

test('keeps particles within the canvas and within valid color/opacity ranges', () => {
  const size = 420;
  const particles = createOrbParticles({...SIGNAL, size, count: 150});
  for (const particle of particles) {
    assert.ok(particle.x >= -size && particle.x <= size * 2);
    assert.ok(particle.y >= -size && particle.y <= size * 2);
    assert.ok(particle.radius > 0);
    assert.ok(particle.opacity >= 0 && particle.opacity <= 1);
    assert.match(particle.color, /^rgb\(\d{1,3}, \d{1,3}, \d{1,3}\)$/);
  }
});

test('rotates the sphere over time', () => {
  const early = createOrbParticles({...SIGNAL, time: 0, count: 50});
  const later = createOrbParticles({...SIGNAL, time: 5, count: 50});
  const changed = early.some((particle, index) => particle.x !== later[index].x || particle.y !== later[index].y);
  assert.ok(changed);
});

test('colors particles with the chosen palette', () => {
  const red = createOrbParticles({...SIGNAL, count: 80, palette: ['#ff0000', '#ff0000']});
  assert.ok(red.every((particle) => particle.color === 'rgb(255, 0, 0)'));
});

test('reacts to energy by growing the sphere', () => {
  const spread = (particles) => Math.max(...particles.map((p) => Math.hypot(p.x - 210, p.y - 210)));
  const quiet = createOrbParticles({...SIGNAL, energy: 0, bass: 0, mids: 0, highs: 0, count: 300});
  const loud = createOrbParticles({...SIGNAL, energy: 1, bass: 0, mids: 0, highs: 0, count: 300});
  assert.ok(spread(loud) > spread(quiet) * 1.15);
});
