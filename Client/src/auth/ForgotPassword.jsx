import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  Mail,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import { Link } from "react-router-dom";
import api from "../utils/api";

function ForgotPassword() {
  const [formData, setFormData] = useState({ email: "" });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [resetLink, setResetLink] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const normalizedEmail = useMemo(() => formData.email.trim(), [formData.email]);

  const onChange = (event) => {
    const { name, value } = event.target;
    setFormData((current) => ({
      ...current,
      [name]: value,
    }));
    setErrors((current) => ({ ...current, [name]: "" }));
    setServerError("");
    setSuccessMessage("");
    setResetLink("");
  };

  const validate = () => {
    const nextErrors = {};

    if (!formData.email.trim()) {
      nextErrors.email = "Email is required.";
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      nextErrors.email = "Enter a valid email address.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const submitValue = async (event) => {
    event.preventDefault();

    if (!validate()) {
      return;
    }

    setIsSubmitting(true);
    setServerError("");
    setSuccessMessage("");
    setResetLink("");

    try {
      const email = formData.email.trim();
      const origin =
        typeof window !== "undefined" ? window.location.origin : "";
      const resetPageUrl = `${origin}/reset-password`;
      const resetPageUrlWithEmail = `${resetPageUrl}?email=${encodeURIComponent(email)}`;

      const payload = {
        email,
        frontendBaseUrl: origin,
        appBaseUrl: origin,
        clientUrl: origin,
        origin,
        resetPageUrl,
        redirectUrl: resetPageUrl,
        callbackUrl: resetPageUrl,
        resetUrl: resetPageUrl,
        resetLinkBase: resetPageUrlWithEmail,
        resetPageUrlWithEmail,
      };

      const response = await api.post("/password-reset", payload);

      if (String(response.data?.flag || "").trim() === "0" || response.data?.success === false) {
        throw new Error(response.data?.message || "Error occurred.");
      }

      setSuccessMessage(
        response.data?.message || "Email sent successfully.",
      );
      setResetLink(response.data?.devResetLink || response.data?.resetLink || "");
    } catch (error) {
      setServerError(
        error.response?.data?.message ||
          error.response?.data?.error ||
          error.message ||
          "Error occurred.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen overflow-hidden bg-[radial-gradient(circle_at_top_left,_rgba(251,191,36,0.18),_transparent_30%),radial-gradient(circle_at_top_right,_rgba(15,23,42,0.1),_transparent_28%),linear-gradient(135deg,#f8fafc_0%,#fff7ed_52%,#fffbeb_100%)] px-4 py-12">
      {isSubmitting ? (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-slate-950/35 px-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-white/60 bg-white/95 p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-600">
              <Loader2 className="h-7 w-7 animate-spin" />
            </div>
            <h3 className="mt-4 text-xl font-semibold text-slate-900">Loading...</h3>
            <p className="mt-2 text-sm text-slate-500">
              We&apos;re sending your password reset email now.
            </p>
          </div>
        </div>
      ) : null}

      <div className="mx-auto grid w-full max-w-5xl gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="relative overflow-hidden rounded-[2rem] border border-white/70 bg-slate-950 px-8 py-10 text-white shadow-[0_24px_80px_rgba(15,23,42,0.18)]">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(251,191,36,0.22),_transparent_38%)]" />
          <div className="relative">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm text-amber-200">
              <Sparkles className="h-4 w-4" />
              Password recovery
            </div>
            <h1 className="mt-6 max-w-md text-4xl font-bold leading-tight text-white">
              Get back into your account without the guesswork.
            </h1>
            <p className="mt-4 max-w-lg text-sm leading-6 text-slate-200">
              Enter the email tied to your account and we&apos;ll send a secure reset
              link. The link expires in 30 minutes for safety.
            </p>

            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <ShieldCheck className="h-5 w-5 text-amber-300" />
                <p className="mt-3 text-sm font-semibold">Secure reset link</p>
                <p className="mt-1 text-sm text-slate-300">
                  Each request creates a fresh token and invalidates the old one.
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <Mail className="h-5 w-5 text-amber-300" />
                <p className="mt-3 text-sm font-semibold">Inbox guidance</p>
                <p className="mt-1 text-sm text-slate-300">
                  If you don&apos;t see it quickly, check spam or promotions first.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-[2rem] border border-white/70 bg-white/90 p-8 shadow-[0_24px_80px_rgba(15,23,42,0.12)] backdrop-blur">
          <div className="mb-8 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-900 to-amber-500 text-white shadow-lg">
              <ShieldCheck className="h-7 w-7" />
            </div>
            <h2 className="text-3xl font-bold text-slate-900">Forgot Password</h2>
            <p className="mt-2 text-sm text-slate-500">
              We&apos;ll email you a reset link for your RENTGO account.
            </p>
          </div>

          <form onSubmit={submitValue} className="space-y-5">
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  name="email"
                  placeholder="you@example.com"
                  value={formData.email}
                  onChange={onChange}
                  disabled={isSubmitting}
                  className={`w-full rounded-2xl border bg-slate-50 py-3 pl-11 pr-4 outline-none transition ${
                    errors.email
                      ? "border-red-400"
                      : "border-slate-200 focus:border-amber-400 focus:bg-white"
                  } disabled:cursor-not-allowed disabled:opacity-70`}
                />
              </div>
              {errors.email && <p className="mt-1 text-sm text-red-600">{errors.email}</p>}
            </div>

            {serverError && (
              <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                <div className="flex items-start gap-3">
                  <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" />
                  <div>
                    <p className="font-semibold">Error occurred.</p>
                    <p className="mt-1">{serverError}</p>
                  </div>
                </div>
              </div>
            )}

            {successMessage && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-sm text-emerald-700">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
                  <div>
                    <p className="font-semibold">Reset link sent</p>
                    <p className="mt-1">{successMessage || "Email sent successfully."}</p>
                    {normalizedEmail ? (
                      <p className="mt-2 text-emerald-800/90">
                        We sent it to <span className="font-semibold">{normalizedEmail}</span>.
                      </p>
                    ) : null}
                    {resetLink ? (
                      <a
                        href={resetLink}
                        className="mt-3 inline-flex text-sm font-semibold text-emerald-800 underline underline-offset-4"
                      >
                        Open reset link
                      </a>
                    ) : null}
                  </div>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-4 py-3 font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-70"
            >
              <span>{isSubmitting ? "Loading..." : "Get Password"}</span>
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
            </button>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
              Tips: use the same email you signed up with, then open the newest reset
              email only.
            </div>

            <div className="text-center text-sm text-slate-500">
              Back to{" "}
              <Link to="/login" className="font-semibold text-amber-600 hover:text-amber-700">
                Login
              </Link>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}

export default ForgotPassword;
