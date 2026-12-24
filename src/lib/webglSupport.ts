import { performanceProfile } from './performanceProfile';

export function detectWebGLSupport() {
  const { hasWebGL2, gpuTier } = performanceProfile.get().capabilities;
  if (!hasWebGL2 || gpuTier === 'software') {
    return {
      supported: false,
      reason: 'Hardware WebGL 2 is unavailable. List View is ready for reading and exploring.',
    };
  }
  return { supported: true, reason: null };
}
