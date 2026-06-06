// ========== API SERVICE LAYER ==========
// All persistent data lives in the PostgreSQL backend, reached via the shared
// proxy at /api. Only the session nickname stays in localStorage.

const API_BASE = "/api";

export interface ApiMaterial {
  id: number;
  title: string;
  subject: string;
  grade: string;
  year: string;
  professor: string;
  date: string;
  uploader: string;
  coins: number;
  type: string;
  likes: number;
  downloads: number;
  hot: boolean;
  desc: string;
}

export interface ApiCurrentUser {
  nickname: string;
  isAdmin: boolean;
  coins: number;
  uploads: number;
  reputation: number;
  unlocked: number[];
  likedMaterials: number[];
  grade: string;
  direction: string;
}

export interface ApiPublicUser {
  nickname: string;
  coins: number;
  uploads: number;
  reputation: number;
  grade: string;
}

export interface ApiReport {
  id: number;
  materialId: number;
  materialTitle: string;
  reportedBy: string;
  reason: string;
  date: string;
}

export interface ApiSettings {
  defaultPrice: number;
  currentYear: string;
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const msg =
      data && typeof data === "object" && "error" in data
        ? String((data as { error: unknown }).error)
        : "Došlo je do greške. Pokušaj ponovno.";
    throw new Error(msg);
  }
  return data as T;
}

// ===== AUTH =====
export function register(
  nickname: string,
  password: string,
  grade: string,
): Promise<{ user: ApiCurrentUser }> {
  return apiFetch("/auth/register", {
    method: "POST",
    body: JSON.stringify({ nickname, password, grade }),
  });
}

export function login(
  nickname: string,
  password: string,
): Promise<{ user: ApiCurrentUser }> {
  return apiFetch("/auth/login", {
    method: "POST",
    body: JSON.stringify({ nickname, password }),
  });
}

export function getMe(nickname: string): Promise<{ user: ApiCurrentUser }> {
  return apiFetch(`/auth/me?nickname=${encodeURIComponent(nickname)}`);
}

// ===== MATERIALS =====
export function listMaterials(): Promise<ApiMaterial[]> {
  return apiFetch("/materials");
}

export function createMaterial(input: {
  title: string;
  subject: string;
  grade: string;
  year: string;
  professor: string;
  date: string;
  type: string;
  desc: string;
  uploader: string;
  fileData?: string;
}): Promise<{ material: ApiMaterial; user: ApiCurrentUser }> {
  return apiFetch("/materials", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function deleteMaterial(
  id: number,
  nickname: string,
): Promise<{ ok: boolean }> {
  return apiFetch(`/materials/${id}`, {
    method: "DELETE",
    body: JSON.stringify({ nickname }),
  });
}

export function getMaterialFile(id: number): Promise<{ data: string }> {
  return apiFetch(`/materials/${id}/file`);
}

export function unlockMaterial(
  id: number,
  nickname: string,
): Promise<{ user: ApiCurrentUser }> {
  return apiFetch(`/materials/${id}/unlock`, {
    method: "POST",
    body: JSON.stringify({ nickname }),
  });
}

export function likeMaterial(
  id: number,
  nickname: string,
): Promise<{ user: ApiCurrentUser }> {
  return apiFetch(`/materials/${id}/like`, {
    method: "POST",
    body: JSON.stringify({ nickname }),
  });
}

export function updateMaterialPrice(
  id: number,
  coins: number,
  nickname: string,
): Promise<ApiMaterial> {
  return apiFetch(`/materials/${id}/price`, {
    method: "PATCH",
    body: JSON.stringify({ coins, nickname }),
  });
}

export function updateMaterial(
  id: number,
  fields: {
    title?: string;
    subject?: string;
    grade?: string;
    year?: string;
    professor?: string;
    date?: string;
    desc?: string;
    type?: string;
  },
  nickname: string,
): Promise<ApiMaterial> {
  return apiFetch(`/materials/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ ...fields, nickname }),
  });
}

export function downloadMaterial(id: number): Promise<{ ok: boolean }> {
  return apiFetch(`/materials/${id}/download`, { method: "POST" });
}

// ===== REPORTS =====
export function listReports(): Promise<ApiReport[]> {
  return apiFetch("/reports");
}

export function createReport(input: {
  materialId: number;
  materialTitle: string;
  reportedBy: string;
  reason: string;
}): Promise<{ ok: boolean }> {
  return apiFetch("/reports", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function deleteReport(id: number): Promise<{ ok: boolean }> {
  return apiFetch(`/reports/${id}`, { method: "DELETE" });
}

// ===== SUBJECTS =====
export function listSubjects(): Promise<string[]> {
  return apiFetch("/subjects");
}

export function createSubject(name: string): Promise<string[]> {
  return apiFetch("/subjects", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}

export function deleteSubject(name: string): Promise<string[]> {
  return apiFetch(`/subjects/${encodeURIComponent(name)}`, {
    method: "DELETE",
  });
}

export function renameSubject(
  oldName: string,
  newName: string,
): Promise<string[]> {
  return apiFetch(`/subjects/${encodeURIComponent(oldName)}`, {
    method: "PATCH",
    body: JSON.stringify({ name: newName }),
  });
}

// ===== SETTINGS =====
export function getSettings(): Promise<ApiSettings> {
  return apiFetch("/settings");
}

export function updateSettings(s: ApiSettings): Promise<ApiSettings> {
  return apiFetch("/settings", {
    method: "PUT",
    body: JSON.stringify(s),
  });
}

// ===== USERS =====
export function listUsers(): Promise<ApiPublicUser[]> {
  return apiFetch("/users");
}

export function deleteUser(nickname: string): Promise<{ ok: boolean }> {
  return apiFetch(`/users/${encodeURIComponent(nickname)}`, {
    method: "DELETE",
  });
}

export function changeNickname(
  nickname: string,
  newNickname: string,
): Promise<{ user: ApiCurrentUser }> {
  return apiFetch(`/users/${encodeURIComponent(nickname)}/nickname`, {
    method: "POST",
    body: JSON.stringify({ newNickname }),
  });
}

export function changePassword(
  nickname: string,
  oldPassword: string,
  newPassword: string,
): Promise<{ ok: boolean }> {
  return apiFetch(`/users/${encodeURIComponent(nickname)}/password`, {
    method: "POST",
    body: JSON.stringify({ oldPassword, newPassword }),
  });
}
