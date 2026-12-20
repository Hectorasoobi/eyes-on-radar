// War Thunder RB Mission Lifecycle Orchestrator across 3 16km x 16km Theaters & 5 Missions.
// Always starts player stationary on the friendly 1,200m runway threshold (engine idle, gear down).

import * as THREE from 'three';
import { MISSION_TYPES, AIRCRAFT_CATALOG } from '../config.js';
import { resolveAssignedAircraft } from './MissionCatalog.js';
import { progression } from '../core/progression.js';
import { eventBus } from '../core/eventBus.js';

export class MissionManager {
  constructor({
    aircraft,
    mapGenerator,
    alliedSquadron,
    navalTargets,
    airTargets,
    groundTargets,
    weapons,
    explosions,
  }) {
    this.aircraft = aircraft;
    this.mapGenerator = mapGenerator;
    this.alliedSquadron = alliedSquadron;
    this.navalTargets = navalTargets;
    this.airTargets = airTargets;
    this.groundTargets = groundTargets;
    this.weapons = weapons;
    this.explosions = explosions;

    this.active = false;
    this.finishing = false;
    this.finishTimer = 0;
    this.finishVictory = false;

    this.contact = null;
    this.missionType = MISSION_TYPES.NAVAL_STRIKE;
    this.elapsedTime = 0;
    this.totalTargets = 0;
    this.killQuota = 0;
    this.destroyedCount = 0;
    this.rtbAvailable = false;
    this.rtbMandatory = false;
    this.rtbBonusEarned = false;
    this.crashSite = null;
    this.crashReason = null;
    this.crashSmokeTimer = 0;
    this.onMissionEnd = null;
  }

  async prepareMission(contact, onMissionEnd) {
    this.contact = contact;
    this.missionType = contact.missionType;
    this.onMissionEnd = onMissionEnd;

    this.active = false;
    this.finishing = false;
    this.finishTimer = 0;
    this.finishVictory = false;
    this.elapsedTime = 0;
    this.destroyedCount = 0;
    this.rtbAvailable = false;
    this.rtbMandatory = false;
    this.rtbBonusEarned = false;
    this.crashSite = null;
    this.crashReason = null;
    this.crashSmokeTimer = 0;
    this.mapGenerator.setRtbGatesVisible(false);

    this.navalTargets.clear();
    this.airTargets.clear();
    this.groundTargets.clear();
    this.alliedSquadron.clear();
    this.weapons.resetStats();
    this.explosions.clear();

    const runwayInfo = await this.mapGenerator.loadTheater(contact.theaterId);

    const hangarCraft = progression.getInspectedAircraft();
    const assignedId = this.overrideAircraftId || resolveAssignedAircraft(contact, hangarCraft.id);
    this.overrideAircraftId = null;
    const selectedCraft = AIRCRAFT_CATALOG[assignedId] || hangarCraft;
    this.sortieAircraftId = selectedCraft.id;
    const effectiveStats = progression.getEffectiveAircraftStats(selectedCraft.id);

    let targetPromise;
    if (this.missionType === MISSION_TYPES.NAVAL_STRIKE) {
      targetPromise = this.navalTargets.spawnFleet(contact);
    } else if (this.missionType === MISSION_TYPES.CAS_GROUND) {
      targetPromise = this.groundTargets.spawnArmoredColumn(contact);
    } else if (this.missionType === MISSION_TYPES.DEPOT_RAID) {
      targetPromise = this.groundTargets.spawnDepotComplex(contact);
    } else {
      targetPromise = this.airTargets.spawnSquadron(contact);
    }

    const [_, spawnedTargets] = await Promise.all([
      this.aircraft.configure(selectedCraft.id, effectiveStats),
      targetPromise,
      this.alliedSquadron.spawnForMission(this.missionType, contact),
    ]);

    this.totalTargets = spawnedTargets.length;
    this.killQuota = Math.min(this.totalTargets, contact.killQuota || this.totalTargets);
    // Start stationary on the friendly 1,200m runway threshold facing North (heading 0)
    this.aircraft.spawnOnRunway(runwayInfo, 0);
  }

  activateCombat() {
    this.active = true;
  }

  abort() {
    this.active = false;
    this.finishing = false;
    this.rtbAvailable = false;
    this.rtbMandatory = false;
    this.crashSite = null;
    this.crashReason = null;
    this.crashSmokeTimer = 0;
    this.mapGenerator.setRtbGatesVisible(false);
    this.aircraft.hide();
    this.alliedSquadron.clear();
    this.navalTargets.clear();
    this.airTargets.clear();
    this.groundTargets.clear();
    this.weapons.clearProjectiles();
    this.explosions.clear();
  }

  _getTargetManager() {
    if (this.missionType === MISSION_TYPES.NAVAL_STRIKE) return this.navalTargets;
    if (
      this.missionType === MISSION_TYPES.CAS_GROUND ||
      this.missionType === MISSION_TYPES.DEPOT_RAID
    ) {
      return this.groundTargets;
    }
    return this.airTargets;
  }

  getActiveTargets() {
    return this._getTargetManager().targets;
  }

  getAliveCount() {
    return this._getTargetManager().getAliveCount();
  }

  _damageTarget(target, amount) {
    const killed = this._getTargetManager().damageTarget(target, amount);
    if (killed) {
      this.destroyedCount += 1;
      eventBus.emit('hud:banner', {
        title: 'TARGET DESTROYED',
        subtitle: `${target.name} · +${target.isBoss ? 50 : 35} RP`,
      });
    }
    return killed;
  }

  _finishMission(victory, rtbBonus = false) {
    if (this.finishing) return;
    this.finishing = true;
    this.finishVictory = victory;
    this.rtbBonusEarned = rtbBonus;
    this.finishTimer = victory ? 2.1 : 2.2;

    eventBus.emit('hud:banner', {
      title: victory ? 'MISSION ACCOMPLISHED' : 'AIRCRAFT DESTROYED',
      subtitle: rtbBonus
        ? 'SAFE LANDING BONUS AWARDED'
        : victory
          ? 'OBJECTIVE CLEARED'
          : this.crashReason || 'SORTIE TERMINATED',
    });
  }

  _buildSummary() {
    const victory = this.finishVictory;
    const accuracy = this.weapons.getAccuracy();
    const timeSec = Math.max(1, Math.round(this.elapsedTime));
    const lowestAlt = Math.max(0, Math.round(this.aircraft.lowestAltitude));

    let rank = 'C';
    if (victory) {
      if ((timeSec <= 165 || this.rtbBonusEarned) && this.aircraft.hp >= 70) rank = 'S';
      else if (timeSec <= 240 && this.aircraft.hp >= 40) rank = 'A';
      else rank = 'B';
    }

    const rankMult = rank === 'S' ? 1.35 : rank === 'A' ? 1.15 : rank === 'B' ? 1.0 : 0.45;
    const baseContactRp = this.contact ? this.contact.baseRp : 220;
    const killBonus = this.destroyedCount * 25 + (this.rtbBonusEarned ? this.contact?.rtbBonusRp || 120 : 0);
    const rawRp = victory
      ? Math.round(baseContactRp * rankMult + killBonus)
      : Math.max(45, Math.round(this.destroyedCount * 40 + 40));

    const rpResult = progression.applyMissionRp(rawRp, victory);

    return {
      victory,
      rank,
      missionType: this.missionType,
      codename: this.contact ? this.contact.codename : 'SORTIE',
      destroyedCount: this.destroyedCount,
      totalTargets: this.totalTargets,
      killQuota: this.killQuota,
      timeSec,
      accuracy,
      lowestAlt,
      rtbBonusEarned: this.rtbBonusEarned,
      crashReason: this.crashReason,
      rpResult,
    };
  }

  update(dt, elapsed, input, envState = {}) {
    if (!this.active && !this.finishing) return;

    const simDt = this.finishing ? dt * 0.35 : dt;
    if (!this.finishing) {
      this.elapsedTime += dt;
    }

    const bonuses = progression.getRadarBonuses();
    const activeTargets = this.getActiveTargets();

    this.mapGenerator.update(
      simDt,
      elapsed,
      envState.windState || null,
      this.aircraft.root.position,
      this.explosions
    );
    this.aircraft.update(simDt, elapsed, this.finishing ? {} : input, envState);
    this.alliedSquadron.update(simDt, elapsed, activeTargets);

    if (this.missionType === MISSION_TYPES.NAVAL_STRIKE) {
      this.navalTargets.update(simDt, elapsed, this.aircraft);
    } else if (
      this.missionType === MISSION_TYPES.CAS_GROUND ||
      this.missionType === MISSION_TYPES.DEPOT_RAID
    ) {
      this.groundTargets.update(simDt, this.aircraft);
    } else {
      this.airTargets.update(simDt, elapsed, this.aircraft);
    }

    if (!this.finishing) {
      this.weapons.update(simDt, elapsed, {
        aircraft: this.aircraft,
        input,
        missionType: this.missionType,
        targets: activeTargets,
        damageCallback: (target, dmg) => this._damageTarget(target, dmg),
        reticleAssistMult: bonuses.reticleAssistMult,
      });

      const aliveCount = this.getAliveCount();

      if ((this.destroyedCount >= this.killQuota || aliveCount === 0) && this.totalTargets > 0) {
        if (this.contact?.requiresRTB || this.contact?.rtbOptional) {
          this.rtbMandatory = Boolean(this.contact?.requiresRTB);
          if (!this.rtbAvailable) {
            this.rtbAvailable = true;
            this.mapGenerator.setRtbGatesVisible(true);
            eventBus.emit('hud:banner', {
              title: 'ALL TARGETS CLEARED — RTB',
              subtitle: this.rtbMandatory
                ? 'RETURN TO FRIENDLY RUNWAY'
                : 'LAND ON RUNWAY OR PRESS [ENTER]',
            });
          }
          if (this.aircraft.isStoppedOnRunway) {
            this._finishMission(true, true);
          } else if (!this.rtbMandatory && input.confirmRtb) {
            this._finishMission(true, false);
          }
        } else {
          this._finishMission(true, false);
        }
      } else if (!this.aircraft.alive) {
        this.crashSite = this.aircraft.root.position.clone();
        this.crashReason = this.aircraft.crashReason || 'AIRCRAFT DESTROYED';
        this.explosions.spawnExplosion(this.crashSite, {
          scale: this.aircraft.crashedInWater ? 2.4 : 2.3,
          isWater: Boolean(this.aircraft.crashedInWater),
        });
        this.aircraft.hide();
        this._finishMission(false, false);
      }
    } else {
      if (!this.finishVictory && this.crashSite && !this.aircraft.crashedInWater) {
        this.crashSmokeTimer -= dt;
        if (this.crashSmokeTimer <= 0) {
          this.crashSmokeTimer = 0.12;
          this.explosions.spawnSmokePuff(this.crashSite.clone(), {
            onFire: Math.random() < 0.45,
            color: 0x242830,
            scale: 1.5,
          });
        }
      }
      this.finishTimer -= dt;
      if (this.finishTimer <= 0) {
        this.active = false;
        this.finishing = false;
        const summary = this._buildSummary();
        if (this.onMissionEnd) this.onMissionEnd(summary);
      }
    }
  }
}
