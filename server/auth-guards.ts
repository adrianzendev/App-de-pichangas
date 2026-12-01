import type { Request, Response } from "express";
import { getAuthUser } from "./auth-user";

/** Exige sesion de administrador. Responde 401/403 y devuelve false si no la hay; el llamador debe cortar con `return`. */
export function requireAdminUser(req: Request, res: Response): boolean {
  const user = getAuthUser(req);
  if (!user) { res.status(401).json({ message: "Inicia sesión para continuar" }); return false; }
  if (user.userType !== "admin") { res.status(403).json({ message: "Acceso restringido al administrador" }); return false; }
  return true;
}

/** Middleware: deja pasar los GET y exige administrador para cualquier otro metodo (escritura). */
export const adminOnlyWrites = (req: any, res: any, next: any) => {
  if (req.method === 'GET') return next();
  const user = getAuthUser(req);
  if (!user) return res.status(401).json({ message: "Authentication required" });
  if (user.userType !== 'admin') return res.status(403).json({ message: "Acceso restringido al administrador" });
  return next();
};
