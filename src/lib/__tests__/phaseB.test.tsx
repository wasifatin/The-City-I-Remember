// @vitest-environment jsdom
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  configurePbrTexture,
  probeTextureUrl,
  resetPbrMaterialCaches,
} from '@/components/city/pbrMaterials';
import {
  getSunDirectionForHdri,
  probeHdriUrl,
  resetHdriCaches,
  resolveHdriMood,
} from '@/components/city/RealismKit';

describe('Phase B — PBR materials and HDRI environment helpers', () => {
  beforeEach(() => {
    resetPbrMaterialCaches();
    resetHdriCaches();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('configures color vs linear PBR textures with RepeatWrapping and anisotropy capped at 8', () => {
    const colorTex = new THREE.Texture();
    configurePbrTexture(colorTex, { isColor: true, repeat: [4, 6], maxAnisotropy: 16 });
    expect(colorTex.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(colorTex.wrapS).toBe(THREE.RepeatWrapping);
    expect(colorTex.wrapT).toBe(THREE.RepeatWrapping);
    expect(colorTex.repeat.x).toBe(4);
    expect(colorTex.repeat.y).toBe(6);
    expect(colorTex.anisotropy).toBe(8);

    const normalTex = new THREE.Texture();
    configurePbrTexture(normalTex, { isColor: false, repeat: [2, 2], maxAnisotropy: 4 });
    expect(normalTex.colorSpace).toBe(THREE.NoColorSpace);
    expect(normalTex.anisotropy).toBe(4);

    colorTex.dispose();
    normalTex.dispose();
  });

  it('rejects HTML SPA fallbacks cleanly and warns once per missing texture or HDRI', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('<!doctype html><html></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      })
    );

    const tex1 = await probeTextureUrl('/assets/textures/brick/color.ktx2', 'tex-brick');
    const tex2 = await probeTextureUrl('/assets/textures/brick/color.ktx2', 'tex-brick');
    expect(tex1).toBe(false);
    expect(tex2).toBe(false);
    expect(warnSpy).toHaveBeenCalledTimes(1);

    const hdr1 = await probeHdriUrl('/assets/hdri/night-2k.hdr', 'hdri-night');
    const hdr2 = await probeHdriUrl('/assets/hdri/night-2k.hdr', 'hdri-night');
    expect(hdr1).toBe(false);
    expect(hdr2).toBe(false);
    expect(warnSpy).toHaveBeenCalledTimes(2);
  });

  it('accepts valid #?RADIANCE HDR headers and rejects arbitrary binary junk', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    fetchSpy.mockResolvedValueOnce(
      new Response('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n', {
        status: 200,
        headers: { 'content-type': 'application/octet-stream' },
      })
    );
    expect(await probeHdriUrl('/assets/hdri/day-2k.hdr', 'hdri-day')).toBe(true);

    fetchSpy.mockResolvedValueOnce(
      new Response('NOT_AN_HDR_FILE', {
        status: 200,
        headers: { 'content-type': 'application/octet-stream' },
      })
    );
    expect(await probeHdriUrl('/assets/hdri/dusk-2k.hdr', 'hdri-dusk')).toBe(false);
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  it('maps theme, weather, and time travel cleanly to HDRI mood and aligned sun direction', () => {
    expect(resolveHdriMood({ isLight: true, weatherId: 'peace' })).toBe('day');
    expect(resolveHdriMood({ isLight: true, weatherId: 'nostalgia' })).toBe('dusk');
    expect(resolveHdriMood({ isLight: false, weatherId: 'peace' })).toBe('night');
    expect(resolveHdriMood({ isLight: false, weatherId: 'hope' })).toBe('dusk');
    expect(
      resolveHdriMood({
        isLight: false,
        weatherId: 'peace',
        timeTravelActive: true,
        timeTravelMidYear: 1998,
      })
    ).toBe('dusk');

    // Dusk sun sits lower than midday sun
    expect(getSunDirectionForHdri('dusk')[1]).toBeLessThan(getSunDirectionForHdri('day')[1]);
  });
});
