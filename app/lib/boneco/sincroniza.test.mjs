// Teste das regras de lib/boneco/sincroniza.ts (sem dependência: o Node 22.18+ lê o .ts direto).
// Rodar na pasta app/:  pnpm test   (ou  node --test lib/boneco/sincroniza.test.mjs). Roda na CI.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  comAparelho,
  decide,
  instante,
  maisRecente,
  mesmoLook,
  mesmoNaConta,
  paraConta,
  SO_NO_APARELHO,
} from './sincroniza.ts';

const T1 = '2026-12-15T12:00:00.000000+00:00';
const T2 = '2026-12-15T13:00:00.000000+00:00';
const T3 = '2026-12-15T14:00:00.000000+00:00';
const T4 = '2026-12-15T15:00:00.000000+00:00';

const local = (estado, base, em = T1) => ({ em, estado, base });
/** a linha da conta: recebida em `updatedAt`, salva (no aparelho de lá) em `savedAt` */
const conta = (updatedAt, savedAt = updatedAt) => ({ updatedAt, savedAt });

test('instante lê o formato do Postgres', () => {
  assert.equal(instante('2026-12-15T12:00:00.123456+00:00'), Date.parse('2026-12-15T12:00:00.123Z'));
  assert.equal(instante('2026-12-15 12:00:00.5+00'), Date.parse('2026-12-15T12:00:00.500Z'));
  assert.equal(instante('2026-12-15T09:00:00-03'), Date.parse('2026-12-15T12:00:00Z'));
  assert.equal(instante('2026-12-15T12:00:00.000Z'), Date.parse('2026-12-15T12:00:00Z'));
  assert.equal(instante('lixo'), 0);
  assert.equal(instante(null), 0);
});

test('maisRecente nunca anda pra trás', () => {
  assert.equal(maisRecente(null, T1), T1);
  assert.equal(maisRecente(T2, T1), T2);
  assert.equal(maisRecente(T1, T2), T2);
});

test('mesmoLook ignora a ordem das chaves', () => {
  const a = { v: 3, cabeca: { pele: 'p2', cabelo: 'c1' }, corpo: { cima: 'x', de: 'm' } };
  const b = { corpo: { de: 'm', cima: 'x' }, v: 3, cabeca: { cabelo: 'c1', pele: 'p2' } };
  assert.equal(mesmoLook(a, b), true);
  assert.equal(mesmoLook(a, { ...b, v: 2 }), false);
  assert.equal(mesmoLook(a, { ...b, corpo: { de: 'm', cima: 'y' } }), false);
});

test('as escolhas de inclusão ficam só no aparelho', () => {
  assert.deepEqual(Object.keys(SO_NO_APARELHO.corpo).sort(), ['bracoD', 'bracoE', 'pernaD', 'pernaE']);
  const aqui = { v: 3, cabeca: { pele: 'tom-2' }, corpo: { de: 'bia', bracoD: 'robotico', pernaE: 'protese', bracoE: 'sem' } };
  const naConta = paraConta(aqui);
  // a conta recebe o neutro, e o look daqui não muda
  assert.deepEqual(naConta, { v: 3, cabeca: { pele: 'tom-2' }, corpo: { de: 'bia', bracoD: 'sem', pernaE: 'sem', bracoE: 'sem' } });
  assert.equal(aqui.corpo.bracoD, 'robotico');
  // nunca acrescenta campo (pernaD não estava)
  assert.equal('pernaD' in naConta.corpo, false);
  // o que vem da conta recebe de volta o que este aparelho tinha
  const daConta = { v: 3, cabeca: { pele: 'tom-5' }, corpo: { de: 'caio', bracoD: 'sem', bracoE: 'sem', pernaD: 'sem', pernaE: 'sem' } };
  assert.deepEqual(comAparelho(daConta, aqui).corpo, { de: 'caio', bracoD: 'robotico', bracoE: 'sem', pernaD: 'sem', pernaE: 'protese' });
  // celular novo: fica o neutro da conta
  assert.deepEqual(comAparelho(daConta, null), daConta);
  // o mesmo boneco na conta, mesmo com a inclusão diferente
  assert.equal(mesmoNaConta(aqui, naConta), true);
  assert.equal(mesmoLook(aqui, naConta), false);
  assert.equal(mesmoNaConta(aqui, { ...naConta, cabeca: { pele: 'tom-3' } }), false);
  // o que não é look passa sem mudar
  assert.equal(paraConta(null), null);
  assert.equal(paraConta('x'), 'x');
});

test('sem nada nas duas pontas: nada', () => {
  assert.equal(decide(null, null, false), 'nada');
});

test('celular novo (nada aqui, a conta tem): usa o da conta', () => {
  assert.equal(decide(null, conta(T1), false), 'usaServidor');
});

test('a conta não tem: envia só o que está pendente', () => {
  assert.equal(decide(local('pendente', T1), null, false), 'envia');
  // registro de antes da conta guardar boneco (lido como pendente, base null)
  assert.equal(decide(local('pendente', null), null, false), 'envia');
  // já sincronizado e a conta diz que não tem: leitura velha do cache, não regrava sozinho
  assert.equal(decide(local('sincronizado', T1), null, false), 'nada');
  assert.equal(decide(local('recusado', null), null, false), 'nada');
});

test('em dia com a conta: nada', () => {
  assert.equal(decide(local('sincronizado', T1), conta(T1), false), 'nada');
  // leitura velha do cache (a conta já respondeu T2 ao Salvar daqui)
  assert.equal(decide(local('sincronizado', T2), conta(T1), false), 'nada');
});

test('outro aparelho salvou depois: usa o da conta', () => {
  assert.equal(decide(local('sincronizado', T1), conta(T2), false), 'usaServidor');
  assert.equal(decide(local('recusado', T1), conta(T2), false), 'usaServidor');
  // recusado pelo Premium (base apagada): volta pro que a conta aceitou
  assert.equal(decide(local('recusado', null, T4), conta(T1), false), 'usaServidor');
});

test('pendente e a conta não mudou desde a última conversa: envia', () => {
  assert.equal(decide(local('pendente', T1, T2), conta(T1), false), 'envia');
});

test('recusado não insiste', () => {
  assert.equal(decide(local('recusado', T1, T2), conta(T1), false), 'nada');
});

test('as duas pontas mudaram: vale o Salvar mais recente', () => {
  // salvou aqui sem internet às T3; outro aparelho salvou às T2
  assert.equal(decide(local('pendente', T1, T3), conta(T2), false), 'envia');
  // salvou aqui às T2 (sem internet); outro aparelho salvou depois, às T3
  assert.equal(decide(local('pendente', T1, T2), conta(T3), false), 'usaServidor');
  // registro antigo do aparelho (base null) e a conta tem um Salvar mais novo
  assert.equal(decide(local('pendente', null, T1), conta(T2), false), 'usaServidor');
  assert.equal(decide(local('pendente', null, T3), conta(T2), false), 'envia');
});

test('as duas pontas mudaram: quem decide é a hora do Salvar, não a hora em que a conta recebeu', () => {
  // o outro aparelho salvou às T1 e só conseguiu mandar às T4; este salvou às T3 e manda agora:
  // o daqui é o mais novo, mesmo a conta tendo recebido o outro depois
  assert.equal(decide(local('pendente', null, T3), conta(T4, T1), false), 'envia');
  // e ao contrário: o da conta foi salvo às T3 (recebido às T4), o daqui às T2
  assert.equal(decide(local('pendente', null, T2), conta(T4, T3), false), 'usaServidor');
});

test('mesmo look nas duas pontas: confirma (a foto fica)', () => {
  // o Salvar chegou na conta, mas a resposta se perdeu
  assert.equal(decide(local('pendente', T1, T2), conta(T3), true), 'confirma');
  assert.equal(decide(local('recusado', null), conta(T1), true), 'confirma');
  assert.equal(decide(local('sincronizado', T1), conta(T2), true), 'confirma');
  // já anotado
  assert.equal(decide(local('sincronizado', T2), conta(T2), true), 'nada');
  assert.equal(decide(local('sincronizado', T3), conta(T2), true), 'nada');
});
