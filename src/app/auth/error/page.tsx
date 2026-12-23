"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ts/Button";
import { ScreenTitle } from "@/components/ts/TopBar";

export default function AuthErrorPage() {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-md px-gutter py-10">
      <ScreenTitle>Could not finish sign-in</ScreenTitle>
      <p className="mt-3 text-base text-ink-2">
        The link may have expired. Request a new email and try again. This does not change your vault
        passphrase.
      </p>
      <Button className="mt-6 w-full" onClick={() => router.push("/")}>
        Back
      </Button>
    </div>
  );
}
