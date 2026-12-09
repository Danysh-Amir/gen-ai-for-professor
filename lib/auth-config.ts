/**
 * Email codes (sign-in codes and password reset) need working SMTP in Supabase.
 * While the Gmail sender is not set up, keep this false: the links are hidden and the pages explain why,
 * instead of people waiting for an email that never arrives. Set to true once SMTP works.
 */
export const EMAIL_CODES_ENABLED = false;

export const EMAIL_PAUSED_MESSAGE = `Email codes are paused while we move to a new email sender. Sign in with your password. If you have forgotten it, email admin.return.signal@gmail.com and we will reset it for you.`;
