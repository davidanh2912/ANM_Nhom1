import { z } from "zod";
const bytes = (n) =>
  z
    .string()
    .length(Math.ceil((n * 4) / 3))
    .regex(/^[\w-]+$/)
    .refine((v) => Buffer.from(v, "base64url").toString("base64url") === v);
const box = z.strictObject({
  iv: bytes(12),
  tag: bytes(16),
  ciphertext: z
    .string()
    .min(2)
    .max(16384)
    .regex(/^[\w-]+$/)
    .refine((v) => Buffer.from(v, "base64url").toString("base64url") === v),
});
const wrap = {
  salt: bytes(16),
  wrapped: box.extend({ ciphertext: bytes(32) }),
};
const num = z.int().min(1).max(2147483647);
export const item = z.strictObject({
  id: z.uuidv4(),
  revision: num,
  box,
  generation: num,
});
const email = z.string().trim().max(254).toLowerCase().pipe(z.email());
const password = z.string().min(15).max(256);
const otp = z.string().regex(/^\d{6}$/);
const recovery = z
  .string()
  .trim()
  .toUpperCase()
  .transform((v) => v.replaceAll("-", ""))
  .pipe(z.string().regex(/^[A-Z2-7]{24}$/));
const proof = { password, otp };
export const schema = {
  register: z.strictObject({ email, password, ...wrap }),
  login: z.strictObject({ email, password: z.string().min(1).max(256) }),
  verify: z.union([z.strictObject({ otp }), z.strictObject({ recovery })]),
  reset: z.strictObject({ email, otp, recovery, newPassword: password }),
  password: z.strictObject({ ...proof, newPassword: password }),
  codes: z.strictObject(proof),
  remove: z.strictObject({ revision: num, generation: num }),
  rotate: z.strictObject({
    ...proof,
    ...wrap,
    generation: num,
    items: z.array(item).max(200),
  }),
  empty: z.strictObject({}),
};
