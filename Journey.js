import React, { useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Button, ink, mono, s } from "./ui";
import { JourneyMap, BattleScene } from "./JourneyArt";
import {
  encounters,
  heroes,
  rpgRanking,
} from "./supabase/functions/_shared/rpg.mjs";

const skills = {
  Aragorn: ["Mãos de cura", "2 de dano e 1 de cura para um aliado ferido."],
  Legolas: ["Flecha certeira", "3 de dano."],
  Gandalf: ["Luz do cajado", "2 de dano e 1 de cura para o grupo."],
  Gimli: ["Golpe de ferro", "2 de dano e 2 de cura para Gimli."],
};
const serif = Platform.select({
  ios: "Georgia",
  android: "serif",
  default: "Georgia, serif",
});
const styles = StyleSheet.create({
  sheet: {
    backgroundColor: "#f5efdb",
    borderWidth: 1,
    borderColor: "#b0a683",
    padding: 14,
    gap: 10,
  },
  title: { fontFamily: serif, fontSize: 27, color: ink, fontWeight: "bold" },
  caption: { color: "#525542", fontSize: 14 },
  label: {
    fontFamily: mono,
    fontSize: 11,
    color: "#535840",
    fontWeight: "bold",
  },
  choice: {
    borderWidth: 1,
    borderColor: "#988e6b",
    backgroundColor: "#fffdf4",
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 3,
  },
  choiceTitle: { fontSize: 16, fontWeight: "bold", color: ink },
  active: { backgroundColor: "#e0e9c5", borderColor: "#3d593a" },
  clock: {
    fontFamily: mono,
    color: ink,
    fontWeight: "bold",
    fontVariant: ["tabular-nums"],
  },
  track: { height: 5, backgroundColor: "#d8d2be" },
});
function duration(ms) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
function RunClock({ start, end }) {
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    if (!start || end) return;
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [start, end]);
  return start ? (
    <Text accessibilityLabel="Tempo da run" style={styles.clock}>
      {duration((end ?? now) - start)}
    </Text>
  ) : null;
}
function Choice({
  title,
  detail,
  onPress,
  selected = false,
  disabled = false,
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={detail ? title + ". " + detail : title}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choice,
        selected && styles.active,
        { opacity: pressed ? 0.75 : disabled && !selected ? 0.65 : 1 },
      ]}
    >
      <Text style={styles.choiceTitle}>{title}</Text>
      {!!detail && <Text style={styles.caption}>{detail}</Text>}
    </Pressable>
  );
}
function Life({ name, value, max, enemy = false }) {
  const hp = Math.max(0, value ?? 0);
  return (
    <View style={{ gap: 4 }}>
      <View style={s.spread}>
        <Text style={styles.caption}>{name}</Text>
        <Text style={styles.label}>
          {hp}/{max} PV
        </Text>
      </View>
      <View style={styles.track}>
        <View
          style={{
            height: "100%",
            width: Math.min(100, max ? (100 * hp) / max : 0) + "%",
            backgroundColor: enemy ? "#985034" : "#53744b",
          }}
        />
      </View>
    </View>
  );
}
export function JourneyRanking({ rooms }) {
  const [size, filter] = useState(0);
  const runs = rpgRanking(rooms, size || undefined);
  return (
    <View style={styles.sheet}>
      <Text style={styles.title}>Runs da jornada</Text>
      <Text style={styles.caption}>
        Do início da batalha à queda de Sauron, em ordem de tempo.
      </Text>
      <View style={s.row}>
        {[0, 1, 2, 3, 4].map((n) => (
          <Button
            key={n}
            label={n ? n + " jogadores" : "Todos os grupos"}
            active={size === n}
            onPress={() => filter(n)}
          >
            {n || "Todos"}
          </Button>
        ))}
      </View>
      {runs.length ? (
        runs.map((run, i) => (
          <View style={s.spread} key={run.id}>
            <Text style={[s.body, { flex: 1 }]}>
              {i + 1}. {run.players.join(" + ")}
            </Text>
            <Text style={styles.clock}>{duration(run.durationMs)}</Text>
          </View>
        ))
      ) : (
        <Text style={styles.caption}>
          A primeira vitória {size ? "desta formação " : ""}abre o ranking.
        </Text>
      )}
    </View>
  );
}
export default function Journey({ r, user, play, back }) {
  const [pending, setPending] = useState(false),
    lock = useRef(false);
  const [map, setMap] = useState(false);
  const inLobby = r.stage === "Espera",
    finished = r.stage === "Encerrada";
  const index = Math.min(encounters.length - 1, Math.max(0, r.encounter ?? 0));
  const foe = encounters[index],
    roles = r.roles ?? {},
    hero = roles[user],
    isMember = r.players.includes(user);
  const mine = r.activePlayer === user && !finished;
  async function send(action) {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    try {
      await play(action);
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  return (
    <>
      <View style={s.spread}>
        <Button onPress={back}>Todas as salas</Button>
        <RunClock start={r.startedAt} end={r.finishedAt} />
      </View>
      {inLobby ? (
        <View style={styles.sheet}>
          <Text style={styles.title}>Jornada a Mordor</Text>
          <JourneyMap stageIndex={0} />
          <Text style={styles.caption}>
            {encounters.length} encontros até Sauron. Forme um grupo de 1 a 4
            jogadores e escolha seu herói.
          </Text>
          {heroes.map((name) => {
            const owner = r.players.find((n) => roles[n] === name);
            return (
              <Choice
                key={name}
                title={name}
                detail={
                  (owner
                    ? owner === user
                      ? "Seu herói"
                      : "Com " + owner
                    : "Disponível") +
                  " · " +
                  skills[name][0] +
                  ". " +
                  skills[name][1]
                }
                selected={owner === user}
                disabled={!isMember || !!owner || pending}
                onPress={() => send({ op: "hero", hero: name })}
              />
            );
          })}
          <Text style={styles.caption}>
            {r.players.join(" · ")} ({r.players.length}/4)
          </Text>
          {!isMember && r.players.length < 4 && (
            <Choice
              title="Entrar na jornada"
              disabled={pending}
              onPress={() => send({ op: "join" })}
            />
          )}
          {!isMember && r.players.length === 4 && (
            <Text style={styles.caption}>Grupo completo.</Text>
          )}
          {isMember && r.host === user && (
            <Choice
              title="Iniciar run"
              detail={
                r.players.every((n) => roles[n])
                  ? "O cronômetro começa agora."
                  : "Cada jogador precisa escolher um herói."
              }
              disabled={pending || !r.players.every((n) => roles[n])}
              onPress={() => send({ op: "start" })}
            />
          )}
          {isMember && r.host !== user && !!hero && (
            <Text style={styles.caption}>Aguardando {r.host} iniciar.</Text>
          )}
        </View>
      ) : (
        <>
          <View style={styles.sheet}>
            <View style={s.spread}>
              <Text style={styles.label}>
                ENCONTRO {index + 1}/{encounters.length}
              </Text>
              <Button onPress={() => setMap(!map)}>
                {map ? "Fechar mapa" : "Ver mapa"}
              </Button>
            </View>
            <Text style={styles.title}>{foe.name}</Text>
            <Text style={styles.caption}>
              {foe.region} · {foe.theme}
            </Text>
            {map && <JourneyMap stageIndex={index} />}
            <BattleScene
              stageIndex={index}
              enemy={foe}
              activeHero={finished ? null : roles[r.activePlayer]}
              heroes={r.players.map((n) => ({ name: roles[n], hp: r.hp?.[n] }))}
            />
            <Life name={foe.name} value={r.enemyHp} max={r.enemyMaxHp} enemy />
            {r.players.map((n) => (
              <Life
                key={n}
                name={roles[n] + " · " + n}
                value={r.hp?.[n]}
                max={r.maxHp}
              />
            ))}
          </View>
          {finished ? (
            <View style={styles.sheet}>
              <Text style={styles.title}>
                {r.result === "Vitória" ? "Sauron caiu" : "Fim da jornada"}
              </Text>
              <Text style={s.body}>
                {r.players.join(" + ")} · {r.result}
              </Text>
              <JourneyRanking rooms={[r]} />
            </View>
          ) : (
            <View style={styles.sheet}>
              <Text style={styles.label}>
                VEZ DE {r.activePlayer?.toUpperCase()} · {roles[r.activePlayer]}
              </Text>
              {mine && !r.action && (
                <>
                  <Text style={styles.title}>Escolha sua ação</Text>
                  <Text style={styles.caption}>
                    Responda ao quiz para executar a ação. Um erro permite o
                    contra-ataque.
                  </Text>
                  <Choice
                    title="Atacar"
                    detail="2 de dano ao acertar."
                    disabled={pending}
                    onPress={() =>
                      send({ op: "act", action: "attack", turn: r.turn })
                    }
                  />
                  <Choice
                    title="Defender"
                    detail="1 de dano e 1 de cura ao acertar. Perda de 1 PV ao errar."
                    disabled={pending}
                    onPress={() =>
                      send({ op: "act", action: "guard", turn: r.turn })
                    }
                  />
                  <Choice
                    title={skills[hero][0]}
                    detail={
                      skills[hero][1] +
                      (r.skillUsed?.[user]
                        ? " Já usada neste encontro."
                        : " Uma vez por encontro.")
                    }
                    disabled={pending || !!r.skillUsed?.[user]}
                    onPress={() =>
                      send({ op: "act", action: "skill", turn: r.turn })
                    }
                  />
                </>
              )}
              {mine && r.action && r.question && (
                <>
                  <Text style={styles.title}>{r.question.text}</Text>
                  {r.question.choices.map((label, i) => (
                    <Choice
                      key={i}
                      title={label}
                      disabled={pending}
                      onPress={() =>
                        send({ op: "answer", turn: r.turn, choice: i })
                      }
                    />
                  ))}
                </>
              )}
              {!mine && (
                <Text style={s.body}>
                  {r.activePlayer} está{" "}
                  {r.action ? "respondendo à pergunta" : "escolhendo uma ação"}.
                </Text>
              )}
            </View>
          )}
          {!!r.log?.length && (
            <View style={styles.sheet}>
              <Text style={styles.label}>DIÁRIO DE BATALHA</Text>
              {r.log.slice(-3).map((entry, i) => (
                <Text key={i} style={styles.caption}>
                  {entry}
                </Text>
              ))}
            </View>
          )}
        </>
      )}
    </>
  );
}
