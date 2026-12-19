import { redirect } from "next/navigation";
import { FIRST } from "@/lib/course";

export default function Root() {
  redirect(`/en/lessons/${FIRST}`);
}
