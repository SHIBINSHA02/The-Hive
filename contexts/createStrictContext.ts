// contexts/createStrictContext.ts
// createContext without the boilerplate. Returns the Provider, a hook that throws a readable error when
// its provider is missing, and a hook that returns null instead (for components that work either way).
//
//   const [CartProvider, useCart] = createStrictContext<Cart>("Cart");
import { createContext, useContext } from "react";

export function createStrictContext<T extends object>(name: string) {
  const Context = createContext<T | null>(null);
  Context.displayName = `${name}Context`;

  function useStrictContext(): T {
    const value = useContext(Context);
    if (!value) throw new Error(`use${name} must be used inside <${name}Provider>.`);
    return value;
  }
  function useOptionalContext(): T | null {
    return useContext(Context);
  }

  return [Context.Provider, useStrictContext, useOptionalContext] as const;
}
