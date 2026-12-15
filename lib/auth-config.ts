/**
 * Email codes (sign-in codes and password reset) need working SMTP in Supabase.
 * Custom Gmail SMTP was set up on 16 Dec 2026, so codes are on. Set this back to false if the sender
 * stops working: the links are then hidden and the pages explain why.
 */
export const EMAIL_CODES_ENABLED = true;

export const EMAIL_PAUSED_MESSAGE = `Email codes are paused while we move to a new email sender. Sign in with your password. If you have forgotten it, email admin.return.signal@gmail.com and we will reset it for you.`;
