export interface User {
  id: string;
  nama: string;
  username?: string;
  email: string;
  nomorTelepon?: string;
  avatarUrl?: string;
  createdAt: string;
  emailConfirmedAt?: string;
}

interface StoredUser {
  id: string;
  nama: string;
  email: string;
  nomorTelepon?: string;
  passwordHash: string;
  createdAt: string;
}

const USERS_STORAGE_KEY = "temubalik_users";
const SESSION_STORAGE_KEY = "temubalik_session";

async function hashPassword(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

function getStoredUsers(): StoredUser[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveStoredUsers(users: StoredUser[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
  } catch {
    // Silently ignore storage quota errors
  }
}

export function getSession(): User | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.user ? parsed.user : null;
  } catch {
    return null;
  }
}

export async function register(
  nama: string,
  email: string,
  password: string,
  nomorTelepon?: string
): Promise<{ success: boolean; user?: User; error?: string }> {
  if (!nama || !nama.trim()) {
    return { success: false, error: "Nama wajib diisi." };
  }
  if (!email || !email.trim()) {
    return { success: false, error: "Email wajib diisi." };
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email.trim())) {
    return { success: false, error: "Format email tidak valid." };
  }
  if (!password) {
    return { success: false, error: "Password wajib diisi." };
  }
  if (password.length < 6) {
    return { success: false, error: "Password minimal 6 karakter." };
  }

  const users = getStoredUsers();
  const normalizedEmail = email.trim().toLowerCase();
  if (users.some((u) => u.email === normalizedEmail)) {
    return {
      success: false,
      error: "Email sudah terdaftar. Silakan masuk.",
    };
  }

  const passwordHash = await hashPassword(password);
  const user: User = {
    id: Date.now().toString(),
    nama: nama.trim(),
    email: normalizedEmail,
    nomorTelepon: nomorTelepon?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };

  saveStoredUsers([
    ...users,
    { ...user, passwordHash } as StoredUser,
  ]);

  return { success: true, user };
}

export async function login(
  email: string,
  password: string
): Promise<{ success: boolean; user?: User; error?: string }> {
  if (!email || !email.trim()) {
    return { success: false, error: "Email wajib diisi." };
  }
  if (!password) {
    return { success: false, error: "Password wajib diisi." };
  }

  const users = getStoredUsers();
  const normalizedEmail = email.trim().toLowerCase();
  const storedUser = users.find((u) => u.email === normalizedEmail);
  if (!storedUser) {
    return { success: false, error: "Email atau password salah." };
  }

  const passwordHash = await hashPassword(password);
  if (passwordHash !== storedUser.passwordHash) {
    return { success: false, error: "Email atau password salah." };
  }

  const user: User = {
    id: storedUser.id,
    nama: storedUser.nama,
    email: storedUser.email,
    nomorTelepon: storedUser.nomorTelepon,
    createdAt: storedUser.createdAt,
  };

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify({ user })
      );
    } catch {
      // Silently ignore storage quota errors
    }
  }

  return { success: true, user };
}

export function logout(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Silently ignore
  }
}

export function getUserById(id: string): User | null {
  if (typeof window === "undefined") return null;
  try {
    const users = getStoredUsers();
    const user = users.find((u) => u.id === id);
    if (!user) return null;
    const { passwordHash, ...userWithoutPassword } = user;
    return userWithoutPassword as User;
  } catch {
    return null;
  }
}

/**
 * Mencari akun legacy berdasarkan email yang dinormalisasi.
 * Mengembalikan daftar akun tanpa passwordHash agar pemanggil dapat
 * memastikan jumlah kecocokan sebelum membuat identity mapping.
 * Aman untuk SSR (mengembalikan [] jika window tidak tersedia).
 */
export function getLegacyUsersByEmail(email: string): User[] {
  if (typeof window === "undefined") return [];
  try {
    const normalizedEmail = email.trim().toLowerCase();
    const users = getStoredUsers();
    return users
      .filter((u) => u.email === normalizedEmail)
      .map(({ passwordHash, ...userWithoutPassword }) => userWithoutPassword);
  } catch {
    return [];
  }
}

export function getCurrentUser(): User | null {
  return getSession();
}
