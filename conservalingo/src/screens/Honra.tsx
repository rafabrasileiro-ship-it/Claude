import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../components/Text';
import { colors, fonts, radius, space, fs } from '../theme';
import { Btn, Card, FitText, H1, P, ProgressBar } from '../components/ui';
import { useStore } from '../store';
import { DEMOTE_LAST, GUARD_COST_GOLD, LEAGUE_SIZE, MAX_GUARDS, MILESTONES, PROMOTE_TOP, TIERS, VAULT_TALENTS, activeStreak, claimVault, missionById, missionsAllDone, standings, tierName, vaultAvailable, weekProgress, dayKey } from '../engine/game';
import Bento from '../components/Bento';
import Calendar from '../components/Calendar';
import ReminderCard from '../components/Reminder';
import Portrait from '../art/Portrait';
import { avatarOf } from '../art/looks';
import { curriculum } from '../engine/content';
import { LEVELS, currentLevel, levelDone } from '../engine/levels';
import Diploma from './Diploma';
import { ANCHORS } from '../engine/pnl';
import { fx } from '../engine/fx';
import { leaveField } from '../components/useTyping';

export default function Honra({ onOpenCast }: { onOpenCast: () => void }) {
  const { profile, updateProfile } = useStore();
  const [editing, setEditing] = useState(false);
  const [custom, setCustom] = useState('');
  const [diploma, setDiploma] = useState<number | null>(null);
  const rows = standings(profile, weekProgress());
  const me = rows.find((r) => r.me)!;
  const [whole, setWhole] = useState(false);
  const shown = whole ? rows : rows.filter((r) => r.pos <= 3 || Math.abs(r.pos - me.pos) <= 1);   // o pódio e quem está perto de você
  const era = currentLevel(profile).era;
  const eras = curriculum.eras.map((e) => { const all = LEVELS.filter((l) => l.era === e.era); return { e, total: all.length, done: all.filter((l) => levelDone(profile, l.id)).length, now: e.era === era }; });
  const tier = profile.league.tier;
  const last = profile.league.last;
  const best = Math.max(profile.bestStreak ?? 0, activeStreak(profile));
  const nextMs = MILESTONES.find((m) => best < m.days);

  const claim = (id: string) => {
    const m = missionById(id);
    fx('combo');
    updateProfile((p) => ({ ...p, talents: p.talents + m.reward, daily: { ...p.daily, claimed: [...p.daily.claimed, id] } }));
  };

  return (
    <ScrollView contentContainerStyle={s.pad}>
      {diploma && <Diploma era={diploma} profile={profile} onClose={() => setDiploma(null)} />}
      <Pressable onPress={onOpenCast} style={s.card} accessibilityRole="button" accessibilityLabel="Retratos, trajes e personagens">
        <Portrait who={avatarOf(profile)} size={78} outfit={profile.outfit} mood="happy" ring={colors.gold} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.cardN} numberOfLines={1}>{profile.name}</Text>
          <Text style={s.cardS}>{TIERS[tier].icon} {tierName(tier, profile.sex)} · {profile.xp} XP</Text>
          <Text style={s.cardL}>Retratos e trajes ›</Text>
        </View>
      </Pressable>

      <H1>Constância</H1>
      <Card style={{ gap: 10 }}>
        <Text style={s.mTitle}>🧭 {activeStreak(profile)} dia{activeStreak(profile) === 1 ? '' : 's'} seguido{activeStreak(profile) === 1 ? '' : 's'}</Text>
        {best > 0 && <Text style={s.small}>Seu recorde: {best} dia{best === 1 ? '' : 's'}</Text>}
        <Calendar days={profile.days ?? {}} goal={profile.goal ?? 2} />
        <Text style={s.small}>Verde-claro: estudou. Verde-escuro: cumpriu a meta do dia.</Text>
      </Card>
      <ReminderCard />
      <H1>Missões de Hoje</H1>
      {profile.daily.picked.length === 0 && <P style={{ color: colors.muted }}>As missões aparecem ao abrir o app a cada dia.</P>}
      {profile.daily.picked.map((id) => {
        const m = missionById(id);
        const v = Math.min(m.goal, profile.daily.c[m.counter] ?? 0);
        const done = v >= m.goal; const claimed = profile.daily.claimed.includes(id);
        return (
          <Card key={id} style={{ gap: 6 }}>
            <Text style={s.mTitle}>{done ? '✔ ' : '⚡ '}{m.title}</Text>
            <ProgressBar value={v / m.goal} color={done ? colors.olive : colors.gold} height={12} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={s.small}>{v}/{m.goal} · recompensa 🪙 {m.reward}</Text>
              {done && !claimed && <View style={{ width: 150 }}><Btn kind="gold" title="Resgatar" onPress={() => claim(id)} /></View>}
              {claimed && <Text style={[s.small, { color: colors.olive }]}>Resgatada ✔</Text>}
            </View>
          </Card>
        );
      })}

      <Card style={[{ gap: 6, alignItems: 'center' }, vaultAvailable(profile) ? { borderColor: colors.gold, borderWidth: 2, backgroundColor: colors.goldSoft } : null]}>
        <Bento mood={vaultAvailable(profile) ? 'celebracao' : profile.vault === dayKey() ? 'orgulhoso' : 'pensativo'} size={72} />
        <Text style={s.mTitle}>🔐 Cofre Diário do Tio Bento</Text>
        {profile.vault === dayKey() ? <P style={{ textAlign: 'center', color: colors.olive }}>Aberto hoje ✔ Volte amanhã para um novo cofre.</P>
          : missionsAllDone(profile) ? <Btn kind="gold" title={`Abrir: +${VAULT_TALENTS} 🪙 e escudos restaurados`} onPress={() => { fx('level'); updateProfile((p) => claimVault(p)); }} />
          : <P style={{ textAlign: 'center', color: colors.muted }}>Conclua as 3 missões de hoje para abrir o cofre: +{VAULT_TALENTS} 🪙 e todos os Escudos de Atenção restaurados.</P>}
      </Card>

      <H1>Diplomas</H1>
      {eras.filter((x) => x.done > 0 || x.now).map(({ e, done, total }) => {
        const full = done === total;
        return (
          <Card key={e.era} style={[{ gap: 8 }, full ? { borderColor: colors.gold, backgroundColor: colors.goldSoft } : null]}>
            <Text style={s.mTitle}>{full ? '🎓' : '📜'} Era {['I', 'II', 'III', 'IV', 'V'][e.era - 1]} · {e.title}</Text>
            {full ? <Btn kind="gold" title="Ver o diploma" onPress={() => { fx('level'); setDiploma(e.era); }} />
              : <><ProgressBar value={done / total} color={colors.gold} height={12} /><Text style={s.small}>{done} de {total} níveis · patamar {e.cefr}</Text></>}
          </Card>
        );
      })}
      {eras.some((x) => !x.done && !x.now) && <Text style={s.small}>Cada Era concluída vira um diploma. As próximas aparecem aqui quando você chegar a elas.</Text>}

      <Card style={{ backgroundColor: colors.navy, gap: 6 }}>
        <Text style={s.kickerGold}>MINHA FRASE-ÂNCORA</Text>
        <Text style={s.anchor}>⚓ {profile.anchor || 'Ainda não escolhida'}</Text>
        {editing ? (
          <>
            {ANCHORS.map((a) => <Btn key={a} kind="ghost" title={a} onPress={() => { updateProfile((p) => ({ ...p, anchor: a })); leaveField(() => setEditing(false)); }} />)}
            <TextInput value={custom} onChangeText={setCustom} placeholder="Escreva a sua" style={s.input} maxLength={60} />
            <Btn kind="gold" title="Salvar" disabled={!custom.trim()} onPress={() => { updateProfile((p) => ({ ...p, anchor: custom.trim() })); leaveField(() => { setCustom(''); setEditing(false); }); }} />
          </>
        ) : <Pressable onPress={() => setEditing(true)}><Text style={{ color: '#B8C4D8', fontFamily: fonts.sansMedium }}>Alterar frase</Text></Pressable>}
      </Card>

      <H1>Talentos de Ouro</H1>
      <Card style={{ gap: 8 }}>
        <P>🥇 Você tem <Text style={{ fontFamily: fonts.sansBold }}>{profile.gold ?? 0}</Text> Talento{(profile.gold ?? 0) === 1 ? '' : 's'} de Ouro. Eles são conquistados nos Checkpoints de Honra (1 por nível, +1 se for sem erros).</P>
        <P>⚜️ Escudos de Guarda: <Text style={{ fontFamily: fonts.sansBold }}>{profile.guards ?? 0}/{MAX_GUARDS}</Text>. Cada um protege a sua ofensiva em um dia sem estudo.</P>
        <Btn kind="gold" title={`Comprar Escudo de Guarda (${GUARD_COST_GOLD} 🥇)`} disabled={(profile.gold ?? 0) < GUARD_COST_GOLD || (profile.guards ?? 0) >= MAX_GUARDS}
          onPress={() => { fx('combo'); updateProfile((p) => ((p.gold ?? 0) >= GUARD_COST_GOLD && (p.guards ?? 0) < MAX_GUARDS ? { ...p, gold: p.gold - GUARD_COST_GOLD, guards: (p.guards ?? 0) + 1 } : p)); }} />
      </Card>

      <H1>Liga Semanal · {TIERS[tier].icon} {tierName(tier, profile.sex)}</H1>
      {last && <P style={{ color: last.to > last.from ? colors.olive : last.to < last.from ? colors.crimson : colors.muted }}>
        Semana passada: {last.pos}º lugar → {last.to > last.from ? `promovido a ${tierName(last.to, profile.sex)}` : last.to < last.from ? `rebaixado para ${tierName(last.to, profile.sex)}` : 'você permaneceu na patente'}.
      </P>}
      <P style={{ color: colors.muted }}>Os {PROMOTE_TOP} primeiros sobem de patente e os {DEMOTE_LAST} últimos descem, ao virar a semana. Você está em {me.pos}º com {me.xp} XP.</P>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {shown.map((r, i) => (
          <React.Fragment key={r.name + r.pos}>
          {i > 0 && r.pos > shown[i - 1].pos + 1 && <Text style={s.gap}>…</Text>}
          <View style={[s.row, r.me && { backgroundColor: colors.goldSoft }]}>
            <Text style={[s.pos, r.pos <= PROMOTE_TOP && { color: colors.olive }, r.pos > LEAGUE_SIZE - DEMOTE_LAST && { color: colors.crimson }]}>{r.pos <= PROMOTE_TOP ? '▲' : r.pos > LEAGUE_SIZE - DEMOTE_LAST ? '▼' : '•'} {r.pos}</Text>
            <Text style={[s.name, r.me && { fontFamily: fonts.sansBold }]} numberOfLines={2}>{r.name}{r.me ? ' (você)' : ''}</Text>
            <Text style={s.xp}>{r.xp} XP</Text>
          </View>
          </React.Fragment>
        ))}
      </Card>
      <Btn kind="ghost" title={whole ? 'Mostrar menos' : `Ver os ${LEAGUE_SIZE} da liga`} onPress={() => setWhole(!whole)} />
      <Text style={s.small}>Liga local: os 29 competidores são simulados, pois o app ainda não tem servidor de ranking.</Text>

      <H1>Mural de Honra</H1>
      <P style={{ color: colors.muted }}>Maior ofensiva: 🧭 {best} dias{nextMs ? ` · próximo marco: ${nextMs.days} dias` : ''}</P>
      <View style={s.mural}>
        {MILESTONES.map((m) => {
          const ok = best >= m.days;
          return (
            <View key={m.days} style={[s.medal, !ok && { opacity: 0.35 }]}>
              <Text style={{ fontSize: fs(34) }}>{ok ? m.icon : '🔒'}</Text>
              <Text style={s.medalT}>{m.days} dias</Text>
              <FitText text={m.title} size={fs(12)} style={s.small} />
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  pad: { padding: space.md, gap: space.md, paddingBottom: 80 },
  card: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.navy, borderRadius: 22, padding: space.md, borderBottomWidth: 6, borderBottomColor: '#0F2142' },
  cardN: { color: '#fff', fontFamily: fonts.serif, fontSize: fs(20) },
  cardS: { color: '#D5DEEC', fontFamily: fonts.sansMedium, fontSize: fs(13) },
  cardL: { color: colors.gold, fontFamily: fonts.sansBold, fontSize: fs(12), marginTop: 4 },
  kickerGold: { color: colors.gold, fontFamily: fonts.sansBold, letterSpacing: 1, fontSize: fs(12) },
  anchor: { color: '#fff', fontFamily: fonts.serif, fontSize: fs(18) },
  input: { backgroundColor: '#fff', borderRadius: radius.md, padding: space.md, fontFamily: fonts.sansMedium, fontSize: fs(16) },
  mTitle: { fontFamily: fonts.sansBold, fontSize: fs(15), color: colors.navy },
  small: { fontFamily: fonts.sans, fontSize: fs(12), color: colors.muted },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: space.md, borderBottomWidth: 1, borderBottomColor: colors.line },
  gap: { textAlign: 'center', color: colors.muted, fontFamily: fonts.sansBold, fontSize: fs(14), paddingVertical: 2, borderBottomWidth: 1, borderBottomColor: colors.line },
  pos: { width: 62, fontFamily: fonts.sansBold, fontSize: fs(14), color: colors.muted },
  name: { flex: 1, fontFamily: fonts.sansMedium, fontSize: fs(15), color: colors.ink },
  xp: { fontFamily: fonts.sansBold, fontSize: fs(14), color: colors.navy },
  mural: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  medal: { width: '48%', alignItems: 'center', padding: space.md, backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, gap: 2 },
  medalT: { fontFamily: fonts.sansBold, fontSize: fs(15), color: colors.navy },
});
