import { z } from "zod";

// Public registration choices — ADMIN must NEVER appear as a registration option.
export const REGISTRATION_ROLES = ["student", "hod", "hr"] as const;
export type RegistrationRole = (typeof REGISTRATION_ROLES)[number];

export const ACCOUNT_TYPES = ["student", "hod", "hr"] as const;
export type AccountType = RegistrationRole;

// Designated initial administrator email (for server/DB bootstrap reference only;
// NEVER trusted from client signup metadata).
export const ADMIN_DESIGNATED_EMAIL = "siddu.dude.dev@gmail.com";

export const PENDING_APPROVAL_MESSAGE =
  "Your institutional account is pending administrator verification.";

export const signInSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export const signUpSchema = z
  .object({
    fullName: z.string().min(2, "Enter your full name"),
    email: z.string().email("Enter a valid email address"),
    accountType: z.enum(["student", "hod", "hr"], {
      required_error: "Select an account type",
    }),
    employeeId: z.string().optional(),
    designation: z.string().optional(),
    institution: z.string().optional(),
    organization: z.string().optional(),
    department: z.string().optional(),
    supportingNotes: z.string().optional(),
    password: z
      .string()
      .min(8, "Use at least 8 characters")
      .regex(/[A-Za-z]/, "Include at least one letter")
      .regex(/[0-9]/, "Include at least one number"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  })
  .superRefine((data, ctx) => {
    if (data.accountType === "hod") {
      if (!data.employeeId?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Employee ID is required for HOD registration.",
          path: ["employeeId"],
        });
      }
      if (!data.designation?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Designation is required for HOD registration.",
          path: ["designation"],
        });
      }
      if (!data.institution?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Institution is required for HOD registration.",
          path: ["institution"],
        });
      }
      if (!data.department?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Requested department is required for HOD registration.",
          path: ["department"],
        });
      }
    }
    if (data.accountType === "hr") {
      if (!data.organization?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Organization is required for HR registration.",
          path: ["organization"],
        });
      }
      if (!data.designation?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Designation is required for HR registration.",
          path: ["designation"],
        });
      }
    }
  });

export const forgotPasswordSchema = z.object({
  email: z.string().email("Enter a valid email address"),
});

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
