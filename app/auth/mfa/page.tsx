
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Factor } from "@supabase/supabase-js";

export default function MFASetupPage() {
  const [factor, setFactor] = useState<Factor | null>(null);
  const [qr, setQr] = useState("");
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");

  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [nextPath, setNextPath] = useState("/manage");

  useEffect(() => {
    let active = true;

    async function initializeMFA() {
      try {
        const requestedNext = new URLSearchParams(window.location.search).get("next");
        if (requestedNext && requestedNext.startsWith("/") && !requestedNext.startsWith("//")) setNextPath(requestedNext);
        const supabase = createSupabaseBrowserClient();

        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (userError) throw userError;

        if (!user) {
          throw new Error(
            "Authentication required. Please sign in first."
          );
        }

        const {
          data: factors,
          error: factorsError,
        } = await supabase.auth.mfa.listFactors();

        if (factorsError) throw factorsError;

        // A verified factor still needs a fresh challenge after password login
        // to raise the session to AAL2. Do not mark it complete until challenge
        // verification succeeds in this session.
        const verifiedFactor = factors.totp.find(
          (item) => String(item.status) === "verified"
        );

        if (verifiedFactor) {
          if (active) {
            setFactor(verifiedFactor);
            setMessage("Your authenticator is registered. Enter its current six-digit code to continue.");
          }
          return;
        }

        // A pending enrollment has no recoverable QR secret after a page reload.
        // Remove that incomplete factor and create a fresh enrollment with a new QR.
        const pendingFactor = factors.totp.find(
          (item) => String(item.status) === "unverified"
        );
        if (pendingFactor) {
          const { error: removePendingError } = await supabase.auth.mfa.unenroll({ factorId: pendingFactor.id });
          if (removePendingError) throw removePendingError;
        }

        // Create a new TOTP enrollment.
        const {
          data: enrollment,
          error: enrollmentError,
        } = await supabase.auth.mfa.enroll({
          factorType: "totp",
          friendlyName: "ValvTech staff authenticator",
        });

        if (enrollmentError) throw enrollmentError;

        // Retrieve the actual Factor object from Supabase.
        const {
          data: refreshedFactors,
          error: refreshError,
        } = await supabase.auth.mfa.listFactors();

        if (refreshError) throw refreshError;

        const newPendingFactor = refreshedFactors.totp.find(
          (item) => String(item.status) === "unverified"
        );

        if (!newPendingFactor) {
          throw new Error(
            "Enrollment was created, but the pending factor could not be retrieved."
          );
        }

        if (active) {
          setFactor(newPendingFactor);
          setQr(enrollment.totp.qr_code);
          setSecret(enrollment.totp.secret);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to initialize MFA."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void initializeMFA();

    return () => {
      active = false;
    };
  }, []);

  async function verifyMFA(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!factor) {
      setError("No authenticator enrollment is available.");
      return;
    }

    if (!/^\d{6}$/.test(code)) {
      setError("Enter a valid six-digit authenticator code.");
      return;
    }

    setVerifying(true);
    setError("");
    setMessage("");

    try {
      const supabase = createSupabaseBrowserClient();

      const {
        data: challenge,
        error: challengeError,
      } = await supabase.auth.mfa.challenge({
        factorId: factor.id,
      });

      if (challengeError) throw challengeError;

      const {
        error: verificationError,
      } = await supabase.auth.mfa.verify({
        factorId: factor.id,
        challengeId: challenge.id,
        code,
      });

      if (verificationError) throw verificationError;

      setVerified(true);
      setCode("");

      setMessage(
        "MFA successfully verified and enabled for your account."
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Authenticator verification failed. Please try again."
      );
    } finally {
      setVerifying(false);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gray-50 p-6">
        <div className="text-center">
          <p className="font-semibold text-gray-900">
            ValvTech Security
          </p>
          <p className="mt-2 text-sm text-gray-500">
            Loading authentication configuration...
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 p-5">
      <section className="w-full max-w-xl space-y-6 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
        <header className="space-y-2">
          <p className="text-xs font-bold tracking-[0.2em] text-gray-500">
            VALVTECH SECURITY
          </p>

          <h1 className="text-2xl font-bold tracking-tight text-gray-950">
            Multi-factor authentication
          </h1>

          <p className="text-sm leading-6 text-gray-600">
            Add an additional layer of protection to your
            ValvTech account using an authenticator application.
          </p>
        </header>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            {error}
          </div>
        )}

        {message && (
          <div
            role="status"
            className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800"
          >
            {message}
          </div>
        )}

        {verified ? (
          <div className="space-y-3 rounded-xl border border-green-200 p-5">
            <h2 className="font-semibold text-gray-900">
              Authenticator verified
            </h2>

            <p className="text-sm leading-6 text-gray-600">
              Your staff session has reached the required MFA assurance level.
            </p>
            <a href={nextPath} className="inline-flex items-center rounded-lg bg-slate-900 px-5 py-3 text-sm font-semibold text-white">Continue to ValvTech workspace</a>
          </div>
        ) : (
          <>
            <section className="space-y-4">
              <div>
                <h2 className="font-semibold text-gray-900">
                  1. Connect your authenticator
                </h2>

                <p className="mt-1 text-sm text-gray-600">
                  Scan the QR code using your authenticator
                  application.
                </p>
              </div>

              {qr ? (
                <div className="flex justify-center rounded-xl border bg-white p-5">
                  <img
                    src={qr}
                    alt="ValvTech authenticator enrollment QR code"
                    className="h-52 w-52 object-contain"
                  />
                </div>
              ) : (
                <div className="rounded-xl border bg-gray-50 p-4 text-sm text-gray-600">
                  Your authenticator is already registered. Enter the current code below.
                </div>
              )}

              {secret && (
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-gray-800">
                    Manual setup key
                  </label>

                  <code className="block break-all rounded-lg bg-gray-100 p-4 text-sm text-gray-800">
                    {secret}
                  </code>

                  <p className="text-xs text-gray-500">
                    Keep this key private. Anyone with access
                    to it may be able to configure your authenticator.
                  </p>
                </div>
              )}
            </section>

            <section className="space-y-4 border-t pt-5">
              <div>
                <h2 className="font-semibold text-gray-900">
                  2. Verify your authenticator
                </h2>

                <p className="mt-1 text-sm text-gray-600">
                  Enter the six-digit code currently displayed
                  in your authenticator application.
                </p>
              </div>

              <form
                onSubmit={verifyMFA}
                className="space-y-4"
              >
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(event) =>
                    setCode(
                      event.target.value
                        .replace(/\D/g, "")
                        .slice(0, 6)
                    )
                  }
                  placeholder="000000"
                  aria-label="Six-digit authenticator code"
                  className="w-full rounded-lg border border-gray-300 px-4 py-4 text-center text-2xl tracking-[0.5em] outline-none transition focus:border-gray-900 focus:ring-2 focus:ring-gray-200"
                />

                <button
                  type="submit"
                  disabled={
                    verifying ||
                    code.length !== 6 ||
                    !factor
                  }
                  className="w-full rounded-lg bg-gray-950 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {verifying
                    ? "Verifying authenticator..."
                    : "Verify and enable MFA"}
                </button>
              </form>
            </section>
          </>
        )}

        <footer className="border-t pt-4 text-xs leading-5 text-gray-500">
          ValvTech account security. Authenticator enrollment
          and verification are handled through Supabase.
        </footer>
      </section>
    </main>
  );
}
