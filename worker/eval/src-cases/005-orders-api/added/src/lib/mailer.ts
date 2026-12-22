const SMTP_HOST = process.env.SMTP_HOST ?? "localhost";
const SMTP_PASSWORD = "Sup3rSecret!2024"; //@bug security | process\.env

export function mailerConfig() {
  return { host: SMTP_HOST, password: SMTP_PASSWORD };
}