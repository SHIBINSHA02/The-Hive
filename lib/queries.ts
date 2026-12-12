// lib/queries.ts
// Everything the dashboard loads from the server, as TanStack Query definitions: one place for each
// request's cache key, URL and error message. Use them with useQuery(overviewQuery()), and their
// .queryKey to read, change or refresh the cached copy.
import { useCallback } from "react";
import { queryOptions, useQueryClient } from "@tanstack/react-query";
import type { Contract } from "@/types/contract";
import type {
  ContractData,
  ConversationData,
  DeadlinesData,
  OverviewData,
  RequestsData,
  SettingsData,
  UserProfile,
} from "@/types/dashboard";
import type { Notification } from "@/types/notification";
import { ApiError, api, contractUrl } from "./api";

/** GET for a page's data: whatever goes wrong, the page shows this one message. */
async function load<T>(url: string, signal: AbortSignal, message: string): Promise<T> {
  try {
    return await api<T>(url, { signal, cache: "no-store" });
  } catch (err) {
    if (err instanceof ApiError) throw new ApiError(message, err.status, err.data);
    throw err;
  }
}

const listOf = <T>(value: T[] | null | undefined): T[] => (Array.isArray(value) ? value.filter(Boolean) : []);

export const overviewQuery = () =>
  queryOptions({
    queryKey: ["overview"],
    queryFn: ({ signal }) => load<OverviewData>("/api/overview", signal, "We couldn't load your overview."),
  });

export const notificationsQuery = () =>
  queryOptions({
    queryKey: ["notifications"],
    queryFn: async ({ signal }) =>
      listOf(await load<Notification[]>("/api/notifications", signal, "We couldn't load your notifications.")),
  });

export const requestsQuery = () =>
  queryOptions({
    queryKey: ["requests"],
    queryFn: async ({ signal }): Promise<RequestsData> => {
      const data = await load<Partial<RequestsData>>("/api/contracts/requests", signal, "We couldn't load your requests.");
      return { received: listOf(data.received), sent: listOf(data.sent) };
    },
  });

export const contractsQuery = () =>
  queryOptions({
    queryKey: ["contracts"],
    queryFn: async ({ signal }) => listOf(await load<Contract[]>("/api/contracts", signal, "We couldn't load your contracts.")),
  });

export const deadlinesQuery = () =>
  queryOptions({
    queryKey: ["deadlines"],
    queryFn: ({ signal }) => load<DeadlinesData>("/api/deadlines", signal, "We couldn't load your deadlines and payments."),
  });

// enabled: false = never loaded by itself. ContractRecordContext decides when, so the text can't change
// under someone who is editing it.
export const contractQuery = (contractId: string) =>
  queryOptions({
    queryKey: ["contract", contractId],
    queryFn: async ({ signal }): Promise<ContractData> => {
      const data = await load<ContractData>(contractUrl(contractId), signal, "We couldn't load this contract.");
      return { contract: data.contract, finance: data.finance ?? null, userRoles: data.userRoles ?? null };
    },
    enabled: false,
  });

export const conversationQuery = (contractId: string) =>
  queryOptions({
    queryKey: ["conversation", contractId],
    queryFn: ({ signal }) =>
      load<ConversationData>(contractUrl(contractId, "/conversation"), signal, "We couldn't load this conversation."),
  });

// Every page waits for this one, so it fails fast (the defaults are used then) and is rarely asked again.
export const settingsQuery = () =>
  queryOptions({
    queryKey: ["settings"],
    queryFn: ({ signal }) => load<SettingsData>("/api/settings", signal, "We couldn't load your settings."),
    staleTime: 60 * 60 * 1000,
    retry: false,
  });

export const meQuery = () =>
  queryOptions({
    queryKey: ["me"],
    queryFn: ({ signal }) => load<UserProfile>("/api/me", signal, "We couldn't load your profile."),
  });

/** Call after changing a contract: every list that shows contracts loads again (now if it's on screen,
 *  otherwise when it's next opened). Resolves when the ones on screen are up to date. The contract itself
 *  is refreshed with useContractRecord().refresh(). */
export function useInvalidateContractLists() {
  const queryClient = useQueryClient();
  return useCallback(async () => {
    const lists = [contractsQuery(), requestsQuery(), overviewQuery(), deadlinesQuery(), notificationsQuery()];
    await Promise.all(lists.map(({ queryKey }) => queryClient.invalidateQueries({ queryKey })));
  }, [queryClient]);
}
