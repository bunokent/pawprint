import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";

export type ApplicationStatus = "pending" | "accepted" | "rejected";

export interface AdoptionApplication {
  id: string;
  flyer: {
    id: string;
    mode: string;
    pet: {
      id: string;
      name: string | null;
      species: string;
      breed: string | null;
      color: string | null;
      photo_path: string | null;
      photo_url: string;
    };
  };
  applicant: {
    id: string;
    email: string;
    display_name: string | null;
  };
  message: string | null;
  home_type: string | null;
  has_yard: boolean;
  experience_with_pets: string | null;
  other_pets: boolean;
  children_in_home: boolean;
  status: ApplicationStatus;
  created_at: string;
  updated_at: string;
}

export interface ApplicationCreateInput {
  flyer_id: string;
  message?: string;
  home_type?: string;
  has_yard?: boolean;
  experience_with_pets?: string;
  other_pets?: boolean;
  children_in_home?: boolean;
}

export interface ApplicationActionInput {
  status: "accepted" | "rejected";
}

export const adoptionsKeys = {
  all: ["adoptions"] as const,
  review: (flyerId?: string) => [...adoptionsKeys.all, "review", flyerId] as const,
  mine: ["adoptions", "mine"] as const,
};

export const reviewApplicationsQuery = (flyerId?: string) =>
  queryOptions({
    queryKey: adoptionsKeys.review(flyerId),
    queryFn: async () => {
      const search = new URLSearchParams();
      if (flyerId) search.set("flyer", flyerId);
      const { data } = await api.get<{ results: AdoptionApplication[] }>(`/adoptions/review?${search.toString()}`);
      return data.results;
    },
  });

export const myApplicationsQuery = () =>
  queryOptions({
    queryKey: adoptionsKeys.mine,
    queryFn: async () => {
      const { data } = await api.get<AdoptionApplication[]>("/adoptions/mine");
      return data;
    },
  });

export function useApplyToAdopt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ApplicationCreateInput) =>
      api
        .post<AdoptionApplication>("/adoptions", input)
        .then((r) => r.data),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adoptionsKeys.all });
    },
  });
}

export function useDecideApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: { status: "accepted" | "rejected" } }) =>
      api
        .post<AdoptionApplication>(`/adoptions/review/${id}/action`, input)
        .then((r) => r.data),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adoptionsKeys.all });
    },
  });
}

export function useContactApplicant() {
  return useMutation({
    mutationFn: (id: string) =>
      api.post(`/adoptions/review/${id}/contact`).then((r) => r.data),
  });
}
