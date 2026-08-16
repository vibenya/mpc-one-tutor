import type { Metadata } from "next";
import { MpcTutor } from "./MpcTutor";

export const metadata: Metadata = {
  title: "MPC One Tutor",
  description:
    "Интерактивная карта Akai MPC One+ с пошаговыми уроками и сценариями в JSON/YAML.",
};

export default function Home() {
  return <MpcTutor />;
}
