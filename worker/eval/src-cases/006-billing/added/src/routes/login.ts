export async function login(email: string, password: string) {
  console.log("login attempt", email, password); //@bug security
  return email.length > 0 && password.length > 0;
}