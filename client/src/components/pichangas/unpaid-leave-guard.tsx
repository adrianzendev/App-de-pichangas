import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { HoldCountdown } from "@/components/pichangas/hold-countdown";
import { backTarget, setLeaveGuard } from "@/lib/nav-origin";

/**
 * Aviso al retroceder con entradas reservadas sin pagar: "Completa tu pago" con el tiempo que queda.
 * Cubre los botones "Volver" de la app (via `leaveWith`) y el boton atras del navegador (una entrada centinela en el historial).
 * Elegir "Salir" deja la reserva viva hasta que venza su plazo; "Completar pago" lleva a Confirmar y pagar.
 */
export function UnpaidLeaveGuard({ iso, payPath }: { iso: string; payPath: string }) {
  const [, setLocation] = useLocation();
  const [open, setOpen] = useState(false);
  const proceed = useRef<(() => void) | null>(null);

  useEffect(() => {
    const ask = (go: () => void) => { proceed.current = go; setOpen(true); return true; };
    setLeaveGuard(ask);

    // Boton atras del navegador: una entrada centinela absorbe el retroceso; se vuelve a poner y se pregunta.
    let sentinel = true;
    if (!window.history.state?.unpaidGuard) window.history.pushState({ unpaidGuard: true }, "");
    const onPop = () => {
      // Llegar a una entrada centinela (volver desde Confirmar y pagar) no es salir; salir es caer en la entrada de antes.
      if (!sentinel || window.history.state?.unpaidGuard) return;
      window.history.pushState({ unpaidGuard: true }, "");
      ask(() => setLocation(backTarget()));
    };
    window.addEventListener("popstate", onPop);
    return () => {
      sentinel = false;
      window.removeEventListener("popstate", onPop);
      setLeaveGuard(null);
    };
  }, []);

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogContent className="mx-4">
        <AlertDialogHeader>
          <AlertDialogTitle>Completa tu pago</AlertDialogTitle>
          <AlertDialogDescription>
            Tienes entradas reservadas sin pagar. Paga en <HoldCountdown iso={iso} /> o las perderás.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => { const go = proceed.current; proceed.current = null; go?.(); }}>Salir</AlertDialogCancel>
          <AlertDialogAction onClick={() => { proceed.current = null; setLocation(payPath); }}>Completar pago</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
