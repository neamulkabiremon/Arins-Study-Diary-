"use client";
import { useParams } from "next/navigation";
import { CareerTrack } from "@/components/CareerPractice";
import { getSessionUser } from "@/lib/session";
import { useDiary } from "@/lib/diary-store";
export default function Page() {
  const { track } = useParams<{ track: string }>();
  const { demoMode } = useDiary();
  const owner = !demoMode && getSessionUser()?.id;
  return owner && (track === "interview" || track === "awsExam") ? (
    <CareerTrack key={owner + track} owner={owner} track={track} />
  ) : null;
}
