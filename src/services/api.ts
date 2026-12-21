import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'renime_access_token';

export const api = axios.create({
  baseURL:
    import.meta.env.VITE_API_BASE_URL ||
    'http://127.0.0.1:8000/api',
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token =
    sessionStorage.getItem(TOKEN_STORAGE_KEY) ||
    localStorage.getItem(TOKEN_STORAGE_KEY);

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const responseData: unknown = error.response?.data;
    if (typeof responseData === 'object' && responseData !== null) {
      if ('detail' in responseData && typeof responseData.detail === 'string') {
        return responseData.detail;
      }

      if ('message' in responseData && typeof responseData.message === 'string') {
        return responseData.message;
      }
    }

    return error.message || 'The request failed.';
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'An unexpected error occurred.';
}

export const animeAPI = {
  browse: async (params = {}) =>
    (await api.get('/anime', { params })).data,

  search: async (query: string, limit = 10) =>
    (await api.get<import('../types').AnimePage>('/anime/search', {
      params: { q: query, limit },
    })).data,

  details: async (id: number) =>
    (await api.get(`/anime/${id}`)).data,

  popular: async (limit = 20) =>
    (await api.get('/anime/popular', {
      params: { limit },
    })).data,

  topRated: async (limit = 20) =>
    (await api.get('/anime/top-rated', {
      params: { limit },
    })).data,

  latest: async (limit = 20) =>
    (await api.get('/anime/latest', {
      params: { limit },
    })).data,

  similar: async (id: number, topK = 10) =>
    (await api.get(`/anime/${id}/similar`, {
      params: { top_k: topK },
    })).data,

  genres: async () =>
    (await api.get('/genres')).data,
};

export const searchAPI = {
  hybrid: async (
    query: string,
    mode = 'deep',
    filters = {},
  ) =>
    (await api.post('/search/hybrid', {
      ...filters,
      query,
      mode,
      top_k: 20,
    })).data,

  semantic: async (query: string) =>
    (await api.post('/search/semantic', {
      query,
      top_k: 20,
    })).data,
};

export const authAPI = {
  login: async (email: string, password: string) =>
    (await api.post('/users/login', {
      email,
      password,
    })).data,

  register: async (
    username: string,
    email: string,
    password: string,
  ) =>
    (await api.post('/users/register', {
      username,
      email,
      password,
    })).data,

  me: async () =>
    (await api.get('/users/me')).data,
};

export const aiAPI = {
  chat: async (
    question: string,
    spoilerFree = true,
    personalized = false,
  ) =>
    (await api.post(
      personalized
        ? '/ai/personalized/chat'
        : '/ai/chat',
      {
        question,
        spoiler_free: spoilerFree,
      },
    )).data,
};

export const systemAPI = {
  health: async () =>
    (await api.get('/health')).data,

  stats: async () =>
    (await api.get('/stats')).data,

  evaluation: async () =>
    (await api.get('/evaluation')).data,
};

export default api;