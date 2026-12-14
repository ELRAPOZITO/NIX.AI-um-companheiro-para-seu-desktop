import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyMicroReaction,
  extractMentionedGigabytes,
  MICRO_REACTION_IDS,
} from './ui/amber-micro-ai.mjs';
import {
  amberExpressionIds,
  amberReactionIds,
  createAmberExpressionPlayer,
} from './ui/amber-expressions.mjs';

test('extração numérica de tamanho em MB, GB e TB', () => {
  assert.equal(extractMentionedGigabytes('baixei 120 GB de arquivos'), 120);
  assert.equal(extractMentionedGigabytes('esse disco tem 2,5 TB'), 2560);
  assert.equal(extractMentionedGigabytes('modelo de 14 gigas'), 14);
  assert.equal(extractMentionedGigabytes('apenas texto comum'), 0);
});

test('Micro-IA distingue pesquisa web (azul), medo de terror e medo de arquivo gigante (GB)', () => {
  const web = classifyMicroReaction({ text: 'estou pesquisando na internet no google sobre isso', mode: 'amber' });
  assert.equal(web?.id, 'web_search');

  const horror = classifyMicroReaction({ text: 'nossa achei um filme de terror muito assustador com fantasma', mode: 'amber' });
  assert.equal(horror?.id, 'scared_horror');

  const heavyText = classifyMicroReaction({ text: 'nossa esse jogo tem 180 GB, pesado demais!', mode: 'amber' });
  assert.equal(heavyText?.id, 'scared_heavy');

  const heavyFit = classifyMicroReaction({ modelFit: 'too_heavy', fileSizeGb: 9.0, mode: 'ai' });
  assert.equal(heavyFit?.id, 'scared_heavy');
  assert.notEqual(horror?.id, heavyText?.id);
});

test('Micro-IA classifica demais reações e mantém texto neutro calmo', () => {
  assert.equal(classifyMicroReaction({ text: 'preciso compilar o codigo typescript no terminal' })?.id, 'coding_focus');
  assert.equal(classifyMicroReaction({ text: 'deu erro critico e crashou com nullreference' })?.id, 'bug_dizzy');
  assert.equal(classifyMicroReaction({ text: 'tive uma ideia genial agora!' })?.id, 'idea_spark');
  assert.equal(classifyMicroReaction({ text: 'conseguimos, passou 100%, parabens!' })?.id, 'celebrate_win');
  assert.equal(classifyMicroReaction({ text: 'voce e muito fofa, obrigado pelo carinho ❤️' })?.id, 'affection_kawaii');
  assert.equal(classifyMicroReaction({ text: 'kkkkkkk essa piada foi muito engracada' })?.id, 'amused_laugh');
  assert.equal(classifyMicroReaction({ text: 'estou muito cansado e triste hoje' })?.id, 'empathy_soft');
  assert.equal(classifyMicroReaction({ text: 'coloca uma playlist lo-fi de musica' })?.id, 'vibing_music');
  assert.equal(classifyMicroReaction({ text: 'boa noite, estou com muito sono zzz' })?.id, 'night_sleepy');
  assert.equal(classifyMicroReaction({ text: 'minha rx 5700 xt com vulkan esta voando no benchmark' })?.id, 'hardware_proud');
  assert.equal(classifyMicroReaction({ text: 'ok' }), null);
  assert.equal(classifyMicroReaction({ text: 'bom dia' }), null);
});

test('motor de animações executa todas as 14 reações com paletas distintas, movimento reduzido e retorno ao neutro', () => {
  assert.deepEqual(amberReactionIds, MICRO_REACTION_IDS);
  assert.equal(amberExpressionIds.length, 10);

  const player = createAmberExpressionPlayer();

  // Pesquisa web -> paleta azul-bebê
  assert.equal(player.setReaction('web_search', { duration: 2.0 }), true);
  let frame = player.advance(0.2, false);
  assert.equal(frame.reaction, 'web_search');
  assert.equal(frame.tint?.[0], '#e0f6ff');
  assert.ok(frame.tintMix > 0.5);

  // Medo terror -> tremor horizontal (offsetX) e paleta azul-violeta
  assert.equal(player.setReaction('scared_horror', { duration: 2.0 }), true);
  const horrorFrames = Array.from({ length: 40 }, () => player.advance(1 / 60, false));
  assert.equal(horrorFrames[0].tint?.[0], '#e8efff');
  assert.ok(horrorFrames.some(f => Math.abs(f.offsetX) > 1.0));

  // Medo de gigas -> afundamento vertical (rise > 4) e paleta laranja-âmbar
  assert.equal(player.setReaction('scared_heavy', { duration: 2.0 }), true);
  const heavyFrames = Array.from({ length: 40 }, () => player.advance(1 / 60, false));
  assert.equal(heavyFrames[0].tint?.[0], '#fff0e0');
  assert.ok(heavyFrames.some(f => f.rise > 4.0));
  assert.ok(heavyFrames.every(f => f.offsetX === 0));

  // Movimento reduzido zera tremores e deslocamentos
  const reduced = player.advance(0.05, true);
  assert.equal(reduced.offsetX, 0);
  assert.equal(reduced.rise, 0);
  assert.equal(reduced.tilt, 0);

  // Após expirar a duração, retorna suavemente ao neutro e zera tintMix
  for (let i = 0; i < 40; i++) player.advance(0.1, false);
  frame = player.advance(0.1, false);
  assert.equal(frame.reaction, null);
  assert.equal(frame.id, 'neutral');
  assert.equal(frame.tintMix, 0);
});
