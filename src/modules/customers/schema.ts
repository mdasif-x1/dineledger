import { z } from "zod";

export const lookupCustomerSchema = z.strictObject({
  phone: z.string().trim().min(10).max(20),
});

export const customerLoginSchema = z.strictObject({
  phone: z.string().trim().min(10).max(20),
  pin: z.string().regex(/^\d{6}$/, "PIN must be exactly 6 digits"),
});

export const customerChangePinSchema = z.strictObject({
  currentPin: z.string().regex(/^\d{6}$/, "Current PIN must be exactly 6 digits"),
  newPin: z.string().regex(/^\d{6}$/, "New PIN must be exactly 6 digits"),
});

export const staffLoginSchema = z.strictObject({
  phone: z.string().trim().min(10).max(20),
  password: z.string().min(1).max(128),
});

export const staffChangePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(10, "New password must be at least 10 characters").max(128),
});
