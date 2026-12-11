import { redirect } from "next/navigation";

// Sharing now lives in "My cards".
export default function SharePage() {
  redirect("/wallet");
}
