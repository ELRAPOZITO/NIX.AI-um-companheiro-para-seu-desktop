import assert from 'node:assert/strict';
import test from 'node:test';
import { amberExpressionIds, createAmberExpressionPlayer } from './ui/amber-expressions.mjs';

test('o V2 inicia neutro e preserva as dez expressões da referência', () => {
  const player = createAmberExpressionPlayer();
  const neutral = player.advance(0, true);
  assert.equal(neutral.id, 'neutral');
  assert.equal(neutral.l.h, 101);
  assert.equal(neutral.r.h, 101);
  assert.deepEqual(neutral.mouth, { x: 217, y: 159, w: 27, h: 5, tip: 0 });
  assert.equal(neutral.hand, 0);
  assert.deepEqual(amberExpressionIds, [
    'original', 'neutral', 'happy', 'wink', 'shy', 'surprised', 'thinking', 'sleepy', 'talking', 'laughing',
  ]);
  for (const id of amberExpressionIds) {
    assert.equal(player.setExpression(id), true);
    assert.equal(player.advance(0, true).id, id);
  }
  assert.equal(player.setExpression('toString'), false);
  assert.equal(player.advance(0, true).id, 'laughing');
});

test('uma prévia volta ao neutro, mas o estado selecionado por uma função futura permanece', () => {
  const player = createAmberExpressionPlayer();
  assert.equal(player.setExpression('wink', { preview: true }), true);
  assert.equal(player.advance(.1, true).r.h, 19);
  for (let i = 0; i < 30; i++) player.advance(.1, false);
  assert.equal(player.advance(0, false).id, 'neutral');
  player.setExpression('thinking');
  for (let i = 0; i < 40; i++) player.advance(.1, false);
  assert.equal(player.advance(0, false).id, 'thinking');
});

test('a sequência neutra respira e pisca e respeita o movimento reduzido', () => {
  const player = createAmberExpressionPlayer();
  const frames = Array.from({ length: 300 }, () => player.advance(1 / 60, false));
  assert.ok(frames.some(frame => frame.rise > .5));
  assert.ok(frames.some(frame => frame.blink < .2));
  const reduced = player.advance(.1, true);
  assert.equal(reduced.blink, 1);
  assert.equal(reduced.rise, 0);
});

test('a piscada solicitada em NIX AI mantém a pose neutra do V2', () => {
  const player = createAmberExpressionPlayer();
  player.blinkNow();
  assert.equal(player.advance(.095, false).blink, 1 - .92);
  assert.equal(player.advance(.1, false).id, 'neutral');
  assert.equal(player.advance(.1, true).blink, 1);
});
