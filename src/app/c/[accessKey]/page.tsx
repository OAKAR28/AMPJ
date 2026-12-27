import { ControlSpaceClient } from "@/features/admin/ControlSpaceClient";
import { getPlaceRepository } from "@/infrastructure/repositories";
import {
  decodeVerifiedAdminSession,
  isControlSpaceConfigured,
  readAdminCookieToken,
  verifyAdminPathSecret,
} from "@/infrastructure/security/adminAuth";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Control Space",
  referrer: "no-referrer",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

interface ControlSpacePageProps {
  params: Promise<{ accessKey: string }>;
}

export default async function HiddenControlSpacePage({
  params,
}: ControlSpacePageProps) {
  const { accessKey } = await params;

  // Fail-closed stealth gate: unconfigured or mismatched secret returns 404 Not Found
  if (!isControlSpaceConfigured() || !verifyAdminPathSecret(accessKey)) {
    notFound();
  }

  const cookieStore = await cookies();
  const sessionToken = readAdminCookieToken(cookieStore);
  const decoded = decodeVerifiedAdminSession(sessionToken);
  let initiallyAuthenticated = false;
  if (decoded) {
    const repo = getPlaceRepository();
    initiallyAuthenticated = !(await repo.isAdminSessionRevoked(decoded.jti));
  }

  return (
    <ControlSpaceClient
      accessKey={accessKey}
      initiallyAuthenticated={initiallyAuthenticated}
    />
  );
}
