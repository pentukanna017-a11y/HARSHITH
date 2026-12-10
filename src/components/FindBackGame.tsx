import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';
type DifficultyMode = 'STANDARD' | 'RUSH';

interface FindBackGameProps {
  open: boolean;
  onClose: () => void;
}

interface FallingEntity {
  id: number;
  kind: 'item' | 'hazard' | 'desk' | 'shield';
  lane: number;
  y: number;
  speed: number;
  label: string;
  symbol: string;
  color: string;
  w: number;
  h: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface FloatingBanner {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

const LANES = 4;
const MAX_SATCHEL = 3;
const STORAGE_BEST_KEY = 'fb_courier_best_v1';
const STORAGE_STREAK_KEY = 'fb_courier_best_streak_v1';

const LOST_ITEM_TYPES = [
  { label: 'Wallet', symbol: '👛', color: '#38BDF8' },
  { label: 'Keys', symbol: '🔑', color: '#FBBF24' },
  { label: 'Earbuds', symbol: '🎧', color: '#A78BFA' },
  { label: 'Phone', symbol: '📱', color: '#34D399' },
  { label: 'Backpack', symbol: '🎒', color: '#FB7185' },
  { label: 'ID Card', symbol: '🪪', color: '#22D3EE' },
];

const HAZARD_TYPES = [
  { label: 'Book Cart', symbol: '🛒', color: '#EF4444' },
  { label: 'Spill', symbol: '☕', color: '#F97316' },
  { label: 'Scooter', symbol: '🛴', color: '#DC2626' },
];

export function FindBackGame({ open, onClose }: FindBackGameProps) {
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [difficulty, setDifficulty] = useState<DifficultyMode>('STANDARD');
  const [muted, setMuted] = useState(false);

  // React HUD snapshot synced cleanly without flooding frames
  const [hud, setHud] = useState({
    score: 0,
    hp: 3,
    satchel: 0,
    combo: 1,
    wave: 1,
    returned: 0,
    shielded: false,
  });

  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(STORAGE_BEST_KEY) || 0) || 0;
    } catch {
      return 0;
    }
  });
  const [bestStreak, setBestStreak] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(STORAGE_STREAK_KEY) || 0) || 0;
    } catch {
      return 0;
    }
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const gameStateRef = useRef<GameState>(gameState);
  gameStateRef.current = gameState;

  // Authoritative simulation ref isolated from React state
  const simRef = useRef({
    width: 900,
    height: 620,
    playerLane: 1,
    playerX: 0,
    targetX: 0,
    score: 0,
    hp: 3,
    satchel: 0,
    combo: 1,
    maxCombo: 1,
    returned: 0,
    wave: 1,
    elapsed: 0,
    spawnTimer: 0.4,
    deskTimer: 6.5,
    shieldTime: 0,
    hitstop: 0,
    shakeTime: 0,
    shakeMag: 0,
    invulnTime: 0,
    nextId: 1,
    roadOffset: 0,
    entities: [] as FallingEntity[],
    particles: [] as Particle[],
    banners: [] as FloatingBanner[],
    heldKeys: new Set<string>(),
    lastMoveCooldown: 0,
  });

  const playSfx = useCallback(
    (type: 'pickup' | 'deliver' | 'shield' | 'hit' | 'gameover') => {
      if (mutedRef.current) return;
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          void ctx.resume();
        }

        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        if (type === 'pickup') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(520, now);
          osc.frequency.exponentialRampToValueAtTime(780, now + 0.09);
          gain.gain.setValueAtTime(0.11, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
          osc.start(now);
          osc.stop(now + 0.12);
        } else if (type === 'deliver') {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(523.25, now);
          osc.frequency.setValueAtTime(659.25, now + 0.06);
          osc.frequency.setValueAtTime(783.99, now + 0.12);
          gain.gain.setValueAtTime(0.14, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
          osc.start(now);
          osc.stop(now + 0.25);
        } else if (type === 'shield') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(440, now);
          osc.frequency.exponentialRampToValueAtTime(880, now + 0.18);
          gain.gain.setValueAtTime(0.12, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
          osc.start(now);
          osc.stop(now + 0.21);
        } else if (type === 'hit') {
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(180, now);
          osc.frequency.exponentialRampToValueAtTime(65, now + 0.18);
          gain.gain.setValueAtTime(0.15, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
          osc.start(now);
          osc.stop(now + 0.21);
        } else if (type === 'gameover') {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(300, now);
          osc.frequency.exponentialRampToValueAtTime(110, now + 0.42);
          gain.gain.setValueAtTime(0.16, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
          osc.start(now);
          osc.stop(now + 0.46);
        }
      } catch {
        // Ignore audio context restriction errors gracefully
      }
    },
    []
  );

  const laneCenterX = useCallback((lane: number, canvasWidth: number) => {
    const roadWidth = Math.min(540, canvasWidth * 0.84);
    const roadLeft = (canvasWidth - roadWidth) / 2;
    const laneW = roadWidth / LANES;
    return roadLeft + laneW * lane + laneW / 2;
  }, []);

  const resetAndStartGame = useCallback(
    (mode: DifficultyMode = difficulty) => {
      const s = simRef.current;
      s.playerLane = 1;
      s.playerX = laneCenterX(1, s.width);
      s.targetX = s.playerX;
      s.score = 0;
      s.hp = 3;
      s.satchel = 0;
      s.combo = 1;
      s.maxCombo = 1;
      s.returned = 0;
      s.wave = 1;
      s.elapsed = 0;
      s.spawnTimer = 0.4;
      s.deskTimer = mode === 'RUSH' ? 5.2 : 6.5;
      s.shieldTime = 0;
      s.hitstop = 0;
      s.shakeTime = 0;
      s.shakeMag = 0;
      s.invulnTime = 0;
      s.roadOffset = 0;
      s.entities = [];
      s.particles = [];
      s.banners = [];
      s.heldKeys.clear();
      s.lastMoveCooldown = 0;

      setHud({
        score: 0,
        hp: 3,
        satchel: 0,
        combo: 1,
        wave: 1,
        returned: 0,
        shielded: false,
      });
      setGameState('PLAYING');
    },
    [difficulty, laneCenterX]
  );

  const shiftLane = useCallback(
    (delta: number) => {
      const s = simRef.current;
      if (gameStateRef.current !== 'PLAYING') return;
      const nextLane = Math.max(0, Math.min(LANES - 1, s.playerLane + delta));
      if (nextLane !== s.playerLane) {
        s.playerLane = nextLane;
        s.targetX = laneCenterX(nextLane, s.width);
      }
    },
    [laneCenterX]
  );

  // Pause and clear input cleanly on window blur or hide
  useEffect(() => {
    if (!open) return;
    function handleBlur() {
      simRef.current.heldKeys.clear();
      if (gameStateRef.current === 'PLAYING') {
        setGameState('PAUSED');
      }
    }
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleBlur);
    return () => {
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleBlur);
    };
  }, [open]);

  // Keyboard controls (edge-triggered lane steps + Start/Pause/Esc)
  useEffect(() => {
    if (!open) return;

    function onKeyDown(e: KeyboardEvent) {
      const key = e.key.toLowerCase();
      if (gameStateRef.current === 'TITLE_MENU') {
        if (key === 'enter' || key === ' ') {
          e.preventDefault();
          resetAndStartGame();
        } else if (key === 'escape') {
          e.preventDefault();
          onClose();
        }
        return;
      }

      if (gameStateRef.current === 'GAME_OVER') {
        if (key === 'enter' || key === ' ' || key === 'r') {
          e.preventDefault();
          resetAndStartGame();
        } else if (key === 'escape') {
          e.preventDefault();
          onClose();
        }
        return;
      }

      if (key === 'escape' || key === 'p') {
        e.preventDefault();
        setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : 'PLAYING'));
        return;
      }

      if (gameStateRef.current !== 'PLAYING') return;

      if (!e.repeat) {
        if (key === 'arrowleft' || key === 'a') {
          e.preventDefault();
          shiftLane(-1);
        } else if (key === 'arrowright' || key === 'd') {
          e.preventDefault();
          shiftLane(1);
        }
      }
      simRef.current.heldKeys.add(key);
    }

    function onKeyUp(e: KeyboardEvent) {
      simRef.current.heldKeys.delete(e.key.toLowerCase());
    }

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [open, onClose, resetAndStartGame, shiftLane]);

  // Canvas resize observer + 60fps simulation & render loop
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    function syncSize() {
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      simRef.current.width = w;
      simRef.current.height = h;
      simRef.current.targetX = laneCenterX(simRef.current.playerLane, w);
      if (simRef.current.playerX === 0) {
        simRef.current.playerX = simRef.current.targetX;
      }
    }

    syncSize();
    window.addEventListener('resize', syncSize);

    let rafId = 0;
    let lastTs = performance.now();
    let hudTick = 0;

    function addBurst(x: number, y: number, color: string, count = 14) {
      const s = simRef.current;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const spd = 70 + Math.random() * 190;
        s.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0.45 + Math.random() * 0.25,
          maxLife: 0.7,
          color,
          size: 3 + Math.random() * 3,
        });
      }
    }

    function step(now: number) {
      const rawDt = (now - lastTs) / 1000;
      lastTs = now;
      const dt = Math.min(rawDt, 0.05);

      const s = simRef.current;
      const w = s.width;
      const h = s.height;
      const dpr = canvas ? canvas.width / Math.max(1, w) : 1;

      if (gameStateRef.current === 'PLAYING') {
        if (s.hitstop > 0) {
          s.hitstop -= dt;
        } else {
          const speedScale =
            (difficulty === 'RUSH' ? 1.28 : 1) * (1 + Math.min(1.15, s.elapsed * 0.015));

          s.elapsed += dt;
          s.wave = 1 + Math.floor(s.elapsed / 18);
          s.roadOffset = (s.roadOffset + 290 * speedScale * dt) % 64;
          if (s.shieldTime > 0) s.shieldTime = Math.max(0, s.shieldTime - dt);
          if (s.invulnTime > 0) s.invulnTime = Math.max(0, s.invulnTime - dt);
          if (s.shakeTime > 0) s.shakeTime = Math.max(0, s.shakeTime - dt);

          // Held key continuous glide step every 165ms
          s.lastMoveCooldown = Math.max(0, s.lastMoveCooldown - dt);
          if (s.lastMoveCooldown === 0) {
            if (s.heldKeys.has('arrowleft') || s.heldKeys.has('a')) {
              if (s.playerLane > 0) {
                s.playerLane -= 1;
                s.targetX = laneCenterX(s.playerLane, w);
                s.lastMoveCooldown = 0.16;
              }
            } else if (s.heldKeys.has('arrowright') || s.heldKeys.has('d')) {
              if (s.playerLane < LANES - 1) {
                s.playerLane += 1;
                s.targetX = laneCenterX(s.playerLane, w);
                s.lastMoveCooldown = 0.16;
              }
            }
          }

          // Smooth exponential interpolation toward target lane center
          s.playerX += (s.targetX - s.playerX) * Math.min(1, dt * 16);

          // Spawn Custody Desk periodically so players can bank carried items
          s.deskTimer -= dt;
          if (s.deskTimer <= 0) {
            s.deskTimer = difficulty === 'RUSH' ? 5.0 : 6.4;
            const deskLane = Math.floor(Math.random() * LANES);
            s.entities.push({
              id: s.nextId++,
              kind: 'desk',
              lane: deskLane,
              y: -70,
              speed: 235 * speedScale,
              label: 'Custody Desk',
              symbol: 'QR',
              color: '#10B981',
              w: 84,
              h: 58,
            });
          }

          // Spawn lost items, hazards & occasional QR shield power-up
          s.spawnTimer -= dt;
          if (s.spawnTimer <= 0) {
            s.spawnTimer = Math.max(0.32, (difficulty === 'RUSH' ? 0.65 : 0.82) - s.elapsed * 0.004);
            const lane = Math.floor(Math.random() * LANES);
            const roll = Math.random();
            if (roll < 0.08) {
              s.entities.push({
                id: s.nextId++,
                kind: 'shield',
                lane,
                y: -50,
                speed: 245 * speedScale,
                label: 'QR Shield',
                symbol: '🛡️',
                color: '#F59E0B',
                w: 50,
                h: 50,
              });
            } else if (roll < 0.56) {
              const item = LOST_ITEM_TYPES[Math.floor(Math.random() * LOST_ITEM_TYPES.length)];
              s.entities.push({
                id: s.nextId++,
                kind: 'item',
                lane,
                y: -50,
                speed: (240 + Math.random() * 45) * speedScale,
                label: item.label,
                symbol: item.symbol,
                color: item.color,
                w: 52,
                h: 52,
              });
            } else {
              const haz = HAZARD_TYPES[Math.floor(Math.random() * HAZARD_TYPES.length)];
              s.entities.push({
                id: s.nextId++,
                kind: 'hazard',
                lane,
                y: -55,
                speed: (265 + Math.random() * 55) * speedScale,
                label: haz.label,
                symbol: haz.symbol,
                color: haz.color,
                w: 54,
                h: 54,
              });
            }
          }

          const playerY = h - 94;
          const playerR = 26;

          const remaining: FallingEntity[] = [];
          for (const ent of s.entities) {
            ent.y += ent.speed * dt;
            const entX = laneCenterX(ent.lane, w);
            const dx = Math.abs(entX - s.playerX);
            const dy = Math.abs(ent.y - playerY);

            const hitW = ent.w * 0.45 + playerR;
            const hitH = ent.h * 0.45 + playerR;

            if (dx < hitW && dy < hitH) {
              if (ent.kind === 'item') {
                if (s.satchel < MAX_SATCHEL) {
                  s.satchel += 1;
                  s.score += 25 * s.combo;
                  playSfx('pickup');
                  addBurst(entX, ent.y, ent.color, 10);
                  s.banners.push({
                    x: entX,
                    y: ent.y - 16,
                    text: `+${25 * s.combo} ${ent.label}`,
                    color: '#38BDF8',
                    life: 0.75,
                  });
                } else {
                  s.score += 10;
                  s.banners.push({
                    x: entX,
                    y: ent.y - 16,
                    text: 'Bag full (3/3) — Find Desk!',
                    color: '#FBBF24',
                    life: 0.85,
                  });
                }
                continue;
              }

              if (ent.kind === 'desk') {
                if (s.satchel > 0) {
                  const delivered = s.satchel;
                  const pts = delivered * 100 * s.combo;
                  s.score += pts;
                  s.returned += delivered;
                  s.combo = Math.min(5, s.combo + 1);
                  s.maxCombo = Math.max(s.maxCombo, s.combo);
                  s.satchel = 0;
                  playSfx('deliver');
                  addBurst(entX, ent.y, '#10B981', 20);
                  s.banners.push({
                    x: entX,
                    y: ent.y - 18,
                    text: `Returned ${delivered}! +${pts}`,
                    color: '#34D399',
                    life: 0.95,
                  });
                } else {
                  s.score += 15;
                  playSfx('pickup');
                  s.banners.push({
                    x: entX,
                    y: ent.y - 14,
                    text: 'Desk Ready (+15)',
                    color: '#34D399',
                    life: 0.65,
                  });
                }
                continue;
              }

              if (ent.kind === 'shield') {
                s.shieldTime = 6.0;
                s.score += 50;
                playSfx('shield');
                addBurst(entX, ent.y, '#F59E0B', 16);
                s.banners.push({
                  x: entX,
                  y: ent.y - 18,
                  text: 'QR Shield 6s!',
                  color: '#FBBF24',
                  life: 0.85,
                });
                continue;
              }

              if (ent.kind === 'hazard') {
                if (s.shieldTime > 0) {
                  s.score += 40;
                  playSfx('pickup');
                  addBurst(entX, ent.y, '#F59E0B', 12);
                  s.banners.push({
                    x: entX,
                    y: ent.y - 16,
                    text: 'Shielded! +40',
                    color: '#FBBF24',
                    life: 0.7,
                  });
                  continue;
                }

                if (s.invulnTime <= 0) {
                  s.hp -= 1;
                  s.combo = 1;
                  s.hitstop = 0.065;
                  s.shakeTime = 0.25;
                  s.shakeMag = 9;
                  s.invulnTime = 1.1;
                  addBurst(s.playerX, playerY, '#EF4444', 18);
                  s.banners.push({
                    x: s.playerX,
                    y: playerY - 24,
                    text: '-1 Stamina!',
                    color: '#FB7185',
                    life: 0.8,
                  });

                  if (s.hp <= 0) {
                    playSfx('gameover');
                    setGameState('GAME_OVER');
                    try {
                      const prevBest = Number(localStorage.getItem(STORAGE_BEST_KEY) || 0);
                      if (s.score > prevBest) {
                        localStorage.setItem(STORAGE_BEST_KEY, String(s.score));
                        setBestScore(s.score);
                      }
                      const prevStreak = Number(localStorage.getItem(STORAGE_STREAK_KEY) || 0);
                      if (s.maxCombo > prevStreak) {
                        localStorage.setItem(STORAGE_STREAK_KEY, String(s.maxCombo));
                        setBestStreak(s.maxCombo);
                      }
                    } catch {
                      // ignore storage error
                    }
                  } else {
                    playSfx('hit');
                  }
                }
                continue;
              }
            }

            if (ent.y < h + 80) {
              remaining.push(ent);
            }
          }
          s.entities = remaining;

          // Particles & floating score popups
          s.particles = s.particles
            .map((p) => ({
              ...p,
              x: p.x + p.vx * dt,
              y: p.y + p.vy * dt,
              life: p.life - dt,
            }))
            .filter((p) => p.life > 0);

          s.banners = s.banners
            .map((b) => ({
              ...b,
              y: b.y - 46 * dt,
              life: b.life - dt,
            }))
            .filter((b) => b.life > 0);
        }

        hudTick += dt;
        if (hudTick >= 0.08 || s.hp <= 0) {
          hudTick = 0;
          setHud({
            score: s.score,
            hp: Math.max(0, s.hp),
            satchel: s.satchel,
            combo: s.combo,
            wave: s.wave,
            returned: s.returned,
            shielded: s.shieldTime > 0,
          });
        }
      }

      // Draw crisp Canvas frame (60-30-10 color discipline)
      if (ctx) {
        ctx.save();
        ctx.scale(dpr, dpr);

        if (s.shakeTime > 0) {
          const mag = s.shakeMag * (s.shakeTime / 0.25);
          ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
        }

        // 60% Dominant Arena Background
        ctx.fillStyle = '#091224';
        ctx.fillRect(0, 0, w, h);

        const roadWidth = Math.min(540, w * 0.84);
        const roadLeft = (w - roadWidth) / 2;
        const laneW = roadWidth / LANES;

        // Subtle side campus grass/pavilion border
        ctx.fillStyle = '#0D192F';
        ctx.fillRect(roadLeft - 14, 0, roadWidth + 28, h);

        // Main 4-lane corridor track
        ctx.fillStyle = '#11213D';
        ctx.fillRect(roadLeft, 0, roadWidth, h);

        // Road side edge highlights
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(roadLeft - 2, 0, 3, h);
        ctx.fillRect(roadLeft + roadWidth - 1, 0, 3, h);

        // Moving dashed lane dividers
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.26)';
        ctx.lineWidth = 2;
        ctx.setLineDash([28, 36]);
        ctx.lineDashOffset = -s.roadOffset;
        for (let i = 1; i < LANES; i++) {
          const lx = roadLeft + laneW * i;
          ctx.beginPath();
          ctx.moveTo(lx, 0);
          ctx.lineTo(lx, h);
          ctx.stroke();
        }
        ctx.setLineDash([]);

        // Draw entities
        for (const ent of s.entities) {
          const ex = laneCenterX(ent.lane, w);
          if (ent.kind === 'desk') {
            ctx.fillStyle = '#064E3B';
            ctx.strokeStyle = '#10B981';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.roundRect(ex - ent.w / 2, ent.y - ent.h / 2, ent.w, ent.h, 10);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#ECFDF5';
            ctx.font = '700 11px "Montserrat", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('DROP DESK', ex, ent.y - 8);
            ctx.fillStyle = '#34D399';
            ctx.font = '700 10px "JetBrains Mono", monospace';
            ctx.fillText('QR RETURN', ex, ent.y + 10);
          } else if (ent.kind === 'hazard') {
            ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
            ctx.strokeStyle = '#EF4444';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(ex - 26, ent.y - 26, 52, 52, 12);
            ctx.fill();
            ctx.stroke();

            ctx.font = '26px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(ent.symbol, ex, ent.y + 1);
          } else if (ent.kind === 'shield') {
            ctx.fillStyle = 'rgba(245, 158, 11, 0.24)';
            ctx.strokeStyle = '#FBBF24';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(ex, ent.y, 24, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.font = '24px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('🛡️', ex, ent.y + 1);
          } else {
            // Lost item pickup tag
            ctx.fillStyle = '#1E293B';
            ctx.strokeStyle = ent.color;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(ex - 24, ent.y - 24, 48, 48, 12);
            ctx.fill();
            ctx.stroke();

            ctx.font = '24px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(ent.symbol, ex, ent.y + 1);
          }
        }

        // Draw player Courier avatar
        const py = h - 94;
        const blink = s.invulnTime > 0 && Math.floor(s.invulnTime * 16) % 2 === 0;
        if (!blink) {
          if (s.shieldTime > 0) {
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(s.playerX, py, 36, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.fillStyle = '#2563EB';
          ctx.strokeStyle = '#93C5FD';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.roundRect(s.playerX - 24, py - 24, 48, 48, 14);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 13px "Bricolage Grotesque", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('FB', s.playerX, py - 5);

          // Satchel pips beneath player
          for (let i = 0; i < MAX_SATCHEL; i++) {
            const px = s.playerX - 14 + i * 14;
            ctx.fillStyle = i < s.satchel ? '#34D399' : '#334155';
            ctx.beginPath();
            ctx.arc(px, py + 13, 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Draw particles
        for (const p of s.particles) {
          ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Draw floating banners
        for (const b of s.banners) {
          ctx.globalAlpha = Math.max(0, Math.min(1, b.life * 1.4));
          ctx.fillStyle = b.color;
          ctx.font = '700 13px "Montserrat", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(b.text, b.x, b.y);
        }
        ctx.globalAlpha = 1;

        ctx.restore();
      }

      rafId = requestAnimationFrame(step);
    }

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', syncSize);
    };
  }, [open, difficulty, laneCenterX, playSfx]);

  function handleCanvasPointer(clientX: number) {
    if (gameState !== 'PLAYING') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const relX = clientX - rect.left;
    const roadWidth = Math.min(540, rect.width * 0.84);
    const roadLeft = (rect.width - roadWidth) / 2;
    const laneW = roadWidth / LANES;
    const clickedLane = Math.max(0, Math.min(LANES - 1, Math.floor((relX - roadLeft) / laneW)));
    simRef.current.playerLane = clickedLane;
    simRef.current.targetX = laneCenterX(clickedLane, simRef.current.width);
  }

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="FindBack Campus Courier Game"
      className="fixed inset-0 z-50 bg-[#091224] text-white overflow-hidden select-none"
    >
      {/* Full-Viewport Dedicated 60fps Game Canvas */}
      <canvas
        ref={canvasRef}
        onPointerDown={(e) => handleCanvasPointer(e.clientX)}
        className="block w-full h-full touch-none cursor-crosshair"
      />

      {/* Minimal Floating Active HUD (<12% viewport, non-blocking) */}
      {gameState === 'PLAYING' && (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-20 px-4 sm:px-6 pt-3 flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 rounded-xl border border-slate-700/80 bg-[#0A1326]/90 backdrop-blur-md px-3.5 py-2 shadow-xl">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Score</div>
              <div className="font-mono text-base sm:text-lg font-bold text-white tabular-nums leading-tight">
                {hud.score}
              </div>
            </div>
            <div className="h-6 w-px bg-slate-700" />
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Bag</div>
              <div className="font-mono text-base sm:text-lg font-bold text-emerald-400 tabular-nums leading-tight">
                {hud.satchel}/{MAX_SATCHEL}
              </div>
            </div>
            <div className="h-6 w-px bg-slate-700" />
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Combo</div>
              <div className="font-mono text-base sm:text-lg font-bold text-amber-300 tabular-nums leading-tight">
                x{hud.combo}
              </div>
            </div>
            <div className="h-6 w-px bg-slate-700" />
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Stamina</div>
              <div
                className={`font-mono text-xs sm:text-sm font-bold tabular-nums leading-tight ${
                  hud.hp > 1 ? 'text-sky-300' : 'text-rose-400'
                }`}
              >
                HP: {hud.hp}/3 · {hud.hp > 1 ? 'STABLE' : 'LOW'}
              </div>
            </div>
            {hud.shielded && (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 border border-amber-400/50 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                <ShieldCheck className="w-3.5 h-3.5" />
                Shield
              </span>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Unmute game audio' : 'Mute game audio'}
              className="w-10 h-10 rounded-xl border border-slate-700 bg-[#0A1326]/90 hover:bg-slate-800 flex items-center justify-center text-slate-200 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setGameState('PAUSED')}
              aria-label="Pause game"
              className="w-10 h-10 rounded-xl border border-slate-700 bg-[#0A1326]/90 hover:bg-slate-800 flex items-center justify-center text-slate-200 cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Title Screen */}
      {gameState === 'TITLE_MENU' && (
        <div className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-[#091224]/92 backdrop-blur-sm p-6 text-center">
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit game back to FindBack"
            className="fixed top-5 right-5 inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/90 hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
            Exit to FindBack
          </button>

          {/* Bespoke Inline SVG Title Lockup */}
          <div className="mb-6">
            <svg
              viewBox="0 0 360 112"
              className="w-72 sm:w-88 mx-auto drop-shadow-lg"
              role="img"
              aria-label="Campus Courier game logo"
            >
              <defs>
                <linearGradient id="ccGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#38BDF8" />
                  <stop offset="50%" stopColor="#34D399" />
                  <stop offset="100%" stopColor="#FBBF24" />
                </linearGradient>
              </defs>
              <rect
                x="10"
                y="14"
                width="340"
                height="84"
                rx="18"
                fill="#0E1B34"
                stroke="#334155"
                strokeWidth="2"
              />
              <circle cx="52" cy="56" r="22" fill="#1E3A8A" stroke="#38BDF8" strokeWidth="2.5" />
              <text
                x="52"
                y="62"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="16"
                fontWeight="800"
                fontFamily="Bricolage Grotesque, sans-serif"
              >
                FB
              </text>
              <text
                x="92"
                y="50"
                fill="url(#ccGrad)"
                fontSize="24"
                fontWeight="800"
                fontFamily="Bricolage Grotesque, sans-serif"
              >
                CAMPUS COURIER
              </text>
              <text
                x="92"
                y="74"
                fill="#94A3B8"
                fontSize="12"
                fontWeight="600"
                fontFamily="Montserrat, sans-serif"
              >
                LOST &amp; FOUND RECOVERY RUN
              </text>
            </svg>
          </div>

          <p className="text-sm text-slate-300 max-w-md mb-6 leading-relaxed">
            Pick up up to 3 lost items across the campus quad, dodge hazards, and drop your satchel
            at green QR Custody Desks to build combo multipliers.
          </p>

          {/* Pace Selector */}
          <div className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/90 p-1.5 mb-6">
            {(['STANDARD', 'RUSH'] as DifficultyMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setDifficulty(mode)}
                className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  difficulty === mode
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {mode === 'STANDARD' ? 'Standard Quad' : 'Campus Rush'}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 mb-6">
            <button
              type="button"
              onClick={() => resetAndStartGame(difficulty)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-cyan-600 to-emerald-600 hover:from-blue-500 hover:to-emerald-500 text-white px-7 py-3.5 text-sm font-bold shadow-xl shadow-blue-600/30 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Start Game
            </button>
          </div>

          {/* Local Best Summary */}
          <div className="inline-flex items-center gap-5 text-xs font-mono text-slate-300 mb-5 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              Best: {bestScore}
            </span>
            <span>Peak Combo: x{Math.max(1, bestStreak)}</span>
          </div>

          {/* Single flat control-hint line */}
          <div className="text-xs text-slate-400">
            Move: Arrow Keys / A &amp; D or Tap Lanes · Deliver at QR Desks · Pause: Esc
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {gameState === 'PAUSED' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#091224]/80 backdrop-blur-sm p-6">
          <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-[#0F1B33] p-6 text-center space-y-5 shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-white">Game Paused</h2>
            <div className="text-sm text-slate-300 font-mono tabular-nums">
              Score: {hud.score} · Items Returned: {hud.returned}
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => setGameState('PLAYING')}
                className="w-full rounded-xl bg-blue-600 hover:bg-blue-500 py-2.5 text-sm font-bold text-white cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={() => resetAndStartGame(difficulty)}
                className="w-full rounded-xl border border-slate-600 bg-slate-800 hover:bg-slate-700 py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-xl border border-slate-700 bg-transparent hover:bg-slate-800 py-2.5 text-sm font-semibold text-slate-300 cursor-pointer"
              >
                Exit to FindBack
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {gameState === 'GAME_OVER' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#091224]/85 backdrop-blur-sm p-6">
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0F1B33] p-7 text-center space-y-5 shadow-2xl">
            <div>
              <div className="text-xs font-bold text-amber-400 uppercase tracking-wider mb-1">
                Shift Complete
              </div>
              <h2 className="font-display text-3xl font-extrabold text-white">Run Summary</h2>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl border border-slate-700 bg-slate-900/70 p-3">
                <div className="text-[11px] text-slate-400">Final Score</div>
                <div className="font-mono text-xl font-bold text-sky-400 tabular-nums mt-0.5">
                  {hud.score}
                </div>
              </div>
              <div className="rounded-xl border border-slate-700 bg-slate-900/70 p-3">
                <div className="text-[11px] text-slate-400">Returned</div>
                <div className="font-mono text-xl font-bold text-emerald-400 tabular-nums mt-0.5">
                  {hud.returned}
                </div>
              </div>
              <div className="rounded-xl border border-slate-700 bg-slate-900/70 p-3">
                <div className="text-[11px] text-slate-400">Best Score</div>
                <div className="font-mono text-xl font-bold text-amber-300 tabular-nums mt-0.5">
                  {Math.max(bestScore, hud.score)}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => resetAndStartGame(difficulty)}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-emerald-600 hover:from-blue-500 hover:to-emerald-500 py-3 text-sm font-bold text-white cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Play Again
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-xl border border-slate-600 bg-slate-800 hover:bg-slate-700 py-3 text-sm font-semibold text-slate-200 cursor-pointer"
              >
                Exit to FindBack
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
