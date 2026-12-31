import { won } from './format';
import { Picture } from './Picture';
import type { PlaceRoom } from './RoomList';
import { StateMessage } from './States';

export interface Place {
  id: string;
  name: string;
  region: string;
  brief: string | null;
  imageUrl: string | null;
  /** 가장 싼 1박 요금. 모르면 null */
  priceFrom: number | null;
  link: string;
}

export interface PlaceDetail {
  place: Place;
  rooms: PlaceRoom[];
}

export function PlaceList({ places, onSelect }: { places: Place[]; onSelect: (id: string) => void }) {
  if (!places.length) return <StateMessage text="예약할 수 있는 숙소가 없어요" />;
  return (
    <ul className="cf-list" aria-label="숙소">
      {places.map((place) => (
        <li key={place.id}>
          <button type="button" className="cf-card cf-place" onClick={() => onSelect(place.id)}>
            <span className="cf-media"><Picture src={place.imageUrl} /></span>
            <PlaceText place={place} />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function PlaceText({ place }: { place: Place }) {
  return (
    <span className="cf-place__text">
      <span className="cf-sub">{place.region}</span>
      <strong>{place.name}</strong>
      {place.brief && <span className="cf-sub">{place.brief}</span>}
      {place.priceFrom !== null && <span className="cf-price">{won(place.priceFrom)}부터</span>}
    </span>
  );
}
