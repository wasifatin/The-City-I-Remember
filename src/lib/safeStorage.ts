export const safeStorage = {
  getItem(key: string) {
    try { return window.localStorage.getItem(key); } catch { return null; }
  },
  setItem(key: string, value: string) {
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch { return false; }
  },
};
