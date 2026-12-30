import { Picture } from './Picture';
import { StateMessage } from './States';

export interface Exhibition {
  code: string;
  title: string;
  brief: string | null;
  imageUrl: string | null;
  link: string;
}

export function ExhibitionList({ exhibitions }: { exhibitions: Exhibition[] }) {
  if (!exhibitions.length) return <StateMessage text="진행 중인 기획전이 없어요" />;
  return (
    <ul className="cf-rail" aria-label="기획전">
      {exhibitions.map((item) => (
        <li key={item.code}>
          <a className="cf-exhibition" href={item.link} target="_blank" rel="noopener noreferrer">
            <span className="cf-media"><Picture src={item.imageUrl} /></span>
            <strong>{item.title}</strong>
            {item.brief && <span className="cf-sub">{item.brief}</span>}
          </a>
        </li>
      ))}
    </ul>
  );
}
