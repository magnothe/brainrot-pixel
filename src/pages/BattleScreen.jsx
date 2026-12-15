// Tela principal: Modo Infinito rodando no canvas + HUD da seção 7.1 + save local.
import { funds } from '../core/wallet.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import balance from '../core/data/balance.json';
import { createInfiniteRun, drainRunEvents, isBossWave, setRunAutoUlt, setRunMaxWave, setRunTeam, stepRun, summonWave } from '../core/infinite.js';
import story from '../core/data/story.json';
import {
  STAGES_PER_CHAPTER, advanceTutorial, chapterById, chapterCycle, completeStage, createStoryRun, dialogFor, featureChapter,
  featureUnlocked, infiniteMaxWave, infinitePool, isStageUnlocked, markDialogSeen, stepStoryRun,
} from '../core/story.js';
import { requestUltimate } from '../core/battle.js';
import { findHero } from '../core/roster.js';
import { activeTeamSpecs, accrueIdle, applyReward, collectIdle, recordWave, xpToNext } from '../core/save.js';
import { deleteGame, flushGame, loadGame, saveGame } from '../storage/index.js';
import { createBackground } from '../render/background.js';
import { BattleRenderer } from '../render/battleRenderer.js';
import { setVisual, visual } from '../render/visual.js';
import { VISUAL_KEYS, VISUAL_PRESETS, presetOf, visualOf } from '../core/visual.js';
import { formatNumber, t } from '../i18n/index.js';
import { Button, CurrencyChip } from '../ui/kit.jsx';
import { HeroCard } from '../ui/HeroCard.jsx';
import { PixelIcon } from '../ui/PixelIcon.jsx';
import { Modal, Toasts } from '../ui/Modal.jsx';
import { HeroesScreen } from '../ui/heroes/HeroesScreen.jsx';
import { AccountBadge, EmptySlot, IdleChest, MenuRail, PizzaBoxButton } from '../ui/hud.jsx';
import { Stage, enterFullscreen, exitFullscreen } from '../ui/Stage.jsx';
import { needsStarter } from '../core/starter.js';
import { StarterScreen } from '../ui/starter/StarterScreen.jsx';
import { SummonWindow } from '../ui/summon/SummonWindow.jsx';
import { BagScreen, MissionsScreen, ShopScreen, currentDay } from '../ui/economy/EconomyScreens.jsx';
import { StoreScreen, formatTurbo } from '../ui/economy/StoreScreen.jsx';
import { boostReward, cardReady, maxSpeed, turboLeft } from '../core/store.js';
import { infiniteOn, isTestAccount, setInfinite } from '../storage/testMode.js';
import { tryDropWeapon, weaponOf } from '../core/weapons.js';
import { weaponName } from '../ui/weapons/WeaponView.jsx';
import { missionsBadge, shopBadge } from '../core/daily.js';
import { ChapterMapScreen, Dialogue, PlayModal, RewardList, StoryResult, TutorialArrow, WorldMapScreen } from '../ui/story/StoryScreens.jsx';
import { claimLevelRewards, levelKind, nextBigLevel, pendingLevels, totalReward } from '../core/levelRewards.js';
import { useGameData } from '../ui/useGameData.js';
import { playMusic, setVolumes, sfx, sfxForEvents } from '../audio/audio.js';

const SPEEDS = [1, 2, 3, 5];
const AUTOSAVE_MS = 3000;
const HIDDEN_TICK_MS = 1000; // com a aba escondida, o jogo anda por este relógio
const HIDDEN_MAX_S = 70; // o navegador pode segurar o relógio por até 1 min

function snapshot(run, save) {
  const every = run.cfg.waves.bossEvery;
  return {
    mode: 'infinite',
    capped: Number.isFinite(run.maxWave) && run.wave >= run.maxWave ? run.maxWave : null,
    wave: run.wave,
    best: Math.max(run.best, save.infinite.best),
    boss: isBossWave(run.wave, run.cfg),
    bossIn: every - (run.wave % every),
    wallet: { ...save.wallet },
    player: { ...save.player },
    freeSummons: save.freeSummons,
    idlePending: save.idle.pending,
    slots: save.teams[save.activeTeam].slots,
    units: Object.fromEntries(
      run.battle.units
        .filter((u) => u.side === 'player')
        .map((u) => [u.slot, { uid: u.uid, heroId: u.heroId, hp: u.hp, maxHp: u.maxHp, energy: u.energy, alive: u.alive, level: u.level, variant: u.variant, skin: u.skin, weapon: weaponOf(save, u.heroId)?.kind }]),
    ),
  };
}

/** HUD durante uma fase da História: quem caiu aparece como card apagado. */
function snapshotStory(st, save) {
  const run = st.run;
  const units = {};
  for (const spec of run.team)
    if (run.fallen.has(spec.slot))
      units[spec.slot] = { uid: -1, heroId: spec.hero.id, hp: 0, maxHp: 1, energy: 0, alive: false, level: spec.level, skin: spec.skin };
  for (const u of run.battle.units)
    if (u.side === 'player') units[u.slot] = { uid: u.uid, heroId: u.heroId, hp: u.hp, maxHp: u.maxHp, energy: u.energy, alive: u.alive, level: u.level, variant: u.variant, skin: u.skin, weapon: weaponOf(save, u.heroId)?.kind };
  return {
    mode: 'story',
    chapter: st.chapter.id,
    stage: st.stage,
    wave: run.wave,
    of: run.waves,
    boss: run.battle.units.some((u) => u.isBoss),
    wallet: { ...save.wallet },
    player: { ...save.player },
    freeSummons: save.freeSummons,
    idlePending: save.idle.pending,
    slots: run.team.reduce((a, sp) => ((a[sp.slot] = sp.hero.id), a), [null, null, null, null]),
    units,
  };
}

/** Avisos da arma que caiu (ou nada). */
function weaponNotes(drop) {
  if (!drop) return [];
  const out = drop.id ? [[t('weapon.got', { name: weaponName(drop.kind), n: drop.grade }), 'good']] : [];
  if (drop.gold) out.push([t('weapon.full', { n: formatNumber(drop.gold) })]);
  return out;
}

/** Ouro e XP do baú já com os passes (o Turbo não conta fora do jogo). */
function idleBoosted(save) {
  const { gold, xp } = boostReward(save, save.idle.pending, Date.now(), { idle: true });
  return { gold, xp };
}

function formatDuration(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} h ${m} min` : `${m} min`;
}

/** @param {{ account?: { email: string, logout: () => Promise<void> } }} props — conta logada (Firebase) ou nada no modo local */
export function BattleScreen({ account } = {}) {
  const data = useGameData();
  const canvasRef = useRef(null);
  const artRef = useRef(null); // arte da arena, atrás do canvas
  const runRef = useRef(null);
  const saveRef = useRef(null);
  const rendererRef = useRef(null);
  const dirty = useRef(false);
  const ctl = useRef({ paused: false, speed: 1, autoUlt: true });
  const [hud, setHud] = useState(null);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [autoUlt, setAutoUlt] = useState(true);
  const [modal, setModal] = useState(null); // 'idle' | 'settings' | 'summon' | 'heroes' | 'play' | 'leaveStory' | null
  const [storeTab, setStoreTab] = useState('offers');
  const storyRef = useRef(null); // {run, chapter, stage} durante uma fase da História
  const infBgRef = useRef(null);
  const bgCache = useRef(new Map());
  const storyEventsRef = useRef(() => {});
  const capToastAt = useRef(-1e9);
  const [screen, setScreen] = useState(null); // {type:'world'} | {type:'chapter', id}
  const [dialog, setDialog] = useState(null); // {key, then}
  const [starter, setStarter] = useState(null); // conta nova: { onDone } enquanto faz os giros grátis
  const [storyResult, setStoryResult] = useState(null);
  const [inStory, setInStory] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [lastSaved, setLastSaved] = useState(null);
  const [loadError, setLoadError] = useState(false);

  const toast = useCallback((text, kind) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((list) => [...list.slice(-3), { id, text, kind }]);
    setTimeout(() => setToasts((list) => list.filter((x) => x.id !== id)), 2300);
  }, []);

  const persist = useCallback(async () => {
    const save = saveRef.current;
    if (!save) return;
    dirty.current = false;
    if (await saveGame(save)) setLastSaved(new Date());
  }, []);
  // grava e já manda para a nuvem (ao esconder a aba, fechar, sair da conta)
  const persistNow = useCallback(async () => {
    await persist();
    await flushGame();
  }, [persist]);

  // ---------- carregar save + iniciar a batalha
  useEffect(() => {
    if (!data) return undefined;
    let alive = true;
    let raf = 0;
    let autosave = 0;
    let background = 0;
    let onShow = () => {};

    (async () => {
      let loaded;
      try {
        loaded = await loadGame(balance);
      } catch (e) {
        // nuvem fora do ar: melhor parar aqui do que começar um save novo por cima do progresso
        console.warn('Falha ao carregar o save.', e);
        if (alive) setLoadError(true);
        return;
      }
      const { save, isNew } = loaded;
      if (!alive) return;
      accrueIdle(save, Date.now(), balance);
      save.levelPrize ??= save.player.level; // prêmio por nível chegou depois: quem já jogava conta a partir do nível de agora
      saveRef.current = save;
      setVolumes(save.settings);
      setVisual(visualOf(save.settings));
      playMusic('piazza_arena');
      ctl.current.speed = Math.min(maxSpeed(save), SPEEDS.includes(save.settings.speed) ? save.settings.speed : 1);
      ctl.current.autoUlt = save.settings.autoUlt !== false;
      setSpeed(ctl.current.speed);
      setAutoUlt(ctl.current.autoUlt);
      dirty.current = true; // grava o lastSeen/idle já na primeira rodada do autosave
      if (save.idle.pending) setModal('idle');
      if (isNew) dirty.current = true;

      // conta nova: a batalha só começa depois que os giros grátis formarem o time
      if (needsStarter(save)) {
        await new Promise((onDone) => setStarter({ onDone }));
        if (!alive) return;
        setStarter(null);
      }

      const { roster, manifestIds } = data;
      const run = createInfiniteRun({
        team: activeTeamSpecs(save, roster),
        pool: infinitePool(save, story, roster, manifestIds, balance),
        maxWave: infiniteMaxWave(save, story, balance),
        seed: (save.seed ^ (Date.now() >>> 0)) >>> 0,
        balance,
        autoUlt: ctl.current.autoUlt,
        wave: save.infinite.wave,
        best: save.infinite.best,
      });
      runRef.current = run;

      const bg = await createBackground('piazza_arena');
      if (!alive) return;
      infBgRef.current = bg;
      const renderer = new BattleRenderer(canvasRef.current, data, bg, artRef.current);
      rendererRef.current = renderer;
      await renderer.load(run.battle);
      if (!alive) return;

      // com a aba escondida ou os avisos desligados, as recompensas entram em silêncio
      const note = (...args) => {
        if (visual.notices && !document.hidden) toast(...args);
      };
      const onRunEvents = (events) => {
        if (!document.hidden) {
          renderer.handleEvents(events, run);
          sfxForEvents(events, run.battle);
        }
        for (const ev of events) {
          if (ev.type === 'waveWin') {
            const ups = applyReward(save, boostReward(save, ev.reward, Date.now()), balance);
            save.freeSummons += ev.reward.freeSummons ?? 0;
            recordWave(save, { wave: ev.wave, nextWave: Math.min(ev.wave + 1, run.maxWave), best: run.best, won: true });
            for (const n of weaponNotes(tryDropWeapon(save, Math.random, ev.boss ? 'bossWave' : 'wave'))) note(...n);
            dirty.current = true;
            if (ups) {
              note(t('hud.levelUp', { n: save.player.level }), 'good');
              if (!document.hidden) sfx('levelUp');
            }
            if (ev.reward.lucky === 'jackpot') note(t('hud.jackpot', { gems: balance.rewards.jackpotGems, n: balance.rewards.jackpotFreeSummons }), 'good');
            else if (ev.reward.lucky === 'lucky') note(t('hud.lucky', { gems: balance.rewards.luckyGems }), 'good');
            if (ev.boss) note(t('hud.bossReward', { gems: ev.reward.gems }), 'good');
            if (summonWave(ev.wave, ev.boss, balance)) note(t('hud.bossSummon', { n: balance.rewards.bossFreeSummons, k: balance.rewards.bossFreeSummonsEvery ?? balance.waves.bossEvery }), 'good');
            for (const id of Object.keys(ev.reward.items))
              if (!ev.boss || id !== balance.rewards.bossItem) note(t('hud.item', { name: t(`item.${id}`) }));
          } else if (ev.type === 'waveCap') {
            if (performance.now() - capToastAt.current > 60000) {
              capToastAt.current = performance.now();
              note(t('story.infiniteCap', { n: ev.wave }));
            }
          } else if (ev.type === 'waveLose') {
            recordWave(save, { wave: ev.wave, nextWave: Math.max(1, ev.wave - balance.waves.loseStepBack), best: run.best, won: false });
            dirty.current = true;
          }
        }
      };
      onRunEvents(drainRunEvents(run));

      const STEP = balance.timing.step;
      let acc = 0;
      let waiting = 0;
      let last = performance.now();
      let hudTimer = 0;
      const advance = (realDt) => {
        const hidden = document.hidden;
        const st = storyRef.current;
        const cur = st ? st.run : run;
        renderer.preload(cur.upcoming?.enemies);
        renderer.preload(cur.team); // time trocado no meio da onda
        // se ainda assim faltar um sprite (internet lenta), a onda espera por ele, no máximo 8 s
        waiting = renderer.isReady(cur.battle) ? 0 : waiting + realDt;
        const hold = !hidden && waiting > 0 && waiting < 8;
        const simDt = ctl.current.paused || hold ? 0 : realDt * ctl.current.speed;
        acc += simDt;
        let guard = hidden ? 20000 : 40;
        while (acc >= STEP && guard-- > 0) {
          if (st) {
            stepStoryRun(st.run, STEP);
            if (st.run.events.length) {
              const evs = drainRunEvents(st.run);
              if (!hidden) {
                renderer.handleEvents(evs, st.run);
                sfxForEvents(evs, st.run.battle);
              }
              storyEventsRef.current(evs);
            }
          } else {
            stepRun(run, STEP);
            if (run.events.length) onRunEvents(drainRunEvents(run));
          }
          acc -= STEP;
        }
        if (!hidden) renderer.render(st ? st.run : run, simDt, realDt, hold);
        hudTimer += realDt;
        if (hudTimer > (visual.smooth ? 0.1 : 0.25)) {
          hudTimer = 0;
          setHud(st ? snapshotStory(st, save) : snapshot(run, save));
        }
      };
      const frame = (now) => {
        if (!alive) return;
        raf = requestAnimationFrame(frame);
        if (!visual.smooth && now - last < 30) return; // economia: ~30 quadros por segundo
        const realDt = Math.min(0.1, Math.max(0, now - last) / 1000);
        last = now;
        advance(realDt);
      };
      raf = requestAnimationFrame(frame);
      // aba escondida: o navegador para o requestAnimationFrame, então a luta segue por aqui, sem desenhar
      let wasHidden = false;
      background = setInterval(() => {
        if (document.hidden) {
          wasHidden = true;
          const now = performance.now();
          const dt = Math.min(HIDDEN_MAX_S, Math.max(0, now - last) / 1000);
          last = now;
          advance(dt);
        }
      }, HIDDEN_TICK_MS);
      onShow = () => {
        if (wasHidden) renderer.resetFx();
        wasHidden = false;
      };
      // salva quando algo mudou; e a cada 30 s mesmo sem mudança, para o "visto por último"
      // não contar tempo de jogo aberto como tempo fora (idle)
      let ticks = 0;
      autosave = setInterval(() => {
        ticks += 1;
        if (dirty.current || ticks % 10 === 0) persist();
      }, AUTOSAVE_MS);
    })();

    const onHide = () => {
      if (document.visibilityState === 'hidden') persistNow();
      else onShow();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', persistNow);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      clearInterval(autosave);
      clearInterval(background);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', persistNow);
      persistNow();
    };
  }, [data, persist, persistNow, toast]);

  // ---------- controles
  const setSetting = (key, value) => {
    const save = saveRef.current;
    if (!save) return;
    save.settings[key] = value;
    dirty.current = true;
  };
  const togglePause = () => {
    ctl.current.paused = !ctl.current.paused;
    setPaused(ctl.current.paused);
  };
  const cycleSpeed = () => {
    const open = SPEEDS.filter((x) => x <= maxSpeed(saveRef.current));
    const next = open[(open.indexOf(ctl.current.speed) + 1) % open.length];
    if (next === 1 && open.length < SPEEDS.length) toast(t('battle.speedLocked'));
    applySpeed(next);
  };
  const applySpeed = (nextSpeed) => {
    ctl.current.speed = nextSpeed;
    setSpeed(nextSpeed);
    setSetting('speed', nextSpeed);
  };
  const toggleAuto = () => {
    ctl.current.autoUlt = !ctl.current.autoUlt;
    setAutoUlt(ctl.current.autoUlt);
    setSetting('autoUlt', ctl.current.autoUlt);
    if (runRef.current) setRunAutoUlt(runRef.current, ctl.current.autoUlt);
    if (storyRef.current) setRunAutoUlt(storyRef.current.run, ctl.current.autoUlt);
  };
  const onCard = (uid) => {
    const run = storyRef.current?.run ?? runRef.current;
    if (!run || ctl.current.autoUlt || uid < 0) return;
    requestUltimate(run.battle, uid);
  };
  const soon = (name, v2 = false) => () => toast(v2 ? t('menu.soonV2', { name }) : t('menu.soonStage', { name }));

  const onCollectIdle = () => {
    const save = saveRef.current;
    if (save?.idle.pending) Object.assign(save.idle.pending, idleBoosted(save));
    const got = save && collectIdle(save, balance);
    if (got) {
      toast(`+${formatNumber(got.gold)} ouro · +${formatNumber(got.xp)} XP`, 'good');
      persist();
    }
    setModal(null);
  };

  const onClaimLevel = () => {
    const save = saveRef.current;
    const got = save && claimLevelRewards(save, balance);
    if (got) {
      sfx('claim');
      toast(t('level.got'), 'good');
      setHud((h) => (h ? { ...h, wallet: { ...save.wallet }, freeSummons: save.freeSummons } : h));
      persist();
    }
  };

  const onLogout = async () => {
    await persistNow();
    saveRef.current = null; // o save desta conta não pode vazar para a próxima
    await account.logout();
  };

  const onReset = async () => {
    saveRef.current = null; // impede o save automático de recriar o progresso
    await deleteGame();
    window.location.reload();
  };

  const onSettingChange = (key, value) => {
    setSetting(key, value);
    if (key === 'visual') setVisual(value);
    if (key === 'volume' || key === 'music') setVolumes({ [key]: value });
    setHud((h) => (h ? { ...h } : h));
  };

  // ---------- História
  const getBg = async (id) => {
    if (!bgCache.current.has(id)) bgCache.current.set(id, await createBackground(id));
    return bgCache.current.get(id);
  };

  const launchStage = async (chapter, stage) => {
    const save = saveRef.current;
    const renderer = rendererRef.current;
    if (!save || !renderer) return;
    const team = activeTeamSpecs(save, data.roster);
    if (!team.length) {
      toast(t('heroes.teamEmpty'));
      return;
    }
    const run = createStoryRun({
      team,
      chapter,
      stage,
      roster: data.roster,
      manifestIds: data.manifestIds,
      seed: (save.seed ^ (Date.now() >>> 0)) >>> 0,
      balance,
      autoUlt: ctl.current.autoUlt,
    });
    renderer.setBackground(await getBg(chapter.bg));
    renderer.vis.clear();
    renderer.banner = null;
    storyRef.current = { run, chapter, stage };
    playMusic(chapter.bg);
    const evs = drainRunEvents(run);
    renderer.handleEvents(evs, run);
    sfxForEvents(evs, run.battle);
    setStoryResult(null);
    setScreen(null);
    setModal(null);
    setInStory(true);
    ctl.current.paused = false;
    setPaused(false);
  };

  const startStage = (chapterId, stage) => {
    const save = saveRef.current;
    const chapter = chapterById(story, chapterId);
    if (!save || !chapter || !isStageUnlocked(save, chapterId, stage)) return;
    const key = dialogFor(save, chapter, stage, 'before');
    if (key) setDialog({ key, then: () => launchStage(chapter, stage) });
    else launchStage(chapter, stage);
  };

  const exitStory = (toScreen = null) => {
    const renderer = rendererRef.current;
    storyRef.current = null;
    playMusic('piazza_arena');
    if (renderer && infBgRef.current) {
      renderer.setBackground(infBgRef.current);
      renderer.vis.clear();
      renderer.banner = null;
    }
    setInStory(false);
    setStoryResult(null);
    setModal(null);
    setScreen(toScreen);
  };

  // eventos da fase (o loop chama via ref para enxergar o estado atual)
  storyEventsRef.current = (events) => {
    const st = storyRef.current;
    const save = saveRef.current;
    if (!st || !save) return;
    for (const ev of events) {
      if (ev.type === 'stageWin') {
        const reward = completeStage(save, st.chapter, st.stage, ev.stars, {
          roster: data.roster,
          manifestIds: data.manifestIds,
          balance,
          now: Date.now(),
          boss: st.run.boss,
        });
        const drop = tryDropWeapon(save, Math.random, st.stage === STAGES_PER_CHAPTER ? 'stageBoss' : 'stage');
        dirty.current = true;
        persist();
        for (const n of weaponNotes(drop)) toast(...n);
        if (reward.levelUps) toast(t('hud.levelUp', { n: save.player.level }), 'good');
        // o que a História libera vale já no Infinito
        if (runRef.current) {
          setRunMaxWave(runRef.current, infiniteMaxWave(save, story, balance));
          runRef.current.pool = infinitePool(save, story, data.roster, data.manifestIds, balance);
        }
        const result = { win: true, chapter: st.chapter.id, stage: st.stage, reward };
        const after = dialogFor(save, st.chapter, st.stage, 'after');
        setTimeout(() => {
          if (storyRef.current !== st) return;
          if (after) setDialog({ key: after, then: () => setStoryResult(result) });
          else setStoryResult(result);
        }, 1500);
      } else if (ev.type === 'stageLose') {
        setTimeout(() => {
          if (storyRef.current === st) setStoryResult({ win: false, chapter: st.chapter.id, stage: st.stage });
        }, 1500);
      }
    }
  };

  const onDialogDone = () => {
    const d = dialog;
    if (!d) return;
    if (saveRef.current) {
      markDialogSeen(saveRef.current, d.key);
      dirty.current = true;
    }
    setDialog(null);
    d.then?.();
  };

  /** Abre uma tela liberada pela História, ou avisa em que capítulo ela libera. */
  const openGated = (feature, name, target) => () => {
    const save = saveRef.current;
    if (save && !featureUnlocked(save, feature, story)) toast(t('story.lockedFeature', { name, n: featureChapter(feature, story) }));
    else setModal(target);
  };

  const openStore = (tab = 'offers') => {
    setStoreTab(tab);
    setModal('store');
  };

  const sv = saveRef.current;
  const today = currentDay();
  const shopOpen = !!sv && featureUnlocked(sv, 'shop', story);
  const missionsOpen = !!sv && featureUnlocked(sv, 'missions', story);
  const menu = [
    { id: 'heroes', icon: 'heroes', label: t('menu.heroes'), onClick: () => setModal('heroes') },
    { id: 'bag', icon: 'chest', label: t('menu.bag'), onClick: () => setModal('bag') },
    { id: 'play', icon: 'play', label: t('menu.play'), onClick: () => setModal('play') },
    {
      id: 'shop',
      icon: 'shop',
      label: t('menu.shop'),
      onClick: openGated('shop', t('menu.shop'), 'shop'),
      locked: !shopOpen,
      badge: shopOpen ? shopBadge(sv, today) : 0,
    },
    {
      id: 'missions',
      icon: 'mission',
      label: t('menu.missions'),
      onClick: openGated('missions', t('menu.missions'), 'missions'),
      locked: !missionsOpen,
      badge: missionsOpen ? missionsBadge(sv, today, balance) : 0,
    },
  ];
  const locked = [
    { id: 'pets', icon: 'paw', label: t('menu.pets') },
    { id: 'guild', icon: 'flag', label: t('menu.guild') },
    { id: 'pvp', icon: 'swords', label: t('menu.pvp') },
  ];
  const save = saveRef.current;

  return (
    <Stage>
      <div ref={artRef} className="bl-art" />
      <canvas ref={canvasRef} width={1280} height={720} style={{ position: 'absolute', inset: 0, width: 1280, height: 720 }} />

      {hud && (
        <>
          <AccountBadge level={hud.player.level} xp={hud.player.xp} need={xpToNext(hud.player.level, balance)} />

          {/* rádio de controles */}
          <div className="bl-radio" style={{ top: 62 }}>
            <button type="button" className={`bl-radio__key ${paused ? 'is-on' : ''}`} onClick={togglePause} title={paused ? t('battle.resume') : t('battle.pause')}>
              {paused ? '▶' : 'II'}
            </button>
            <button type="button" className="bl-radio__key" onClick={cycleSpeed} title={t('battle.speed')}>
              {speed}×
            </button>
            <button type="button" className={`bl-radio__key bl-radio__key--wide ${autoUlt ? 'is-on' : ''}`} onClick={toggleAuto} title={t('battle.autoHint')}>
              {t('battle.auto')}
            </button>
            <span className="bl-radio__dial" />
          </div>

          {/* cartaz de madeira */}
          <div className="bl-sign">
            <div className="bl-sign__board">
              {hud.mode === 'story' ? (
                <>
                  <div className="bl-sign__wave bl-outline">
                    {t('story.stage', { id: '' })}
                    <span className="bl-num">
                      {hud.chapter}-{hud.stage}
                    </span>
                  </div>
                  <div className="bl-sign__sub">
                    {hud.boss ? t('story.bossWave') : t('story.waveOf', { n: hud.wave, of: hud.of })}
                  </div>
                </>
              ) : (
                <>
                  <div className="bl-sign__wave bl-outline">
                    {t('battle.waveLabel')} <span className="bl-num">{hud.wave}</span>
                  </div>
                  <div className="bl-sign__sub">
                    {hud.capped
                      ? t('story.capShort', { n: hud.capped })
                      : `${t('battle.record', { n: hud.best })} · ${hud.boss ? t('battle.bossNow') : t('battle.bossIn', { n: hud.bossIn })}`}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* moedas + config */}
          <div style={{ position: 'absolute', right: 16, top: 14, display: 'flex', gap: 8 }}>
            <CurrencyChip icon="coin" value={funds(hud, 'gold', balance)} onAdd={() => openStore('gold')} />
            <CurrencyChip icon="gem" value={funds(hud, 'gems', balance)} onAdd={() => openStore(save && cardReady(save, today) ? 'offers' : 'gems')} />
          </div>
          {save && turboLeft(save, Date.now()) > 0 && (
            <span className="bl-chip bl-turbochip" title={t('store.turbo')}>
              <PixelIcon name="coffee" size={22} /> 2× <span className="bl-num">{formatTurbo(turboLeft(save, Date.now()))}</span>
            </span>
          )}
          <Button
            variant="neutral"
            icon="gear"
            aria-label={t('settings.title')}
            style={{ position: 'absolute', right: 16, top: 58, minHeight: 40 }}
            onClick={() => setModal('settings')}
          />

          {inStory && (
            <Button variant="danger" className="bl-storyhud__leave" style={{ top: 110 }} onClick={() => setModal('leaveStory')}>
              {t('story.leave')}
            </Button>
          )}
          {!inStory && <MenuRail items={menu} />}
          {!inStory && (
          <div className="bl-rail" style={{ top: 444 }}>
            <div className="bl-rail__row">
              {locked.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  className="bl-rail__btn is-small is-locked"
                  style={{ flex: 1, padding: 0 }}
                  onClick={soon(it.label, true)}
                  title={`${it.label} · ${t('common.soon')}`}
                >
                  <PixelIcon name={it.icon} size={20} />
                  <PixelIcon className="bl-rail__lock" name="lock" size={11} />
                </button>
              ))}
            </div>
          </div>
          )}

          {!inStory && <IdleChest pending={hud.idlePending} onClick={() => setModal('idle')} />}

          {/* cards do time */}
          <div style={{ position: 'absolute', left: 16, bottom: 12, display: 'flex', gap: 10, alignItems: 'flex-end' }}>
            {hud.slots.map((id, slot) => {
              // a batalha atual manda: mudanças no time valem a partir da próxima onda
              const u = hud.units[slot];
              const hero = u ? findHero(data.roster, u.heroId) : null;
              if (!hero) return <EmptySlot key={slot} onClick={() => setModal('heroes')} />;
              return (
                <HeroCard
                  key={slot}
                  hero={hero}
                  level={u.level}
                  hp={u.hp}
                  maxHp={u.maxHp}
                  energy={u.energy}
                  dead={!u.alive}
                  variant={u.variant}
                  skin={u.skin}
                  weapon={u.weapon}
                  width={124}
                  compact
                  aura
                  onClick={autoUlt ? undefined : () => onCard(u.uid)}
                />
              );
            })}
          </div>
          {!autoUlt && (
            <div className="bl-hint bl-outline" style={{ left: 16, bottom: 160 }}>
              {t('battle.manualHint')}
            </div>
          )}

          {!inStory && <PizzaBoxButton free={hud.freeSummons} onClick={() => setModal('summon')} />}

          {/* setas do tutorial (só na tela principal, sem nada aberto) */}
          {!inStory && !modal && !screen && !dialog && save?.story?.tutorial === 'summon' && (
            <TutorialArrow x={1190} y={572} text={t('tutorial.summon')} edge />
          )}
          {!inStory && !modal && !screen && !dialog && save?.story?.tutorial === 'team' && (
            <TutorialArrow x={1136} y={158} text={t('tutorial.team')} dir="right" />
          )}
          {!inStory && !modal && !screen && !dialog && save?.story?.tutorial === 'play' && (
            <TutorialArrow x={1136} y={274} text={t('tutorial.play')} dir="right" />
          )}
        </>
      )}
      {starter && save && <StarterScreen save={save} data={data} onChange={persistNow} onDone={starter.onDone} />}
      {!hud && !loadError && !starter && (
        <div className="bl-hint bl-outline" style={{ left: 0, right: 0, top: 340, textAlign: 'center' }}>
          {t('common.loading')}
        </div>
      )}
      {loadError && (
        <Modal title={t('game.title')} width={480}>
          <p style={{ marginTop: 0 }}>{t('auth.loadError')}</p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            {account && (
              <Button variant="neutral" onClick={() => account.logout()}>
                {t('auth.logout')}
              </Button>
            )}
            <Button variant="primary" onClick={() => window.location.reload()}>
              {t('auth.retry')}
            </Button>
          </div>
        </Modal>
      )}

      {modal === 'idle' && save?.idle.pending && (
        <Modal title={t('idle.title')} onClose={() => setModal(null)} width={480}>
          <div style={{ textAlign: 'center' }}>
            <PixelIcon name="chest" size={96} />
            <p>
              {t('idle.away', { time: '§' })
                .split('§')
                .flatMap((part, i) => (i ? [<b key={i} className="bl-num">{formatDuration(save.idle.pending.minutes)}</b>, part] : [part]))}
            </p>
            {save.idle.pending.capped && <p className="bl-label">{t('idle.capped')}</p>}
            <div style={{ display: 'flex', justifyContent: 'center', gap: 28, margin: '14px 0 18px' }}>
              <span className="bl-stat">
                <PixelIcon name="coin" size={32} /> +{formatNumber(idleBoosted(save).gold)}
              </span>
              <span className="bl-stat">XP +{formatNumber(idleBoosted(save).xp)}</span>
            </div>
            <p className="bl-label">
              {t('idle.rate', { gold: formatNumber(save.infinite.best * balance.idle.goldPerMinPerWave), best: save.infinite.best })}
            </p>
            <Button variant="primary" onClick={onCollectIdle}>
              {t('idle.collect')}
            </Button>
          </div>
        </Modal>
      )}

      {!modal && !screen && !dialog && !inStory && save?.story?.tutorial === 'done' && pendingLevels(save).length > 0 && (
        <LevelPrizeModal save={save} onClaim={onClaimLevel} />
      )}

      {modal === 'settings' && save && (
        <SettingsModal
          settings={save.settings}
          lastSaved={lastSaved}
          onChange={onSettingChange}
          onReset={onReset}
          account={account}
          onLogout={onLogout}
          onClose={() => {
            persistNow();
            setModal(null);
          }}
        />
      )}

      {modal === 'summon' && save && (
        <SummonWindow
          save={save}
          onStore={openStore}
          data={data}
          toast={toast}
          onChange={() => {
            dirty.current = true;
            persist();
            // selos novos valem a partir da próxima onda
            if (runRef.current) setRunTeam(runRef.current, activeTeamSpecs(save, data.roster));
            setHud((h) => (h ? { ...h, wallet: { ...save.wallet }, freeSummons: save.freeSummons } : h));
          }}
          onClose={() => {
            if (save.stats.summons > 0 && advanceTutorial(save, 'summoned')) dirty.current = true;
            setModal(null);
          }}
        />
      )}

      {modal === 'heroes' && save && (
        <HeroesScreen
          save={save}
          onStore={openStore}
          data={data}
          toast={toast}
          onChange={() => {
            dirty.current = true;
            persist();
            if (runRef.current) setRunTeam(runRef.current, activeTeamSpecs(save, data.roster));
            setHud((h) => (h ? { ...h, wallet: { ...save.wallet }, slots: save.teams[save.activeTeam].slots } : h));
          }}
          onClose={() => {
            if (advanceTutorial(save, 'teamDone')) dirty.current = true;
            setModal(null);
          }}
        />
      )}

      {modal === 'bag' && save && (
        <BagScreen
          save={save}
          roster={data.roster}
          toast={toast}
          onChange={() => {
            dirty.current = true;
            persist();
            if (runRef.current) setRunTeam(runRef.current, activeTeamSpecs(save, data.roster));
            setHud((h) => (h ? { ...h, wallet: { ...save.wallet } } : h));
          }}
          onOpenHeroes={() => setModal('heroes')}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'shop' && save && (
        <ShopScreen
          save={save}
          onStore={() => openStore('offers')}
          data={data}
          toast={toast}
          onChange={() => {
            dirty.current = true;
            persist();
            if (runRef.current) setRunTeam(runRef.current, activeTeamSpecs(save, data.roster));
          }}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'store' && save && (
        <StoreScreen
          key={storeTab}
          save={save}
          roster={data.roster}
          tab={storeTab}
          toast={toast}
          onChange={(id) => {
            dirty.current = true;
            persistNow(); // compra vai logo para a nuvem
            if (id === 'vip' || id?.startsWith('speed')) applySpeed(maxSpeed(save));
            if (runRef.current) setRunTeam(runRef.current, activeTeamSpecs(save, data.roster));
            setHud((h) => (h ? { ...h, wallet: { ...save.wallet }, freeSummons: save.freeSummons } : h));
          }}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'missions' && save && (
        <MissionsScreen
          save={save}
          toast={toast}
          onChange={() => {
            dirty.current = true;
            persist();
          }}
          onClose={() => setModal(null)}
        />
      )}

      {modal === 'play' && save && (
        <PlayModal
          save={save}
          tutorial={save.story?.tutorial === 'play'}
          onInfinite={() => {
            if (storyRef.current) exitStory();
            setModal(null);
          }}
          onStory={() => {
            setModal(null);
            setScreen({ type: 'world' });
          }}
          onClose={() => setModal(null)}
        />
      )}

      {modal === 'leaveStory' && (
        <Modal title={t('story.leave')} onClose={() => setModal(null)} width={460}>
          <p style={{ marginTop: 0 }}>{t('story.leaveConfirm')}</p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <Button variant="neutral" onClick={() => setModal(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" onClick={() => exitStory({ type: 'chapter', id: storyRef.current?.chapter.id ?? 1 })}>
              {t('story.leave')}
            </Button>
          </div>
        </Modal>
      )}

      {screen?.type === 'world' && save && (
        <WorldMapScreen
          save={save}
          cycle={screen.cycle}
          tutorial={save.story?.tutorial === 'play'}
          onPick={(id) => setScreen({ type: 'chapter', id })}
          onClose={() => setScreen(null)}
        />
      )}
      {screen?.type === 'chapter' && save && (
        <ChapterMapScreen
          key={screen.id}
          save={save}
          data={data}
          chapterId={screen.id}
          tutorial={save.story?.tutorial === 'play'}
          onBack={() => setScreen({ type: 'world', cycle: chapterCycle(story, screen.id) })}
          onFight={startStage}
          onTeam={() => setModal('heroes')}
        />
      )}

      {storyResult && (
        <StoryResult
          result={storyResult}
          data={data}
          onMap={() => exitStory({ type: 'chapter', id: storyResult.chapter })}
          onRetry={() => startStage(storyResult.chapter, storyResult.stage)}
          onNext={
            storyResult.win
              ? storyResult.stage < STAGES_PER_CHAPTER
                ? () => startStage(storyResult.chapter, storyResult.stage + 1)
                : chapterById(story, storyResult.chapter + 1)
                  ? () => exitStory({ type: 'chapter', id: storyResult.chapter + 1 })
                  : null
              : null
          }
        />
      )}

      {dialog && <Dialogue key={dialog.key} dlgKey={dialog.key} data={data} onDone={onDialogDone} />}

      <Toasts items={toasts} />
    </Stage>
  );
}

function SettingsModal({ settings, lastSaved, account, onLogout, onChange, onReset, onClose }) {
  const [confirm, setConfirm] = useState(false);
  const [infinite, setInfiniteUi] = useState(infiniteOn);
  const look = visualOf(settings);
  const preset = presetOf(look);
  return (
    <Modal title={t('settings.title')} onClose={onClose} width={640}>
      <div className="bl-settings">
      <div className="bl-form">
        <label htmlFor="vol">{t('settings.volume')}</label>
        <input id="vol" type="range" min="0" max="1" step="0.05" defaultValue={settings.volume} onChange={(e) => onChange('volume', Number(e.target.value))} />
        <label htmlFor="mus">{t('settings.music')}</label>
        <input id="mus" type="range" min="0" max="1" step="0.05" defaultValue={settings.music} onChange={(e) => onChange('music', Number(e.target.value))} />
        <label htmlFor="lang">{t('settings.lang')}</label>
        <select id="lang" value={settings.lang} onChange={(e) => onChange('lang', e.target.value)} style={{ fontFamily: 'inherit', fontSize: 16, padding: 4 }}>
          <option value="pt">Português (Brasil)</option>
        </select>
        <label>{t('visual.title')}</label>
        <div>
          <div className="bl-seg">
            {Object.keys(VISUAL_PRESETS).map((id) => (
              <Button key={id} small variant={preset === id ? 'primary' : 'neutral'} onClick={() => onChange('visual', { ...VISUAL_PRESETS[id] })}>
                {t(`visual.preset.${id}`)}
              </Button>
            ))}
          </div>
          <div className="bl-settings__checks">
            {VISUAL_KEYS.map((k) => (
              <label key={k} className="bl-control">
                <input type="checkbox" checked={look[k]} onChange={(e) => onChange('visual', { ...look, [k]: e.target.checked })} /> {t(`visual.${k}`)}
              </label>
            ))}
          </div>
          <div className="bl-label">{t('visual.hint')}</div>
        </div>
        {document.fullscreenEnabled && (
          <>
            <label>{t('settings.screen')}</label>
            <div>
              <Button small variant="neutral" onClick={() => (document.fullscreenElement ? exitFullscreen() : enterFullscreen())}>
                {document.fullscreenElement ? t('settings.exitFullscreen') : t('settings.fullscreen')}
              </Button>
            </div>
          </>
        )}
        {account && (
          <>
            <label>{t('auth.account')}</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <span className="bl-mono" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={account.email}>
                {account.email}
              </span>
              <Button small variant="neutral" onClick={onLogout}>
                {t('auth.logout')}
              </Button>
            </div>
          </>
        )}
        {isTestAccount() && (
          <>
            <label>{t('settings.infinite')}</label>
            <div>
              <div className="bl-seg">
                {[true, false].map((on) => (
                  <Button key={String(on)} small variant={infinite === on ? 'primary' : 'neutral'} onClick={() => (setInfinite(on), setInfiniteUi(on))}>
                    {t(on ? 'common.on' : 'common.off')}
                  </Button>
                ))}
              </div>
              <div className="bl-label" style={{ marginTop: 4 }}>
                {t('settings.infiniteHint')}
              </div>
            </div>
          </>
        )}
        <label>{t('settings.tools')}</label>
        <div className="bl-mono" style={{ display: 'flex', gap: 14 }}>
          <a href="/debug">/debug</a>
          <a href="/ui-kit">/ui-kit</a>
        </div>
      </div>
      </div>
      <hr style={{ border: 0, borderTop: '2px dashed var(--cream-deep)', margin: '18px 0 14px' }} />
      {!confirm ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="bl-label">{lastSaved ? t('settings.saved', { time: lastSaved.toLocaleTimeString('pt-BR') }) : ''}</span>
          <Button small variant="danger" onClick={() => setConfirm(true)}>
            {t('settings.reset')}
          </Button>
        </div>
      ) : (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <strong>{t('settings.resetConfirm')}</strong>
          <div className="bl-seg">
            <Button small variant="neutral" onClick={() => setConfirm(false)}>
              {t('common.cancel')}
            </Button>
            <Button small variant="danger" onClick={onReset}>
              {t('settings.resetYes')}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

// Prêmio dos níveis de conta que ainda não foram pagos (todo nível; melhor de 5 em 5; o melhor de 10 em 10)
function LevelPrizeModal({ save, onClaim }) {
  const levels = pendingLevels(save);
  const top = levels[levels.length - 1];
  const kinds = levels.map(levelKind);
  const best = kinds.includes('big') ? 'big' : kinds.includes('mid') ? 'mid' : 'small';
  const big = nextBigLevel(top, balance);
  return (
    <Modal title={t('level.title', { n: top })} onClose={onClaim} width={500}>
      <div style={{ textAlign: 'center' }}>
        <PixelIcon name={best === 'small' ? 'coin' : best === 'mid' ? 'gem' : 'chest'} size={88} />
        <p>
          <b>{levels.length > 1 ? t('level.many', { n: levels.length }) : t(`level.${best}`)}</b>
        </p>
        <div style={{ display: 'flex', justifyContent: 'center', margin: '10px 0 14px' }}>
          <RewardList r={totalReward(levels)} />
        </div>
        {big && <p className="bl-label">{t('level.nextBig', { n: big })}</p>}
        <Button variant="primary" onClick={onClaim}>
          {t('level.claim')}
        </Button>
      </div>
    </Modal>
  );
}
