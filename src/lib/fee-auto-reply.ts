// Automatic reply about the publication fee. The Gmail auto-reply uses the same
// text from scripts/gmail-auto-reply.txt; tests/contact.test.ts keeps them identical.
export const FEE_REPLY_SUBJECT = 'AGM Journal: automatic reply';

export const FEE_REPLY_BODY = `Dear Colleague,

Thank you for contacting AGM Journal. This is an automatic reply: we have received your message, and the editorial office will respond as soon as possible.

Publication fee
Submitting a manuscript is free of charge. The publication fee is 300,000 UZS (approximately USD 25 at the current exchange rate of the Central Bank of Uzbekistan).

Discount for partner institutions
Authors from our subscribed partner institutions are eligible for a discounted fee. The discounted rate is set by each partner institution itself, so please contact your institution for the exact amount.

The fee does not affect the editorial decision: every manuscript goes through peer review, and payment does not guarantee acceptance.

Submit a manuscript: https://agmjoural.uz/en/submit
Journal website: https://agmjoural.uz

Kind regards,
Editorial Office
AGM Journal
AGM Scientific Publishing Academy`;

/** Like Gmail's auto-reply: at most one automatic reply per address in this window. */
export const FEE_REPLY_WINDOW_MS = 4 * 24 * 60 * 60 * 1000;

export function feeReplyKey(email: string, now = Date.now()) {
  return `contact-fee-reply:${email.trim().toLowerCase()}:${Math.floor(now / FEE_REPLY_WINDOW_MS)}`;
}
