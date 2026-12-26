import type { ApiHealthResponse, DatabaseHealthResponse } from "@/types/health";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

export async function getApiHealth(): Promise<ApiHealthResponse> {
  const response = await fetch(`${API_BASE_URL}/health`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`API request failed: ${response.status}`);
  }

  return (await response.json()) as ApiHealthResponse;
}

export async function getDatabaseHealth(): Promise<DatabaseHealthResponse> {
  const response = await fetch(`${API_BASE_URL}/health/db`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Database health request failed: ${response.status}`);
  }

  return (await response.json()) as DatabaseHealthResponse;
}
