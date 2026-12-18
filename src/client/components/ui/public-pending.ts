import { createContext, useContext, useLayoutEffect, useRef } from 'react';

export type PendingRegistration = (token: symbol) => () => void;
export const PublicPendingContext = createContext<PendingRegistration | null>(null);

// Observe existing rendered loading states, without wrapping or repeating requests.
export function usePublicPending(pending: boolean) {
  const register = useContext(PublicPendingContext);
  const token = useRef(Symbol('public-loading'));
  useLayoutEffect(() => {
    if (pending && register) return register(token.current);
  }, [pending, register]);
}
