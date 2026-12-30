import { useRef, useState } from 'react';

export interface Banner {
  id: string;
  alt: string;
  imageUrl: string;
  link: string | null;
}

/** 저절로 넘어가지 않는다. 손으로 밀거나 버튼으로 넘긴다 */
export function BannerCarousel({ banners }: { banners: Banner[] }) {
  const track = useRef<HTMLUListElement>(null);
  const [current, setCurrent] = useState(0);
  // 배너가 없으면 자리를 차지하지 않는다
  if (!banners.length) return null;

  const go = (index: number) => {
    const element = track.current;
    if (element) element.scrollTo({ left: element.clientWidth * index, behavior: 'smooth' });
  };
  const onScroll = () => {
    const element = track.current;
    if (element && element.clientWidth) setCurrent(Math.round(element.scrollLeft / element.clientWidth));
  };

  return (
    <section className="cf-banner" aria-label="배너">
      <ul ref={track} onScroll={onScroll}>
        {banners.map((banner) => {
          const image = <img src={banner.imageUrl} alt={banner.alt} />;
          return (
            <li key={banner.id}>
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
      {banners.length > 1 && (
        <div className="cf-banner__nav">
          <button type="button" aria-label="이전 배너" disabled={current === 0} onClick={() => go(current - 1)}>
            ‹
          </button>
          <span aria-live="polite">
            {current + 1} / {banners.length}
          </span>
          <button type="button" aria-label="다음 배너" disabled={current === banners.length - 1} onClick={() => go(current + 1)}>
            ›
          </button>
        </div>
      )}
    </section>
  );
}
