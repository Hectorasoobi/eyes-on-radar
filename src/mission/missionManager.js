// Orchestrates active mission lifecycle for NAVAL_STRIKE & AIR_INTERCEPT,
// configures real CC0 aircraft & fleets, spawns squadron facing target, and calculates RP + Rank.

import * as THREE from 'three';
import { MISSION_TYPES } from '../config.js';
import { progression } from '../core/progression.js';
import { eventBus } from '../core/eventBus.js';

export class MissionManager {
  constructor({ aircraft, wingmen, navalTargets, airTargets, weapons, explosions }) {
    this.aircraft = aircraft;
    this.wingmen = wingmen;
    this.navalTargets = navalTargets;
    this.airTargets = airTargets;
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
    this.destroyedCount = 0;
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

    this.navalTargets.clear();
    this.airTargets.clear();
    this.weapons.resetStats();
    this.explosions.clear();

    const selectedCraft = progression.getSelectedAircraft();
    const effectiveStats = progression.getEffectiveAircraftStats(selectedCraft.id);

    const [_, spawnedTargets] = await Promise.all([
      this.aircraft.configure(selectedCraft.id, effectiveStats),
      this.missionType === MISSION_TYPES.NAVAL_STRIKE
        ? this.navalTargets.spawnFleet(contact)
        : this.airTargets.spawnSquadron(contact),
    ]);

    this.totalTargets = spawnedTargets.length;

    const leadTarget = spawnedTargets[0];
    const targetCenter = leadTarget
      ? leadTarget.position.clone()
      : new THREE.Vector3(contact.worldX, 0, contact.worldZ);

    const radialDir = new THREE.Vector3(targetCenter.x, 0, targetCenter.z).normalize();
    if (radialDir.lengthSq() < 0.01) radialDir.set(0, 0, -1);

    const spawnPos = targetCenter.clone().addScaledVector(radialDir, -220);
    const spawnAlt = this.missionType === MISSION_TYPES.AIR_INTERCEPT ? 72 : 66;

    const toTargetX = targetCenter.x - spawnPos.x;
    const toTargetZ = targetCenter.z - spawnPos.z;
    const headingYaw = Math.atan2(-toTargetX, -toTargetZ);

    this.aircraft.spawn(spawnPos, headingYaw, spawnAlt);
    this.wingmen.spawnWithPlayer(this.aircraft);
  }

  activateCombat() {
    this.active = true;
    const msg =
      this.missionType === MISSION_TYPES.NAVAL_STRIKE
        ? 'Eagle Control: Enemy battleship convoy dead ahead. Roll into your dive and drop on the CCIP ring.'
        : 'Eagle Control: Heavy bomber formation spotted ahead. Align with the lead ring and open fire!';
    eventBus.emit('radio:say', { text: msg, priority: 'high' });
  }

  abort() {
    this.active = false;
    this.finishing = false;
    this.aircraft.hide();
    this.wingmen.hide();
    this.navalTargets.clear();
    this.airTargets.clear();
    this.weapons.clearProjectiles();
    this.explosions.clear();
  }

  getActiveTargets() {
    return this.missionType === MISSION_TYPES.NAVAL_STRIKE
      ? this.navalTargets.targets
      : this.airTargets.targets;
  }

  getAliveCount() {
    return this.missionType === MISSION_TYPES.NAVAL_STRIKE
      ? this.navalTargets.getAliveCount()
      : this.airTargets.getAliveCount();
  }

  _damageTarget(target, amount) {
    const manager =
      this.missionType === MISSION_TYPES.NAVAL_STRIKE ? this.navalTargets : this.airTargets;
    const killed = manager.damageTarget(target, amount);
    if (killed) {
      this.destroyedCount += 1;
      const remaining = this.getAliveCount();
      if (remaining === 1) {
        eventBus.emit('radio:say', {
          text: 'Eagle Control: Direct hit! One hostile remaining — finish the sortie!',
          priority: 'high',
        });
      } else if (remaining > 1) {
        eventBus.emit('radio:say', {
          text: `Eagle Control: ${target.name} destroyed! ${remaining} targets left.`,
          priority: 'normal',
        });
      }
    }
  }

  _finishMission(victory) {
    if (this.finishing) return;
    this.finishing = true;
    this.finishVictory = victory;
    this.finishTimer = victory ? 2.1 : 1.5;

    eventBus.emit('radio:say', {
      text: victory
        ? 'Eagle Control: All targets neutralized! RTB to coastal airfield, well flown.'
        : 'Eagle Control: Critical airframe damage! Bail out, rescue launch inbound.',
      priority: 'high',
    });
  }

  _buildSummary() {
    const victory = this.finishVictory;
    const accuracy = this.weapons.getAccuracy();
    const timeSec = Math.max(1, Math.round(this.elapsedTime));
    const lowestAlt = Math.max(1, Math.round(this.aircraft.lowestAltitude));

    let rank = 'C';
    if (victory) {
      if (timeSec <= 55 && this.aircraft.hp >= 70) rank = 'S';
      else if (timeSec <= 85 && this.aircraft.hp >= 40) rank = 'A';
      else rank = 'B';
    }

    const rankMult = rank === 'S' ? 1.35 : rank === 'A' ? 1.15 : rank === 'B' ? 1.0 : 0.45;
    const baseContactRp = this.contact ? this.contact.baseRp : 180;
    const killBonus = this.destroyedCount * 20;
    const rawRp = victory
      ? Math.round(baseContactRp * rankMult + killBonus)
      : Math.max(45, Math.round(this.destroyedCount * 40 + 40));

    const rpResult = progression.applyMissionRp(rawRp, victory);

    return {
      victory,
      rank,
      missionType: this.missionType,
      codename: this.contact ? this.contact.codename : 'OPERATION',
      destroyedCount: this.destroyedCount,
      totalTargets: this.totalTargets,
      timeSec,
      accuracy,
      lowestAlt,
      rpResult,
    };
  }

  update(dt, elapsed, input) {
    if (!this.active && !this.finishing) return;

    const simDt = this.finishing ? dt * 0.35 : dt;
    if (!this.finishing) {
      this.elapsedTime += dt;
    }

    const bonuses = progression.getRadarBonuses();
    const activeTargets = this.getActiveTargets();

    this.aircraft.update(simDt, elapsed, this.finishing ? {} : input);
    this.wingmen.update(simDt, elapsed, this.aircraft, activeTargets);

    if (this.missionType === MISSION_TYPES.NAVAL_STRIKE) {
      this.navalTargets.update(simDt, elapsed, this.aircraft);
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

      if (this.getAliveCount() === 0 && this.totalTargets > 0) {
        this._finishMission(true);
      } else if (!this.aircraft.alive) {
        this.explosions.spawnExplosion(this.aircraft.root.position.clone(), {
          scale: 1.5,
          isWater: false,
        });
        this.aircraft.hide();
        this._finishMission(false);
      }
    } else {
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
