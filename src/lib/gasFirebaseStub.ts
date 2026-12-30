// Stub used ONLY by vite.appsscript.config.ts when bundling apps-script/Index.html,
// because inside Google Apps Script HtmlService all data calls use google.script.run.
export const SCOPES = [] as const;

export const initAuth = (
  _onAuthSuccess?: unknown,
  onAuthFailure?: () => void
) => {
  onAuthFailure?.();
  return () => {};
};

export const googleSignIn = async () => {
  throw new Error('Gunakan akses langsung Google Apps Script.');
};

export const getAccessToken = (): string | null => null;
export const clearAccessToken = () => {};
export const logout = async () => {};
