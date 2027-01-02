import { createFileRoute } from "@tanstack/react-router";

import { AuthCard } from "@/components/app/AuthForm";
import { AppLink } from "@/components/common/AppLink";
import { ResendVerification } from "@/components/platform/VerifyEmail";
import { Button } from "@/components/ui/button";
import { loginPath, parseAuthSearch } from "@/lib/auth-path";
import { useSession } from "@/lib/session";
import { pageTitle } from "@/lib/site-config";

/** Where the link in the confirmation email ends up, with `error` set when the link was no good. */
export const Route = createFileRoute("/verify-email")({
  validateSearch: (search: Record<string, unknown>): { next?: string; error?: string } => ({
    ...parseAuthSearch(search),
    ...(typeof search["error"] === "string" ? { error: search["error"] } : {}),
  }),
  head: () => ({ meta: [{ title: pageTitle("Confirm your email") }] }),
  component: VerifyEmailPage,
});

function VerifyEmailPage() {
  const { next, error } = Route.useSearch();
  const { ready, user } = useSession();
  const destination = next ?? "/dashboard";

  if (!ready) return <AuthCard title="Checking your account…">{null}</AuthCard>;
  if (user?.emailVerified) {
    return (
      <AuthCard title="Your email is confirmed" intro="You can now enter competitions and host your own.">
        <Button asChild size="xl" className="w-full">
          <AppLink href={destination}>Continue</AppLink>
        </Button>
      </AuthCard>
    );
  }
  if (!user && !error) {
    return (
      <AuthCard
        title="Log in to continue"
        intro="Log in to see your account. If your email still needs to be confirmed, you can get a new link there."
      >
        <Button asChild size="xl" className="w-full">
          <AppLink href={loginPath(destination)}>Log in</AppLink>
        </Button>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Your email is not confirmed yet" intro="The link may have expired. Links work for 24 hours.">
      {user ? (
        <ResendVerification next={next ?? null} />
      ) : (
        <Button asChild size="xl" className="w-full">
          <AppLink href={loginPath(destination)}>Log in to get a new link</AppLink>
        </Button>
      )}
    </AuthCard>
  );
}
