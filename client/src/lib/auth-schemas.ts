// Validaciones de los formularios de acceso: UNA sola definicion para login, registro, recuperar y nueva contraseña.
import { z } from "zod";
import { EMAIL_MAX, PASSWORD_MAX, PASSWORD_MIN } from "@shared/limits";

export const emailSchema = z.string().trim().email("Ingresa un email válido").max(EMAIL_MAX, `El email admite hasta ${EMAIL_MAX} caracteres`);

/** Para entrar: solo el minimo (no bloquear contraseñas que ya existen). */
export const loginPasswordSchema = z.string().min(PASSWORD_MIN, `La contraseña debe tener al menos ${PASSWORD_MIN} caracteres`);

/** Para crear o cambiar la contraseña. */
export const newPasswordSchema = loginPasswordSchema.max(PASSWORD_MAX, `La contraseña admite hasta ${PASSWORD_MAX} caracteres`);
