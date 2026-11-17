import test from "node:test";
import assert from "node:assert/strict";
import {
  createRpg,
  playRpg,
  rpgView,
  rpgRanking,
  heroes,
  encounters,
} from "./supabase/functions/_shared/rpg.mjs";
import { createRoom, play } from "./supabase/functions/_shared/games.mjs";
import { roomView } from "./supabase/functions/_shared/impostor.mjs";

function company(count = 1) {
  let r = createRpg("Kcaio", "run");
  const names = ["Kcaio", "Neto", "Zé", "Batata"];
  for (const n of names.slice(1, count)) r = playRpg(r, n, { op: "join" });
  r.players.forEach((n, i) => {
    r = playRpg(r, n, { op: "hero", hero: heroes[i] });
  });
  return playRpg(r, "Kcaio", { op: "start" }, 1000);
}
function correct(r, action = "attack", now = 2000) {
  const player = r.activePlayer;
  r = playRpg(r, player, { op: "act", action, turn: r.turn }, now);
  return playRpg(
    r,
    player,
    { op: "answer", choice: r.pending.correct, turn: r.turn },
    now,
  );
}
function wrong(r, action = "attack") {
  const player = r.activePlayer;
  r = playRpg(r, player, { op: "act", action, turn: r.turn });
  return playRpg(r, player, {
    op: "answer",
    choice: (r.pending.correct + 1) % r.pending.choices.length,
    turn: r.turn,
  });
}
test("Entrada normal limita a quatro, permite solo e impede heróis duplicados", () => {
  let r = createRoom("Jornada", "Kcaio", "id");
  assert.throws(() => play(r, "Kcaio", { op: "start" }));
  r = play(r, "Kcaio", { op: "hero", hero: "Gandalf" });
  r = play(r, "Neto", { op: "join" });
  assert.throws(() => play(r, "Neto", { op: "hero", hero: "Gandalf" }));
  r = play(r, "Zé", { op: "join" });
  r = play(r, "Batata", { op: "join" });
  assert.throws(() => play(r, "Fred", { op: "join" }));
  const solo = company();
  assert.equal(solo.stage, "Jogando");
  assert.equal(solo.players.length, 1);
});
test("Ação antes do quiz, resposta privativa e proteção contra turnos antigos", () => {
  let r = company(2);
  assert.throws(() =>
    playRpg(r, "Kcaio", { op: "answer", turn: r.turn, choice: 0 }),
  );
  assert.throws(() =>
    playRpg(r, "Neto", { op: "act", turn: r.turn, action: "attack" }),
  );
  r = playRpg(r, "Kcaio", { op: "act", turn: r.turn, action: "attack" });
  assert.throws(() =>
    playRpg(r, "Kcaio", { op: "act", turn: r.turn, action: "guard" }),
  );
  assert.equal(roomView(r, "Kcaio").question.correct, undefined);
  assert.equal(roomView(r, "Kcaio").pending, undefined);
  assert.equal(roomView(r, "Neto").question, null);
  assert.equal(roomView(r, "Fred").question, null);
  const oldTurn = r.turn;
  r = playRpg(r, "Kcaio", {
    op: "answer",
    turn: r.turn,
    choice: r.pending.correct,
  });
  assert.equal(r.activePlayer, "Neto");
  assert.throws(() =>
    playRpg(r, "Kcaio", { op: "answer", turn: oldTurn, choice: 0 }),
  );
});
test("Erros ferem, proteção reduz dano e derrota termina o cronômetro", () => {
  let r = company();
  r = wrong(r, "guard");
  assert.equal(r.hp.Kcaio, 5);
  r = wrong(r);
  assert.equal(r.hp.Kcaio, 3);
  r = wrong(r);
  assert.equal(r.hp.Kcaio, 1);
  r = wrong(r);
  assert.equal(r.result, "Derrota");
  assert.equal(r.activePlayer, null);
  assert.equal(rpgRanking([r]).length, 0);
});
test("Habilidade uma vez por encontro e aliados nocauteados perdem o turno", () => {
  let r = company(2);
  r = { ...r, enemyHp: 8, enemyMaxHp: 8 };
  r = correct(r, "skill");
  assert.equal(r.skillUsed.Kcaio, true);
  r = correct(r);
  assert.equal(r.activePlayer, "Kcaio");
  assert.throws(() =>
    playRpg(r, "Kcaio", { op: "act", action: "skill", turn: r.turn }),
  );
  r = { ...r, hp: { Kcaio: 2, Neto: 6 } };
  r = wrong(r);
  assert.equal(r.hp.Kcaio, 0);
  assert.equal(r.activePlayer, "Neto");
  r = correct(r);
  assert.equal(r.activePlayer, "Neto");
});
test("20 inimigos, descanso nas regiões e ranking por tamanho da companhia", () => {
  assert.equal(encounters.length, 20);
  assert.equal(encounters[19].name, "Sauron");
  let r = company(4),
    clock = 1000;
  while (r.stage === "Jogando") {
    r = correct(r, "attack", (clock += 1000));
    assert.ok(clock < 150000);
  }
  assert.equal(r.result, "Vitória");
  assert.equal(r.encounter, 19);
  assert.equal(rpgView(r, "Kcaio").pending, undefined);
  const rank = rpgRanking([r], 4);
  assert.equal(rank.length, 1);
  assert.equal(rank[0].durationMs, clock - 1000);
  assert.equal(rpgRanking([r], 1).length, 0);
});
