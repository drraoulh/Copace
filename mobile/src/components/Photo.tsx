import { useEffect, useState } from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';
import type { PhotoValue } from '../core/types';
import { photoUri } from '../data/photos';
import { T } from '../ui/kit';

export function Photo({ value, style, label }: { value: PhotoValue; style: StyleProp<ImageStyle>; label: string }) {
  const [uri, setUri] = useState<string | null | undefined>();
  useEffect(() => {
    let on = true;
    photoUri(value).then((u) => on && setUri(u), () => on && setUri(null));
    return () => { on = false; };
  }, [value.file, value.remotePath]);
  if (uri === null) return <T kind="muted">Photo visible avec du réseau.</T>;
  return uri ? <Image source={{ uri }} style={style} accessibilityLabel={label} /> : null;
}
