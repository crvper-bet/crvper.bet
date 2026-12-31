export type GameId =
  | 'orbital-surge'
  | 'helios-pendulum'
  | 'roller-spin-777'
  | 'hyperion-pillar'
  | 'chronos-vault'
  | 'tectonic-ridge'
  | 'prism-foundry'
  | 'aether-astrolabe'
  | 'cipher-roulette'
  | 'titan-baccarat-3d';

export type ControlActionId =
  | 'PLACE_BET'
  | 'CANCEL'
  | 'CASH_OUT'
  | 'SPIN_777'
  | 'MAX_BET'
  | 'LAUNCH'
  | 'BANK'
  | 'REFRACT'
  | 'ROLL'
  | 'DEAL';

export type RoundPhase =
  | 'IDLE'
  | 'BETTING'
  | 'ACTIVE'
  | 'RESOLVING'
  | 'SETTLED'
  | 'ERROR';

export type GameCategory =
  | 'crash'
  | 'physics'
  | 'grid'
  | 'dice-wheel'
  | 'table-arcade';

export interface ProvablyFairPayload {
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  cursor?: number;
}

export interface BetRequest {
  idempotencyKey: string;
  gameId: GameId;
  stakeInr: number;
  clientSeed: string;
  nonce: number;
  modeParams: Record<string, number | string | boolean>;
  autoCashoutMultiplier?: number;
}

export interface PayoutResult {
  stake: number;
  multiplier: number;
  profit: number;
  totalPayout: number;
  capped: boolean;
}

export interface SettlementReceipt {
  betId: string;
  idempotencyKey: string;
  gameId: GameId;
  stakeInr: number;
  multiplier: number;
  profitInr: number;
  totalPayoutInr: number;
  capped: boolean;
  serverSeedRevealed?: string;
  verifiedHash: boolean;
  settledAtIso: string;
  source: 'live' | 'background-reconcile';
  summary?: string;
}

export interface ReservationRecord {
  betId: string;
  idempotencyKey: string;
  userId: string;
  gameId: GameId;
  stakeInr: number;
  clientSeed: string;
  serverSeed: string;
  serverSeedHash: string;
  nonce: number;
  modeParams: Record<string, number | string | boolean>;
  status: 'RESERVED' | 'COMMITTED' | 'SETTLED' | 'CANCELLED';
  committedMultiplier?: number;
  committedSummary?: string;
  reservedAtIso: string;
  receipt?: SettlementReceipt;
}

export interface GuardrailConfig {
  enabled: boolean;
  maxRounds: number;
  stopOnProfitInr: number;
  stopOnLossInr: number;
  onWinMultiplier: number;
  onLossMultiplier: number;
  baseStakeInr: number;
  maxConsecutiveErrors: number;
}

export interface GuardrailState {
  roundsPlayed: number;
  netProfitInr: number;
  currentStakeInr: number;
  consecutiveErrors: number;
  haltedReason: string | null;
}

export interface GameLobbyEntry {
  id: GameId;
  name: string;
  category: GameCategory;
  tagline: string;
  rtpLabel: string;
  volatility: 'Low' | 'Medium' | 'High' | 'Configurable';
  minStakeInr: number;
  maxPayoutInr: number;
  maxMultiplierLabel: string;
  accentHex: string;
  badgeText: string;
}

export interface RendererStatePayload {
  phase: RoundPhase;
  elapsedSec: number;
  multiplier: number;
  progress: number;
  secondaryValue: number;
  accentHex?: string;
  activeLabel?: string;
  gridStates?: readonly number[];
  pathHistory?: readonly number[];
}

export interface RendererEvent {
  type:
    | 'bet_placed'
    | 'tick'
    | 'step_safe'
    | 'cashout'
    | 'bust'
    | 'bumper_hit'
    | 'spin_start'
    | 'spin_stop'
    | 'deal_card'
    | 'reset';
  intensity?: number;
  index?: number;
  value?: number;
  label?: string;
}

export interface GameRendererAdapter {
  readonly kind: 'webgl2' | 'canvas2d' | 'headless';
  mount(canvas: HTMLCanvasElement | null, gameId: GameId): void;
  resize(width: number, height: number, dpr: number): void;
  setPhase(payload: RendererStatePayload): void;
  stepFrame(dtSec: number): void;
  triggerEvent(event: RendererEvent): void;
  dispose(): void;
}
