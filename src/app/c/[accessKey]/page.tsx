import { ControlSpaceClient } from "@/features/admin/ControlSpaceClient";
import {
  ADMIN_COOKIE_NAME,
  isControlSpaceConfigured,
  verifyAdminPathSecret,
  verifySignedAdminSessionToken,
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
  const sessionToken = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  const initiallyAuthenticated = verifySignedAdminSessionToken(sessionToken);

  return (
    <ControlSpaceClient
      accessKey={accessKey}
      initiallyAuthenticated={initiallyAuthenticated}
    />
  );
}
