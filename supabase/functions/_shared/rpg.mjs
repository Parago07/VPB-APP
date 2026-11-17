import { drawQuestion } from "./rpgQuestions.mjs";

export const heroes = ["Aragorn", "Legolas", "Gandalf", "Gimli"];
const route = [
  [
    "Eriador",
    [
      "Lobo selvagem",
      "Salteador de Bri",
      "Criatura tumular",
      "Cavaleiro Negro",
    ],
  ],
  [
    "Montanhas Sombrias",
    ["Goblin batedor", "Warg", "Troll das cavernas", "Balrog"],
  ],
  [
    "Isengard",
    ["Orc de Isengard", "Cavaleiro de warg", "Besteiro uruk-hai", "Lurtz"],
  ],
  [
    "Gondor",
    ["Corsário de Umbar", "Guerreiro haradrim", "Mûmak", "Rei Bruxo de Angmar"],
  ],
  ["Mordor", ["Orc de Cirith Ungol", "Laracna", "Olog-hai", "Sauron"]],
];
const themes = [
  "Geografia",
  "Cinema e Séries",
  "Música",
  "Futebol",
  "Conhecimento Geral",
];
export const encounters = route.flatMap(([region, names], regionIndex) =>
  names.map((name, i) => ({
    name,
    region,
    theme: themes[(regionIndex * 4 + i) % themes.length],
  })),
);
const maxHp = 6;
export function createRpg(host, id) {
  return {
    id,
    kind: "Jornada",
    host,
    players: [host],
    stage: "Espera",
    roles: {},
    hp: {},
    maxHp,
    encounter: 0,
    enemyHp: 0,
    enemyMaxHp: 0,
    activePlayer: null,
    turn: 0,
    action: null,
    skillUsed: {},
    startedAt: null,
    finishedAt: null,
    result: null,
    log: [],
    usedIds: [],
    pending: null,
  };
}
function enemyHealth(encounter) {
  if (encounter === encounters.length - 1) return 8;
  return (encounter + 1) % 4 === 0 ? 5 : 2 + Math.floor(encounter / 8);
}
function nextPlayer(r) {
  const activeIndex = r.players.indexOf(r.activePlayer);
  for (let offset = 1; offset <= r.players.length; offset++) {
    const candidate = r.players[(activeIndex + offset) % r.players.length];
    if (r.hp[candidate] > 0) return candidate;
  }
  return null;
}
function heal(r, user, amount) {
  if (r.hp[user] > 0) r.hp[user] = Math.min(maxHp, r.hp[user] + amount);
}
function skillHit(r, user) {
  switch (r.roles[user]) {
    case "Legolas":
      return 3;
    case "Gimli":
      heal(r, user, 2);
      break;
    case "Gandalf":
      for (const ally of r.players) heal(r, ally, 1);
      break;
    case "Aragorn": {
      const living = r.players.filter((n) => r.hp[n] > 0);
      const ally = living.reduce((lowest, n) =>
        r.hp[n] < r.hp[lowest] ? n : lowest,
      );
      heal(r, ally, 1);
      break;
    }
  }
  return 2;
}
function log(r, text) {
  r.log = [...r.log.slice(-5), text];
}
function finish(r, result, now) {
  return {
    ...r,
    stage: "Encerrada",
    activePlayer: null,
    finishedAt: now,
    result,
  };
}
function respond(room, user, choice, now) {
  const question = room.pending;
  if (
    !question ||
    !Number.isInteger(choice) ||
    choice < 0 ||
    choice >= question.choices.length
  )
    throw Error("Escolha uma das respostas.");
  const r = {
    ...room,
    hp: { ...room.hp },
    pending: null,
    action: null,
    turn: room.turn + 1,
  };
  const enemy = encounters[r.encounter].name;
  if (choice === question.correct) {
    let damage = 2;
    if (room.action === "skill") damage = skillHit(r, user);
    if (room.action === "guard") {
      damage = 1;
      heal(r, user, 1);
    }
    r.enemyHp = Math.max(0, r.enemyHp - damage);
    log(
      r,
      r.roles[user] +
        " acertou e causou " +
        damage +
        " de dano a " +
        enemy +
        ".",
    );
  } else {
    const damage = room.action === "guard" ? 1 : 2;
    r.hp[user] = Math.max(0, r.hp[user] - damage);
    log(
      r,
      enemy + " contra-atacou. " + r.roles[user] + " perdeu " + damage + " PV.",
    );
  }
  if (!r.enemyHp) {
    log(r, enemy + " foi derrotado.");
    if (r.encounter === encounters.length - 1) return finish(r, "Vitória", now);
    r.encounter++;
    r.enemyMaxHp = r.enemyHp = enemyHealth(r.encounter);
    r.skillUsed = {};
    if (r.encounter % 4 === 0) {
      for (const ally of r.players) r.hp[ally] = maxHp;
      log(
        r,
        "Acampamento em " +
          encounters[r.encounter].region +
          ". O grupo recuperou os PV.",
      );
    }
  }
  r.activePlayer = nextPlayer(r);
  return r.activePlayer ? r : finish(r, "Derrota", now);
}

export function playRpg(room, user, a, now = Date.now()) {
  if (a.op === "join") {
    if (room.players.includes(user)) return room;
    if (room.stage !== "Espera" || room.players.length >= 4)
      throw Error("A companhia já está completa ou em viagem.");
    return { ...room, players: [...room.players, user] };
  }
  if (!room.players.includes(user)) throw Error("Entre na companhia primeiro.");
  if (a.op === "hero") {
    if (room.stage !== "Espera" || !heroes.includes(a.hero))
      throw Error("Escolha um herói disponível antes da partida.");
    if (room.players.some((p) => p !== user && room.roles[p] === a.hero))
      throw Error("Outro jogador já escolheu esse herói.");
    return { ...room, roles: { ...room.roles, [user]: a.hero } };
  }
  if (a.op === "start") {
    if (
      room.host !== user ||
      room.stage !== "Espera" ||
      room.players.some((n) => !room.roles[n])
    )
      throw Error("O anfitrião pode iniciar quando todos escolherem um herói.");
    return {
      ...room,
      stage: "Jogando",
      hp: Object.fromEntries(room.players.map((n) => [n, maxHp])),
      enemyHp: enemyHealth(0),
      enemyMaxHp: enemyHealth(0),
      turn: 1,
      activePlayer: room.players[0],
      startedAt: now,
    };
  }
  if (
    room.stage !== "Jogando" ||
    room.activePlayer !== user ||
    room.turn !== a.turn
  )
    throw Error("Aguarde o seu turno atual.");
  if (a.op === "act") {
    if (room.pending || !["attack", "guard", "skill"].includes(a.action))
      throw Error("Escolha uma ação disponível.");
    if (a.action === "skill" && room.skillUsed[user])
      throw Error("Habilidade já usada neste encontro.");
    const question = drawQuestion(
      encounters[room.encounter].theme,
      room.usedIds,
    );
    return {
      ...room,
      action: a.action,
      pending: question,
      usedIds: [...room.usedIds, question.id],
      skillUsed:
        a.action === "skill"
          ? { ...room.skillUsed, [user]: true }
          : room.skillUsed,
    };
  }
  if (a.op === "answer") return respond(room, user, a.choice, now);
  throw Error("Ação desconhecida.");
}

export function rpgView(room, user) {
  const { pending, usedIds, ...publicRoom } = room;
  const view = { ...publicRoom, question: null };
  if (pending && room.activePlayer === user) {
    const { id, text, choices } = pending;
    view.question = { id, text, choices };
  }
  return view;
}
export function rpgRanking(rooms, size) {
  return rooms
    .filter(
      (r) =>
        r.kind === "Jornada" &&
        r.result === "Vitória" &&
        r.stage === "Encerrada" &&
        (!size || r.players.length === size),
    )
    .map(({ id, players, roles, startedAt, finishedAt }) => ({
      id,
      players,
      roles,
      finishedAt,
      durationMs: finishedAt - startedAt,
    }))
    .sort(
      (a, b) =>
        a.durationMs - b.durationMs ||
        a.finishedAt - b.finishedAt ||
        a.id.localeCompare(b.id),
    );
}
