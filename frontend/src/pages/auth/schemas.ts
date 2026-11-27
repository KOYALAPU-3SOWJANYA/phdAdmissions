import { z } from "zod";

export const passwordRule = z
  .string()
  .min(8, "At least 8 characters")
  .regex(/[A-Z]/, "Add an upper case letter")
  .regex(/[a-z]/, "Add a lower case letter")
  .regex(/\d/, "Add a number")
  .regex(/[^A-Za-z0-9]/, "Add a symbol such as @ or #");

export const mobileRule = z.string().regex(/^\+?[0-9]{10,15}$/, "Enter a valid mobile number (10 to 15 digits)");
export const otpRule = z.string().regex(/^\d{6}$/, "Enter the 6 digit OTP");
