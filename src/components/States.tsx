export function StateMessage({ text, actionLabel, onAction }: { text: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <div className="cf-state" role="status">
      <p>{text}</p>
      {actionLabel && onAction && (
        <button type="button" className="cf-button cf-button--line" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function Skeleton() {
  return (
    <div className="cf-rail" aria-busy="true" aria-label="불러오는 중">
      {[0, 1, 2].map((i) => (
        <div key={i} className="cf-skeleton" />
      ))}
    </div>
  );
}

/** 예약 내역과 쿠폰은 손님이 캠핏에 로그인해야 보인다 */
export function LoginPrompt({ text, onLogin }: { text: string; onLogin: () => void }) {
  return (
    <div className="cf-state">
      <p>{text}</p>
      <button type="button" className="cf-button" onClick={onLogin}>
        캠핏 로그인
      </button>
    </div>
  );
}
