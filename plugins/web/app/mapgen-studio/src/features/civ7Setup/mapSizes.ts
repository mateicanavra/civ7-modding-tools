import {
  CIV7_STANDARD_MAP_SIZE_PRESETS,
  type Civ7StandardMapSizeId,
  type Civ7StandardMapSizePreset,
  getCiv7StandardMapSizePreset,
} from "@civ7/map-policy";
import type { WorldSettings } from "@civ7/mapgen-studio-ui/types";

/** Official Civ7 Standard map sizes in game selection order. */
export const CIV7_STUDIO_MAP_SIZE_PRESETS = CIV7_STANDARD_MAP_SIZE_PRESETS;

/** Resolves one official Civ7 Standard map size without inventing a fallback. */
export function getCiv7MapSizePreset(id: Civ7StandardMapSizeId): Civ7StandardMapSizePreset {
  return getCiv7StandardMapSizePreset(id);
}

/** Player-count choices admitted by Studio for one official Civ7 Standard map size. */
export function getCiv7PlayerCountOptions(id: Civ7StandardMapSizeId): readonly number[] {
  const { minPlayers, maxPlayers } = getCiv7MapSizePreset(id);
  return Object.freeze(
    Array.from({ length: maxPlayers - minPlayers + 1 }, (_, index) => minPlayers + index)
  );
}

/**
 * Normalizes world settings to the selectable player range of their official map-size preset.
 * Map-size changes therefore cannot retain a roster larger than the destination map can place.
 */
export function normalizeCiv7WorldSettings(settings: WorldSettings): WorldSettings {
  const preset = getCiv7MapSizePreset(settings.mapSize);
  const candidate = Number.isFinite(settings.playerCount)
    ? Math.trunc(settings.playerCount)
    : preset.defaultPlayers;
  return {
    ...settings,
    playerCount: Math.min(preset.maxPlayers, Math.max(preset.minPlayers, candidate)),
  };
}
