export function getInstallUrl(): string | null {
  const url = process.env.NEXT_PUBLIC_GITHUB_APP_INSTALL_URL;
  if (!url) {
    console.error("NEXT_PUBLIC_GITHUB_APP_INSTALL_URL is not set");
    return null;
  }
  return url;
}