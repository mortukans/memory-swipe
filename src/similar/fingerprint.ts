import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import UPNG from 'upng-js';
import type { MediaItem } from '../media/types';
import { media } from '../state/instances';
import { dHashFromRGBA } from './core';

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * 64-bit dHash of one photo, computed entirely on the device: load a small rendition
 * (expo-image reads ph:// directly, so no full-size original is exported), shrink it
 * to 9×8, decode the PNG and hash the grayscale gradient.
 */
export async function fingerprint(item: MediaItem): Promise<string> {
  const uri = media.isMock ? (await media.resolvePreview(item)).uri : item.id;
  const ref = await Image.loadAsync({ uri }, { maxWidth: 64, maxHeight: 64 });
  try {
    const small = await ImageManipulator.manipulate(ref).resize({ width: 9, height: 8 }).renderAsync();
    try {
      const res = await small.saveAsync({ base64: true, format: SaveFormat.PNG });
      if (!res.base64) throw new Error('no pixels');
      const bytes = base64ToBytes(res.base64);
      const png = UPNG.decode(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
      if (png.width !== 9 || png.height !== 8) throw new Error(`unexpected size ${png.width}x${png.height}`);
      const rgba = new Uint8Array(UPNG.toRGBA8(png)[0]);
      return dHashFromRGBA(rgba);
    } finally {
      (small as unknown as { release?: () => void }).release?.();
    }
  } finally {
    (ref as unknown as { release?: () => void }).release?.();
  }
}
