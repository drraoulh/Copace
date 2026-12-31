import type { PhotoValue } from '../core/types';
/** Démo navigateur : la photo est gardée directement dans la fiche. */
export const keepPhoto = async (uri: string): Promise<PhotoValue> => ({ file: uri });
export const readPhoto = async (file: string) => (await fetch(file)).arrayBuffer();
export const photoUri = async (p: PhotoValue): Promise<string | null> => p.file;
export const wipePhotos = async () => {};
