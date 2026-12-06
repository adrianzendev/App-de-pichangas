// Canal de soporte (WhatsApp). Un solo origen: lo usan el menu de cuenta y las paginas legales.
import { SUPPORT_PHONE } from "@shared/site";

export const SUPPORT_URL = `https://wa.me/${SUPPORT_PHONE}?text=${encodeURIComponent("Hola necesito ayuda")}`;
export const SUPPORT_PHONE_LABEL = `+${SUPPORT_PHONE.replace(/^(\d{2})(\d{3})(\d{3})(\d{3})$/, "$1 $2 $3 $4")}`;
