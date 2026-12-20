import type { AIResponse, AIStatus } from "../types";
import { api } from "./api";

export const aiService = {
  async status(): Promise<AIStatus> {
    const { data } = await api.get<AIStatus>("/ai/status");
    return data;
  },

  async chat(question: string, spoilerFree = true): Promise<AIResponse> {
    const { data } = await api.post<AIResponse>("/ai/chat", {
      question,
      spoiler_free: spoilerFree,
    });
    return data;
  },

  async personalizedChat(
    question: string,
    spoilerFree = true,
  ): Promise<AIResponse> {
    const { data } = await api.post<AIResponse>(
      "/ai/personalized/chat",
      {
        question,
        spoiler_free: spoilerFree,
      },
    );
    return data;
  },
};
