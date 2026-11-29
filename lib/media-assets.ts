'use client';

import type { StaticImageData } from 'next/image';
import sceneCafeDusk from '@/src/assets/images/scene_cafe_dusk_1795948638990.jpg';
import sceneStudioNight from '@/src/assets/images/scene_studio_night_1795948640318.jpg';
import sceneRooftopGolden from '@/src/assets/images/scene_rooftop_golden_1795948640692.jpg';
import portraitElenaVance from '@/src/assets/images/portrait_elena_vance_1795948640089.jpg';
import portraitMarcusChen from '@/src/assets/images/portrait_marcus_chen_1795948645027.jpg';
import portraitNadiaOkafor from '@/src/assets/images/portrait_nadia_okafor_1795948644250.jpg';

export const SCENE_BACKDROPS: Record<string, StaticImageData> = {
  cafe_dusk: sceneCafeDusk,
  scene_cafe_dusk: sceneCafeDusk,
  studio_night: sceneStudioNight,
  scene_studio_night: sceneStudioNight,
  rooftop_golden: sceneRooftopGolden,
  scene_rooftop_golden: sceneRooftopGolden,
};

export const CHARACTER_PORTRAITS: Record<string, StaticImageData> = {
  'preset:elena': portraitElenaVance,
  'preset:marcus': portraitMarcusChen,
  'preset:nadia': portraitNadiaOkafor,
};

export function resolveBackdrop(sceneId: string): StaticImageData {
  return SCENE_BACKDROPS[sceneId] ?? sceneCafeDusk;
}

export function resolveCharacterPortrait(avatarUrl: string): StaticImageData | string | null {
  if (!avatarUrl) return null;
  if (avatarUrl in CHARACTER_PORTRAITS) {
    return CHARACTER_PORTRAITS[avatarUrl];
  }
  if (avatarUrl.startsWith('data:image/') || avatarUrl.startsWith('blob:') || avatarUrl.startsWith('/')) {
    return avatarUrl;
  }
  return null;
}
