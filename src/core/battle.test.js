import { describe, it, expect } from 'vitest';
import { createBattle, step, drainEvents, isStunned, runToEnd, selectTarget, furyMult, requestUltimate, stun, unitById } from './battle.js';
import { heroSkills } from './skills.js';
import { balance, hero, fake, starterTeam } from './testUtils.js';

const DT = balance.timing.step;

function enemiesOf(level = 1) {
  return [
    { hero: hero('tungtung'), level, slot: 0, hpMult: 0.5, atkMult: 0.5, defMult: 0.5 },
    { hero: hero('bombardiro'), level, slot: 2, hpMult: 0.5, atkMult: 0.5, defMult: 0.5 },
  ];
}

function simulate(seed) {
  const b = createBattle({ players: starterTeam(), enemies: enemiesOf(), seed, balance });
  const log = [];
  while (!b.result && b.time < 300) {
    step(b, DT);
    for (const e of drainEvents(b)) log.push(`${b.time.toFixed(3)}:${e.type}:${e.uid ?? ''}:${e.amount ?? ''}`);
  }
  return { result: b.result, time: b.time, log };
}

describe('batalha', () => {
  it('mesma seed → mesmo resultado, quadro a quadro', () => {
    const a = simulate(1234);
    const b = simulate(1234);
    expect(a.result).toBeTruthy();
    expect(a.log).toEqual(b.log);
    expect(a.time).toBe(b.time);
  });

  it('seeds diferentes → lutas diferentes', () => {
    expect(simulate(1).log).not.toEqual(simulate(2).log);
  });

  it('time forte vence time fraco', () => {
    const b = createBattle({ players: starterTeam(30), enemies: enemiesOf(1), seed: 5, balance });
    expect(runToEnd(b)).toBe('win');
  });

  it('assassino mira a linha de trás; corpo a corpo mira a frente', () => {
    const b = createBattle({
      players: [
        { hero: fake('Assassin'), level: 1, slot: 0 },
        { hero: fake('Melee'), level: 1, slot: 1 },
      ],
      enemies: [
        { hero: fake('Tank', 'Comum', 'front'), level: 1, slot: 0 },
        { hero: fake('Caster', 'Comum', 'back'), level: 1, slot: 3 },
      ],
      seed: 1,
      balance,
    });
    const [assassin, melee, front, back] = b.units;
    expect(selectTarget(b, assassin)).toBe(back);
    expect(selectTarget(b, melee)).toBe(front);
    back.alive = false;
    expect(selectTarget(b, assassin)).toBe(front);
  });

  it('provocação do tanque atrai os alvos', () => {
    const b = createBattle({
      players: [{ hero: fake('Assassin'), level: 1, slot: 0 }],
      enemies: [
        { hero: fake('Tank', 'Comum', 't'), level: 1, slot: 1 },
        { hero: fake('Caster', 'Comum', 'c'), level: 1, slot: 2 },
      ],
      seed: 1,
      balance,
    });
    const [assassin, tank] = b.units;
    tank.tauntUntil = b.time + 2;
    expect(selectTarget(b, assassin)).toBe(tank);
    b.time += 3;
    expect(selectTarget(b, assassin).cls).toBe('Caster');
  });

  it('suporte cura o aliado com menos vida', () => {
    const b = createBattle({
      players: [
        { hero: fake('Support'), level: 1, slot: 2 },
        { hero: fake('Tank'), level: 1, slot: 0 },
        { hero: fake('Melee'), level: 1, slot: 1 },
      ],
      enemies: [{ hero: fake('Tank', 'Comum', 'e'), level: 1, slot: 0, atkMult: 0 }],
      seed: 3,
      balance,
    });
    const [support, tank, melee] = b.units;
    tank.hp = tank.maxHp * 0.6;
    melee.hp = melee.maxHp * 0.3;
    const before = melee.hp;
    support.gauge = 1;
    let healed = null;
    for (let i = 0; i < 120 && !healed; i++) {
      step(b, DT);
      healed = drainEvents(b).find((e) => e.type === 'heal');
    }
    expect(healed?.uid).toBe(melee.uid);
    expect(melee.hp).toBeGreaterThan(before);
  });

  it('ultimate automática com energia cheia causa 3× e zera a energia', () => {
    const b = createBattle({
      players: [{ hero: fake('Melee'), level: 1, slot: 0, energy: 100 }],
      enemies: [{ hero: fake('Tank', 'Comum', 'e'), level: 1, slot: 0, hpMult: 50, atkMult: 0 }],
      seed: 9,
      balance,
    });
    const me = b.units[0];
    me.gauge = 1;
    const events = [];
    for (let i = 0; i < 120; i++) {
      step(b, DT);
      events.push(...drainEvents(b));
    }
    expect(events.some((e) => e.type === 'ult' && e.uid === me.uid)).toBe(true);
    expect(events.find((e) => e.type === 'damage' && e.src === me.uid)?.kind).toBe('ult');
    expect(me.energy).toBeLessThan(100);
  });

  it('com a ultimate automática desligada, só usa quando pedida', () => {
    const b = createBattle({
      players: [{ hero: fake('Ranged'), level: 1, slot: 2, energy: 100 }],
      enemies: [{ hero: fake('Tank', 'Comum', 'e'), level: 1, slot: 0, hpMult: 50, atkMult: 0 }],
      seed: 9,
      balance,
      autoUlt: false,
    });
    const me = b.units[0];
    const ults = () => {
      const ev = [];
      for (let i = 0; i < 300; i++) {
        step(b, DT);
        ev.push(...drainEvents(b));
      }
      return ev.filter((e) => e.type === 'ult');
    };
    expect(ults()).toHaveLength(0);
    me.energy = 100;
    expect(requestUltimate(b, me.uid)).toBe(true);
    expect(ults()).toHaveLength(1);
    expect(unitById(b, me.uid).energy).toBeLessThan(100);
  });

  it('suporte: ultimate dá escudo ao time', () => {
    const b = createBattle({
      players: [
        { hero: fake('Support'), level: 1, slot: 2, energy: 100 },
        { hero: fake('Tank'), level: 1, slot: 0 },
      ],
      enemies: [{ hero: fake('Tank', 'Comum', 'e'), level: 1, slot: 0, atkMult: 0 }],
      seed: 2,
      balance,
    });
    b.units[0].gauge = 1;
    for (let i = 0; i < 60; i++) step(b, DT);
    expect(b.units[1].shield).toBeGreaterThan(0);
  });
});

describe('atordoamento', () => {
  const duel = (a, e, cfg = balance) =>
    createBattle({
      players: [{ level: 1, slot: 2, atkMult: 0.01, hpMult: 50, ...a }],
      enemies: [{ level: 1, slot: 0, atkMult: 0.01, hpMult: 50, ...e }],
      seed: 4,
      balance: cfg,
    });
  const run = (b, seconds) => {
    const ev = [];
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      step(b, DT);
      ev.push(...drainEvents(b).map((e) => ({ ...e, time: b.time })));
    }
    return ev;
  };

  it('Espressona atordoa às vezes com o ataque básico; a imunidade separa um do outro', () => {
    const b = duel({ hero: hero('espressona09') }, { hero: fake('Tank') });
    const ev = run(b, 120);
    const stuns = ev.filter((e) => e.type === 'stun');
    const hits = ev.filter((e) => e.type === 'damage' && e.uid === b.units[1].uid && e.kind === 'hit');
    expect(stuns.length).toBeGreaterThan(3);
    expect(stuns.length).toBeLessThan(hits.length / 2);
    expect(stuns.every((e) => e.uid === b.units[1].uid)).toBe(true);
    const gap = balance.stun.heroes.espressona09.duration + balance.stun.immunity;
    for (let i = 1; i < stuns.length; i++) expect(stuns[i].time - stuns[i - 1].time).toBeGreaterThanOrEqual(gap - 1e-6);
  });

  it('quem não tem a passiva nunca atordoa', () => {
    const b = duel({ hero: hero('la17') }, { hero: fake('Tank') });
    expect(run(b, 60).some((e) => e.type === 'stun')).toBe(false);
  });

  it('atordoado não age nem carrega a barra, e volta ao normal depois', () => {
    const b = duel({ hero: fake('Tank') }, { hero: fake('Ranged') });
    const foe = b.units[1];
    const gauge = foe.gauge;
    expect(stun(b, foe, 1.5)).toBe(true);
    expect(run(b, 1.4).some((e) => e.type === 'damage' && e.src === foe.uid)).toBe(false);
    expect(isStunned(b, foe)).toBe(true);
    expect(foe.gauge).toBe(gauge);
    expect(stun(b, foe, 1.5)).toBe(false);
    expect(run(b, 4).some((e) => e.type === 'damage' && e.src === foe.uid)).toBe(true);
  });

  it('perde o ataque básico em curso, mas a ultimate já lançada não é interrompida', () => {
    const b = duel({ hero: fake('Tank') }, { hero: fake('Melee') });
    const foe = b.units[1];
    foe.state = 'attacking';
    foe.action = 'attack';
    expect(stun(b, foe, 1)).toBe(true);
    expect([foe.state, foe.action]).toEqual(['returning', null]);
    const me = b.units[0];
    me.state = 'casting';
    expect(stun(b, me, 1)).toBe(false);
  });

  it('quem corria para a ultimate espera e a solta depois', () => {
    const b = duel({ hero: fake('Tank') }, { hero: fake('Melee'), energy: 100 });
    const foe = b.units[1];
    foe.gauge = 1;
    step(b, DT);
    expect(foe.state).toBe('moving');
    const x = foe.x;
    stun(b, foe, 1);
    expect(run(b, 0.9).some((e) => e.type === 'ult')).toBe(false);
    expect(foe.x).toBe(x);
    expect(run(b, 1.5).some((e) => e.type === 'ult' && e.uid === foe.uid)).toBe(true);
  });

  it('lutador e chefe correndo um para o outro se acertam, sem fugir da tela', () => {
    for (let d = 60; d <= 130; d += 5) {
      const b = duel({ hero: fake('Bruiser') }, { hero: fake('Bruiser'), isBoss: true, scale: 1.5 });
      const [u, foe] = b.units;
      Object.assign(u, { state: 'moving', action: 'attack', targetUid: foe.uid, x: 600, y: 450 });
      Object.assign(foe, { state: 'moving', action: 'attack', targetUid: u.uid, x: 600 + d, y: 450 });
      const hits = run(b, 1).filter((e) => e.type === 'damage').map((e) => e.src);
      expect(hits).toContain(u.uid);
      expect(hits).toContain(foe.uid);
    }
  });

  it('fúria: dano normal até 60 s; depois cresce e uma luta de curandeiros acaba', () => {
    const b = duel({ hero: fake('Support') }, { hero: fake('Support') });
    b.time = balance.combat.furyAfter;
    expect(furyMult(b)).toBe(1);
    b.time += balance.combat.furyEvery;
    expect(furyMult(b)).toBe(2);
    for (let seed = 1; seed <= 30; seed++) {
      const team = [0, 1, 2].map((slot) => ({ hero: fake(slot ? 'Support' : 'Tank'), level: 5, slot }));
      const long = createBattle({ players: team, enemies: team, seed, balance });
      expect(runToEnd(long, 400)).toBeTruthy();
    }
  });

  it('chefe fica atordoado pela metade do tempo', () => {
    const b = duel({ hero: fake('Tank') }, { hero: fake('Tank'), isBoss: true });
    stun(b, b.units[1], 1.5);
    expect(b.units[1].stunUntil - b.time).toBeCloseTo(0.75);
  });

  it('o texto da passiva bate com os números do balance', () => {
    for (const [id, { chance, duration }] of Object.entries(balance.stun.heroes)) {
      const { desc } = heroSkills(id).passive;
      expect(desc).toContain(`${Math.round(chance * 100)}%`);
      expect(desc).toContain(`${String(duration).replace('.', ',')} s`);
    }
  });
});
