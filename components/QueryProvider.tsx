// components/QueryProvider.tsx
// The cache for everything the dashboard loads (definitions: lib/queries.ts). Pages you've already opened
// show their last data at once and are refreshed in the background.
"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@clerk/nextjs";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { ApiError } from "@/lib/api";

const createClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        // The other party can change a contract at any time: cached data is shown, but always checked again.
        staleTime: 0,
        // One more try for a hiccup; a 4xx answer won't change.
        retry: (failures, err) => failures < 1 && !(err instanceof ApiError && err.status >= 400 && err.status < 500),
        // Offline, fail (and say so) instead of waiting silently for a connection.
        networkMode: "always",
      },
      // Offline changes must fail too, never be sent later by themselves.
      mutations: { networkMode: "always", retry: false },
    },
  });

export function QueryProvider({ children }: { children: ReactNode }) {
  // In state, not a module variable: on the server that would be shared between users.
  const [client] = useState(createClient);
  const { isLoaded, userId } = useAuth();

  // Signed out or switched account: nobody may see the previous user's data.
  const previousUser = useRef<string | null>(null);
  useEffect(() => {
    if (!isLoaded) return;
    const previous = previousUser.current;
    previousUser.current = userId ?? null;
    if (!previous || previous === userId) return;
    if (userId) void client.resetQueries();
    else client.clear();
  }, [client, isLoaded, userId]);

  return (
    <QueryClientProvider client={client}>
      {children}
      {/* Development only: it renders nothing in a production build. */}
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}
