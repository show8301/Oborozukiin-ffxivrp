// Rejection sampling avoids modulo bias; reject whole strings missing either class.
export function generateTemporaryPassword() {
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (;;) {
    let password='';
    while(password.length<16) {
      const bytes=crypto.getRandomValues(new Uint8Array(32));
      for(const byte of bytes) if(byte<248 && password.length<16) password+=alphabet[byte%62];
    }
    if(/[A-Za-z]/.test(password)&&/[0-9]/.test(password))return password;
  }
}
