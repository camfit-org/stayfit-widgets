import { useEffect, useRef, useState } from 'react';
import type { Checkout, PayMethods } from './checkout';
import { StateMessage } from './States';

interface Props {
  render: Checkout['renderMethods'];
  amount: number;
  variantKey: string;
  /** 고를 수 있게 되면 부른다. 걷어 내면 null */
  onReady: (methods: PayMethods | null) => void;
}

/** 결제사가 그려 주는 결제 수단. 위젯과 결제 탭이 함께 쓴다 */
export function PayMethodPicker({ render, amount, variantKey, onReady }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [turn, setTurn] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');

  useEffect(() => {
    let live = true;
    let drawn: PayMethods | null = null;
    setStatus('loading');
    render(box.current!, amount, variantKey).then(
      (methods) => {
        if (!live) return methods.remove();
        drawn = methods;
        setStatus('ready');
        onReady(methods);
      },
      () => live && setStatus('failed'),
    );
    return () => {
      live = false;
      drawn?.remove();
      onReady(null);
    };
  }, [render, amount, variantKey, turn, onReady]);

  return (
    <>
      {status === 'loading' && <p className="cf-sub" role="status">결제 수단을 불러오고 있어요</p>}
      {status === 'failed' && <StateMessage text="결제 수단을 불러오지 못했어요" actionLabel="다시 시도" onAction={() => setTurn((n) => n + 1)} />}
      <div ref={box} className="cf-methods" hidden={status === 'failed'} />
    </>
  );
}
