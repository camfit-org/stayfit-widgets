import { useCallback, useEffect, useRef, useState } from 'react';

export interface Banner {
  id: string;
  alt: string;
  imageUrl: string;
  link: string | null;
}

/** 한 장 넘길 때 움직이는 거리. 사이 간격까지 더한 값이다 */
const stepOf = (list: HTMLElement): number => {
  const [first, second] = Array.from(list.children) as HTMLElement[];
  return (first && second ? second.offsetLeft - first.offsetLeft : list.clientWidth) || 1;
};

/** 저절로 넘어가지 않는다. 손으로 밀거나 버튼으로 넘긴다 */
export function BannerCarousel({ banners }: { banners: Banner[] }) {
  const track = useRef<HTMLUListElement>(null);
  // 배너 이미지에는 글자가 들어 있어 자르면 안 된다. 첫 이미지의 비율로 칸을 만든다. 지나치게 길거나 납작한 이미지는 막는다
  const [ratio, setRatio] = useState<number>();
  const [view, setView] = useState({ current: 0, last: false, fits: true });
  const measure = useCallback(() => {
    const element = track.current;
    if (!element) return;
    const { scrollLeft, clientWidth, scrollWidth } = element;
    setView({ current: Math.round(scrollLeft / stepOf(element)), last: scrollLeft + clientWidth >= scrollWidth - 2, fits: scrollWidth <= clientWidth + 2 });
  }, []);
  // 넓어지면 두 장이 한 번에 보여 넘길 것이 없어지기도 한다
  useEffect(() => {
    if (!track.current) return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(track.current);
    return () => observer.disconnect();
  }, [banners, measure]);
  // 배너가 없으면 자리를 차지하지 않는다
  if (!banners.length) return null;

  const go = (index: number) => {
    const element = track.current;
    if (element) element.scrollTo({ left: stepOf(element) * index, behavior: 'smooth' });
  };

  return (
    <section className="cf-banner" aria-label="배너">
      <ul ref={track} onScroll={measure}>
        {banners.map((banner, index) => {
          const image = (
            <img
              src={banner.imageUrl}
              alt={banner.alt}
              onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => {
                if (index === 0 && naturalHeight) setRatio(Math.min(Math.max(naturalWidth / naturalHeight, 1.2), 5));
              }}
            />
          );
          return (
            <li key={banner.id} style={{ aspectRatio: ratio }}>
              {banner.link ? (
                <a href={banner.link} target="_blank" rel="noopener noreferrer">
                  {image}
                </a>
              ) : (
                image
              )}
            </li>
          );
        })}
      </ul>
      {!view.fits && (
        <div className="cf-banner__nav">
          <button type="button" aria-label="이전 배너" disabled={view.current === 0} onClick={() => go(view.current - 1)}>
            ‹
          </button>
          <span aria-live="polite">
            {view.current + 1} / {banners.length}
          </span>
          <button type="button" aria-label="다음 배너" disabled={view.last} onClick={() => go(view.current + 1)}>
            ›
          </button>
        </div>
      )}
    </section>
  );
}
