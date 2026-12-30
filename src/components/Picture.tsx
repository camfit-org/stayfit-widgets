import { useState } from 'react';

/** 불러오지 못한 사진은 깨진 아이콘 대신 빈 칸(배경색)으로 둔다 */
export function Picture({ src, alt = '' }: { src: string | null; alt?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || failed === src) return null;
  return <img src={src} alt={alt} loading="lazy" onError={() => setFailed(src)} />;
}
