import { z } from "zod";

// Required text: trimmed, must not be empty.
const requiredText = z.string().trim().min(1);

// Optional text: an empty form input ("") becomes undefined, so Prisma stores NULL.
// Matters for thaiId (@unique) — two customers with "" would collide, NULLs don't.
const optionalText = z
  .string()
  .trim()
  .optional()
  .transform((s) => s || undefined);

// Body of POST /intake — one customer, one vehicle, one claim, created together.
// Only fields staff type in; ids, customerId/vehicleId, stage, eClaimNo, contactDate are set server-side.
export const intakeSchema = z.object({
  customer: z.object({
    name: requiredText,
    phone: requiredText,
    thaiId: optionalText,
    driverLicenseNo: optionalText,
  }),
  vehicle: z.object({
    VIN: requiredText,
    licensePlate: requiredText,
    province: requiredText,
    brand: optionalText,
    model: optionalText,
  }),
  claim: z.object({
    insurerId: z.coerce.number().int().positive(),
    claimDocNo: requiredText,
    dropOff: z.boolean().default(false),
    dropOffDate: z.coerce.date().optional(), // JSON sends dates as strings
  }),
});

export type IntakeInput = z.infer<typeof intakeSchema>;
