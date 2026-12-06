import { CURRENT_USER_KEY } from "@/lib/query-keys";
import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ADMIN_ROUTES } from "@/lib/routes";
import { consumePostLogin } from "@/lib/post-login";

/**
 * /login y /register: si al abrir la pantalla ya hay sesion, se va a la app (panel o feed).
 * Solo mira el primer estado resuelto: un login hecho en esta pantalla navega por su cuenta (no se pisa su destino).
 */
export function useRedirectIfLoggedIn() {
  const [, setLocation] = useLocation();
  const { data: user, isLoading } = useQuery<{ userType?: string } | null>({ queryKey: CURRENT_USER_KEY });
  const checked = useRef(false);
  useEffect(() => {
    if (isLoading || checked.current) return;
    checked.current = true;
    if (!user) return;
    setLocation(user.userType === "admin" ? ADMIN_ROUTES.overview : consumePostLogin(), { replace: true });
  }, [isLoading, user, setLocation]);
}
