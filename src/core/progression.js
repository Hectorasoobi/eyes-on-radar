// War Thunder-style Research Point (RP) progression manager persisted in localStorage.
// Tracks selected aircraft, active research target, unlocked modifications/aircraft, and Free RP.

import { AIRCRAFT_CATALOG, RESEARCH_TREE, TECH_TREE_LAYOUT } from '../config.js';
import { eventBus } from './eventBus.js';

const STORAGE_KEY = 'eyes_on_radar_save_v4';

function createDefaultSave() {
  return {
    selectedAircraftId: 'bf109_g14',
    activeResearchId: 'fuselage_repair',
    freeRp: 0,
    totalRpEarned: 0,
    missionsCompleted: 0,
    progress: {},
    unlocked: {},
    customization: {
      schemeId: 'standard',
      tailBand: false,
      wingEmblem: false,
    },
    dailyStats: {
      targetsDestroyed: 0,
      sortiesCompleted: 0,
      paintCustomized: false,
    },
  };
}

export class ProgressionManager {
  constructor() {
    this.state = this.load();
    this.inspectedAircraftId = null;
    this.ensureValidActiveResearch();
  }

  load() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw);
      const defaults = createDefaultSave();
      return {
        ...defaults,
        ...parsed,
        progress: { ...(parsed.progress || {}) },
        unlocked: { ...(parsed.unlocked || {}) },
        customization: { ...defaults.customization, ...(parsed.customization || {}) },
        dailyStats: { ...defaults.dailyStats, ...(parsed.dailyStats || {}) },
      };
    } catch {
      return createDefaultSave();
    }
  }

  save() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage failures cleanly
    }
    eventBus.emit('progression:updated', this.getSnapshot());
  }

  reset() {
    this.state = createDefaultSave();
    this.ensureValidActiveResearch();
    this.save();
  }

  getNode(id) {
    return RESEARCH_TREE.find((item) => item.id === id) || null;
  }

  isUnlocked(id) {
    return Boolean(this.state.unlocked[id]);
  }

  getProgress(id) {
    const node = this.getNode(id);
    if (!node) return 0;
    if (this.isUnlocked(id)) return node.rpCost;
    return Math.min(this.state.progress[id] || 0, node.rpCost);
  }

  canResearch(id) {
    const node = this.getNode(id);
    if (!node || this.isUnlocked(id)) return false;
    if (node.requires && !this.isUnlocked(node.requires)) return false;
    const prevAircraft = this.getPrevAircraftId(node.unlocksAircraftId || id);
    if (prevAircraft && !this.isAircraftUnlocked(prevAircraft)) return false;
    return true;
  }

  // Tech-tree prerequisite aircraft (drives the vertical arrow + lock state)
  getPrevAircraftId(aircraftId) {
    for (const list of Object.values(TECH_TREE_LAYOUT)) {
      const hit = list.find((e) => e.id === aircraftId);
      if (hit) return hit.prev || null;
    }
    return null;
  }

  setActiveResearch(id) {
    if (!this.canResearch(id)) return false;
    this.state.activeResearchId = id;
    this.save();
    return true;
  }

  ensureValidActiveResearch() {
    if (this.state.activeResearchId && this.canResearch(this.state.activeResearchId)) {
      return;
    }
    const nextAvailable = RESEARCH_TREE.find((n) => this.canResearch(n.id));
    this.state.activeResearchId = nextAvailable ? nextAvailable.id : null;
  }

  applyMissionRp(baseRp, completedMission = true) {
    const bonuses = this.getRadarBonuses();
    const earnedRp = Math.round(baseRp * bonuses.rpBonusMult);
    this.state.totalRpEarned += earnedRp;
    if (completedMission) {
      this.state.missionsCompleted += 1;
      this.state.dailyStats.sortiesCompleted = (this.state.dailyStats.sortiesCompleted || 0) + 1;
    }

    this.ensureValidActiveResearch();
    const targetId = this.state.activeResearchId;

    if (!targetId) {
      this.state.freeRp += earnedRp;
      this.save();
      return {
        earnedRp,
        targetNode: null,
        beforeRp: 0,
        afterRp: 0,
        unlockedNode: null,
        overflowRp: earnedRp,
      };
    }

    const node = this.getNode(targetId);
    const beforeRp = this.getProgress(targetId);
    const needed = node.rpCost - beforeRp;

    let unlockedNode = null;
    let overflowRp = 0;

    if (earnedRp >= needed) {
      this.state.progress[targetId] = node.rpCost;
      this.state.unlocked[targetId] = true;
      unlockedNode = node;
      overflowRp = earnedRp - needed;
      this.state.freeRp += overflowRp;
      this.ensureValidActiveResearch();
    } else {
      this.state.progress[targetId] = beforeRp + earnedRp;
    }

    this.save();

    return {
      earnedRp,
      targetNode: node,
      beforeRp,
      afterRp: this.getProgress(targetId),
      unlockedNode,
      overflowRp,
    };
  }

  investFreeRp(id) {
    if (!this.canResearch(id) || this.state.freeRp <= 0) return null;
    const node = this.getNode(id);
    const beforeRp = this.getProgress(id);
    const needed = node.rpCost - beforeRp;
    const spent = Math.min(this.state.freeRp, needed);

    this.state.freeRp -= spent;
    this.state.progress[id] = beforeRp + spent;

    let unlocked = false;
    if (this.state.progress[id] >= node.rpCost) {
      this.state.progress[id] = node.rpCost;
      this.state.unlocked[id] = true;
      unlocked = true;
      if (this.state.activeResearchId === id) {
        this.ensureValidActiveResearch();
      }
    }

    this.save();
    return { node, spent, unlocked };
  }

  isAircraftUnlocked(aircraftId) {
    const spec = AIRCRAFT_CATALOG[aircraftId];
    if (!spec) return false;
    if (spec.unlockedByDefault) return true;
    return spec.researchId ? this.isUnlocked(spec.researchId) : false;
  }

  selectAircraft(aircraftId) {
    if (!this.isAircraftUnlocked(aircraftId)) return false;
    this.state.selectedAircraftId = aircraftId;
    this.inspectedAircraftId = null;
    this.save();
    return true;
  }

  // Free 3D inspection & Test Flight preview for any aircraft (even locked) without changing owned selection
  setInspectedAircraft(aircraftId) {
    if (!AIRCRAFT_CATALOG[aircraftId]) return false;
    this.inspectedAircraftId = aircraftId;
    eventBus.emit('progression:updated', this.getSnapshot());
    return true;
  }

  getInspectedAircraft() {
    if (this.inspectedAircraftId && AIRCRAFT_CATALOG[this.inspectedAircraftId]) {
      return AIRCRAFT_CATALOG[this.inspectedAircraftId];
    }
    return this.getSelectedAircraft();
  }

  getSelectedAircraft() {
    const id = this.isAircraftUnlocked(this.state.selectedAircraftId)
      ? this.state.selectedAircraftId
      : 'bf109_g14';
    return AIRCRAFT_CATALOG[id];
  }

  getRadarBonuses() {
    const bonuses = {
      rangeMult: 1.0,
      sweepMult: 1.0,
      blipFadeBonus: 0,
      iffIntel: false,
      reticleAssistMult: 1.0,
      rpBonusMult: 1.0,
    };

    for (const node of RESEARCH_TREE) {
      if (!this.isUnlocked(node.id) || !node.effects) continue;
      if (node.effects.radarRangeMult) bonuses.rangeMult *= node.effects.radarRangeMult;
      if (node.effects.radarSweepMult) bonuses.sweepMult *= node.effects.radarSweepMult;
      if (node.effects.blipFadeBonus) bonuses.blipFadeBonus += node.effects.blipFadeBonus;
      if (node.effects.iffIntel) bonuses.iffIntel = true;
      if (node.effects.reticleAssistMult) bonuses.reticleAssistMult *= node.effects.reticleAssistMult;
      if (node.effects.rpBonusMult) bonuses.rpBonusMult *= node.effects.rpBonusMult;
    }

    return bonuses;
  }

  getEffectiveAircraftStats(aircraftId = this.state.selectedAircraftId) {
    const base = (AIRCRAFT_CATALOG[aircraftId] || AIRCRAFT_CATALOG.bf109_g14).stats;
    const stats = { ...base };

    for (const node of RESEARCH_TREE) {
      if (!this.isUnlocked(node.id) || !node.effects) continue;
      if (node.effects.speedMult) {
        stats.cruiseSpeed *= node.effects.speedMult;
        stats.boostSpeed *= node.effects.speedMult;
        stats.maxSpeed *= node.effects.speedMult;
      }
      if (node.effects.maneuverMult) {
        stats.rollRate *= node.effects.maneuverMult;
        stats.pitchRate *= node.effects.maneuverMult;
      }
      if (node.effects.bonusHp) stats.maxHp += node.effects.bonusHp;
      if (node.effects.gunDamageMult) stats.gunDamage *= node.effects.gunDamageMult;
      if (node.effects.bombCooldownMult) stats.bombCooldown *= node.effects.bombCooldownMult;
    }

    return stats;
  }

  getCustomization() {
    return {
      schemeId: this.state.customization?.schemeId || 'standard',
      tailBand: Boolean(this.state.customization?.tailBand),
      wingEmblem: Boolean(this.state.customization?.wingEmblem),
    };
  }

  setCustomization(partial) {
    const next = { ...this.getCustomization(), ...partial };
    this.state.customization = next;
    if (next.schemeId !== 'standard' || next.tailBand || next.wingEmblem) {
      this.state.dailyStats.paintCustomized = true;
    }
    this.save();
    return next;
  }

  recordTargetDestroyed() {
    this.state.dailyStats.targetsDestroyed = (this.state.dailyStats.targetsDestroyed || 0) + 1;
    this.save();
  }

  getDailyObjectives() {
    const ds = this.state.dailyStats || {};
    const kills = Math.min(3, ds.targetsDestroyed || 0);
    const sorties = Math.min(1, ds.sortiesCompleted || 0);
    const painted = ds.paintCustomized ? 1 : 0;
    return [
      {
        id: 'daily_kills',
        title: 'Destroy 3 Hostile Targets',
        current: kills,
        target: 3,
        done: kills >= 3,
        rewardLabel: '+120 RP',
      },
      {
        id: 'daily_sortie',
        title: 'Complete 1 Combat Sortie',
        current: sorties,
        target: 1,
        done: sorties >= 1,
        rewardLabel: '+90 RP',
      },
      {
        id: 'daily_paint',
        title: 'Inspect Field Paint Scheme',
        current: painted,
        target: 1,
        done: painted >= 1,
        rewardLabel: '+40 RP',
      },
    ];
  }

  getSnapshot() {
    const inspected = this.getInspectedAircraft();
    return {
      ...this.state,
      selectedAircraft: this.getSelectedAircraft(),
      inspectedAircraft: inspected,
      isInspectingLocked: !this.isAircraftUnlocked(inspected.id),
      radarBonuses: this.getRadarBonuses(),
      effectiveStats: this.getEffectiveAircraftStats(inspected.id),
      nodes: RESEARCH_TREE.map((node) => ({
        ...node,
        currentRp: this.getProgress(node.id),
        unlocked: this.isUnlocked(node.id),
        canResearch: this.canResearch(node.id),
        isActive: this.state.activeResearchId === node.id,
      })),
    };
  }
}

export const progression = new ProgressionManager();
