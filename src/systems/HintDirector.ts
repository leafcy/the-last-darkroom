// Req 11: Hint director — pure logic, no Phaser imports.
import {
  HINT_FAILS_T1,
  HINT_IDLE_T1_S,
  HINT_FAILS_T3,
  HINT_FAILS_T4,
  HINT_IDLE_T2_S,
  HINT_IDLE_T3_S,
} from '../config/tuning';

export type HintTier = 1 | 2 | 3 | 4;

export interface HintEvent {
  tier: HintTier;
  stepId: string;
}

export interface StepHintState {
  stepId: string;
  idleTime: number;    // seconds since last player input
  failCount: number;
  tier: HintTier;
  t1Sent: boolean;
  t2Sent: boolean;
  t3Sent: boolean;
  t4Sent: boolean;
}

function fresh(stepId: string): StepHintState {
  return { stepId, idleTime: 0, failCount: 0, tier: 1, t1Sent: false, t2Sent: false, t3Sent: false, t4Sent: false };
}

export class HintDirector {
  private stepState: StepHintState | null = null;
  private pendingEvents: HintEvent[] = [];

  /** Start tracking a new step. Req 11.1 */
  startStep(stepId: string): void {
    this.stepState = fresh(stepId);
    this.pendingEvents = [];
  }

  /** Call on every player input to reset idle timer. */
  onPlayerInput(): void {
    if (!this.stepState) return;
    this.stepState.idleTime = 0;
  }

  /** Record a failed attempt. Req 11.3, 11.4 */
  onFail(): void {
    if (!this.stepState) return;
    this.stepState.failCount += 1;
  }

  /** Advance idle timer and emit any due hint events. Req 11.2–11.4 */
  tick(dt: number): HintEvent[] {
    if (!this.stepState) return [];
    const s = this.stepState;
    s.idleTime += dt;

    const events: HintEvent[] = [];

    // Tier 1: the shared outline appears only after a pause or a first miss, never by default.
    if (!s.t1Sent && (s.idleTime >= HINT_IDLE_T1_S || s.failCount >= HINT_FAILS_T1)) {
      s.t1Sent = true;
      events.push({ tier: 1, stepId: s.stepId });
    }

    if (!s.t2Sent && s.idleTime >= HINT_IDLE_T2_S) {
      s.t2Sent = true;
      s.tier = Math.max(s.tier, 2) as HintTier; // never lower a tier already reached
      events.push({ tier: 2, stepId: s.stepId });
    }

    const t3ByFail = s.failCount >= HINT_FAILS_T3;
    const t3ByIdle = s.idleTime >= HINT_IDLE_T3_S;
    if (!s.t3Sent && (t3ByFail || t3ByIdle)) {
      s.t3Sent = true;
      s.tier = Math.max(s.tier, 3) as HintTier;
      events.push({ tier: 3, stepId: s.stepId });
    }

    if (!s.t4Sent && s.failCount >= HINT_FAILS_T4) {
      s.t4Sent = true;
      s.tier = Math.max(s.tier, 4) as HintTier;
      events.push({ tier: 4, stepId: s.stepId });
    }

    return events;
  }

  /** Reset when step is completed. Req 11.6 */
  completeStep(): void {
    this.stepState = null;
  }

  currentTier(): HintTier {
    return this.stepState?.tier ?? 1;
  }
}
