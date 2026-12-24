import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateCatalog, effectiveStatus, recordVote, transitionPoll, persist, restore, results, STORAGE_KEY } from '../src/model.js';
import { cropGeometry } from '../src/cropper.js';

const example = JSON.parse(await readFile(new URL('../data/encuestas.json', import.meta.url), 'utf8'));
const seed = () => ({ ...validateCatalog(structuredClone(example)), votes: {} });

test('un voto por encuesta: incrementa una sola opción y rechaza duplicados', () => {
  const original = seed(), poll = original.polls[0];
  const next = recordVote(original, poll.id, poll.options[0].id);
  assert.equal(next.polls[0].options[0].votes, 1);
  assert.equal(original.polls[0].options[0].votes, 0);
  assert.throws(() => recordVote(next, poll.id, poll.options[1].id), /Ya has votado/);
  assert.throws(() => recordVote(original, poll.id, 'inexistente'), /opción válida/);
});

test('las fechas límite cierran las encuestas e impiden votar o reabrir sin actualizar fecha', () => {
  const state = seed(), poll = state.polls[0];
  poll.deadline = '2020-01-01T00:00:00Z';
  assert.equal(effectiveStatus(poll), 'closed');
  assert.throws(() => recordVote(state, poll.id, poll.options[0].id), /no está abierta/);
  assert.throws(() => transitionPoll(poll, 'open'), /fecha límite/);
  assert.equal(transitionPoll(poll, 'publish').status, 'published');
});

test('el ciclo exige cerrar antes de publicar y solo entonces devuelve resultados', () => {
  let poll = seed().polls[0];
  assert.equal(results(poll), null);
  assert.throws(() => transitionPoll(poll, 'publish'), /Cierra la encuesta/);
  poll = transitionPoll(poll, 'close');
  assert.equal(results(poll), null);
  poll = transitionPoll(poll, 'publish');
  assert.equal(results(poll).length, 3);
  assert.equal(results(poll)[0].percent, 0);
  assert.throws(() => transitionPoll(poll, 'open'), /no se puede abrir/);
});

test('resultados ordenados y porcentajes calculados sin NaN', () => {
  const poll = seed().polls.find(p => p.status === 'published');
  const rows = results(poll);
  assert.equal(rows[0].votes, 28);
  assert.ok(Math.abs(rows.reduce((sum, row) => sum + row.percent, 0) - 100) < .0001);
});

test('importación rechaza ids repetidos, estados extraños, votos negativos y URLs de imágenes remotas', () => {
  for (const mutate of [
    data => data.polls.push(data.polls[0]),
    data => { data.polls[0].status = '__proto__'; },
    data => { data.polls[0].options[0].votes = -1; },
    data => { data.polls[0].options[0].image = 'https://example.com/imagen.jpg'; },
    data => { data.polls[0].options[1].id = data.polls[0].options[0].id; },
    data => { data.polls[0].options[0].text = ''; data.polls[0].options[0].image = null; },
  ]) { const data = structuredClone(example); mutate(data); assert.throws(() => validateCatalog(data)); }
});

test('persistencia conserva votos; los fallos de cuota se notifican sin confirmar cambios', () => {
  const memory = new Map();
  const storage = { getItem: key => memory.get(key) || null, setItem: (key, value) => memory.set(key, value) };
  const initial = seed();
  const state = recordVote(initial, initial.polls[0].id, initial.polls[0].options[1].id);
  persist(storage, state);
  assert.deepEqual(restore(storage, validateCatalog(example)), state);
  const broken = { setItem() { throw new Error('QuotaExceededError'); } };
  assert.throws(() => persist(broken, state), /No se pudo guardar/);
  memory.set(STORAGE_KEY, '{broken');
  assert.throws(() => restore(storage, validateCatalog(example)));
});

test('el recorte centrado cubre 1:1 sin bandas en horizontales y verticales', () => {
  for (const [width, height] of [[1200, 600], [500, 1500], [100, 100]]) {
    const frame = 300;
    for (const zoom of [1, 2, 4]) {
      const crop = cropGeometry(width, height, frame, zoom, 99999, -99999);
      const left = (frame - width * crop.scale) / 2 + crop.x;
      const top = (frame - height * crop.scale) / 2 + crop.y;
      assert.ok(left <= 0 && top <= 0);
      assert.ok(left + width * crop.scale >= frame);
      assert.ok(top + height * crop.scale >= frame);
    }
  }
});

test('recupera los votos, imágenes propias y secciones de la primera edición', () => {
  const old = recordVote(seed(), 'momento-del-ano', 'clip');
  old.revision = 'edicion-inicial-1';
  old.polls[0].category = 'Momentos';
  old.polls[0].options[0].image = null;
  old.polls[0].options[1].image = 'data:image/webp;base64,AA==';
  const updated = restore({getItem: () => JSON.stringify(old)}, validateCatalog(example));
  assert.equal(updated.polls[0].category, 'Contenido');
  assert.equal(updated.polls[0].options[0].image, example.polls[0].options[0].image);
  assert.equal(updated.polls[0].options[1].image, old.polls[0].options[1].image);
  assert.equal(updated.votes['momento-del-ano'], 'clip');
  assert.equal(updated.polls[0].options[0].votes, 1);
});
