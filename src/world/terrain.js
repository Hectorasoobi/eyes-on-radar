// Backwards-compatible terrain height & airfield coordinate exports powered by 16km MapGenerator.

import { WORLD } from '../config.js';
import {
  checkActiveObstacleCollision,
  getActiveRunwayInfo,
  getActiveTerrainHeight,
} from './MapGenerator.js';

export const AIRFIELD_POS = { x: WORLD.runwayPos.x, z: WORLD.runwayPos.z };
export const AIRFIELD_Y = WORLD.airfieldY;

export function getTerrainHeight(x, z) {
  return getActiveTerrainHeight(x, z);
}

export function getRunwayBounds() {
  return getActiveRunwayInfo();
}

export function checkObstacleCollision(x, y, z) {
  return checkActiveObstacleCollision(x, y, z);
}
