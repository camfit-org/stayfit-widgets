import { useEffect, useRef, useState } from 'react';

export type Loaded<T> = { status: 'idle' | 'loading' } | { status: 'ready'; data: T } | { status: 'failed'; error: unknown };

/**
 * key 가 바뀔 때마다 새로 읽는다. key 가 null 이면 읽지 않는다.
 * 결과에 key 를 붙여 두고 지금 key 와 같을 때만 내준다. 이전 날짜의 가격이 한순간도 남지 않고, 늦게 온 응답도 새 결과를 덮지 못한다
 */
export function useLoad<T>(key: string | null, read: () => Promise<T>): Loaded<T> & { retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ id: string; loaded: Loaded<T> } | null>(null);
  const reader = useRef(read);
  const id = key === null ? null : `${attempt}:${key}`;

  useEffect(() => {
    reader.current = read;
  });
  useEffect(() => {
    if (id === null) return undefined;
    let live = true;
    const settle = (loaded: Loaded<T>) => {
      if (live) setResult({ id, loaded });
    };
    reader.current().then(
      (data) => settle({ status: 'ready', data }),
      (error: unknown) => settle({ status: 'failed', error }),
    );
    return () => {
      live = false;
      setResult(null);
    };
  }, [id]);

  const retry = () => setAttempt((n) => n + 1);
  if (id === null) return { status: 'idle', retry };
  return { ...(result?.id === id ? result.loaded : { status: 'loading' as const }), retry };
}
