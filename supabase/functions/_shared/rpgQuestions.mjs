import bank from "../../../questions_seed.json" with { type: "json" };

// The general-knowledge seed mixes languages. Use its Portuguese prompts for the campaign.
const portugueseOpening = /^(Qual|Quais|Em que|Em qual|Que |Quem|Quando|Onde|Como|Quant|A cidade)/;
const pools = new Map();
for (const row of bank) {
  if (row.category === "Conhecimento Geral" && !portugueseOpening.test(row.question)) continue;
  if (!pools.has(row.category)) pools.set(row.category, []);
  pools.get(row.category).push(row);
}

export function drawQuestion(theme, usedIds = []) {
  const pool = pools.get(theme);
  if (!pool?.length) throw Error("Tema sem perguntas disponíveis.");
  const used = new Set(usedIds);
  const fresh = pool.filter(row => !used.has(row.id));
  const eligible = fresh.length ? fresh : pool;
  const row = eligible[Math.floor(Math.random() * eligible.length)];
  const choices = [row.correct_answer, ...row.incorrect_answers];
  for (let i = choices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }
  return { id: row.id, text: row.question, choices, correct: choices.indexOf(row.correct_answer) };
}
