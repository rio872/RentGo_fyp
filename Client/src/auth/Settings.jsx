import React, { useEffect, useState } from "react";
import { KeyRound, Mail, Phone, Settings2, ShieldCheck, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import api from "../utils/api";
import { getStoredUser } from "../utils/auth";

function Settings() {
  const storedUser = getStoredUser();
  const userId = storedUser?.id || storedUser?.user_id || "";
  const [profile, setProfile] = useState({
    name: storedUser?.name || "",
    email: storedUser?.email || "",
    mobile: "",
    lastLogin: storedUser?.lastLogin || "",
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let isMounted = true;

    const loadProfile = async () => {
      if (!userId) {
        setLoading(false);
        return;
      }

      try {
        const response = await api.get("/get-profile", {
          params: { id: userId },
        });

        if (!isMounted) {
          return;
        }

        setProfile((current) => ({
          ...current,
          name: response.data?.name || current.name,
          email: response.data?.email || current.email,
          mobile: response.data?.mobile || "",
          lastLogin: response.data?.lastLogin || current.lastLogin,
        }));
        setError("");
      } catch (loadError) {
        if (isMounted) {
          setError(
            loadError.response?.data?.message ||
              "Unable to load settings details right now.",
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadProfile();

    return () => {
      isMounted = false;
    };
  }, [userId]);

  const securityRows = [
    {
      title: "Change password",
      description: "Update your password and sign back in securely.",
      actionLabel: "Open Change Password",
      to: "/ChangePassword",
    },
    {
      title: "Profile management",
      description: "Review and update your account details from your profile page.",
      actionLabel: "Open Profile",
      to: "/Profile",
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-white to-amber-50 px-4 py-10">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 rounded-[32px] bg-slate-950 px-8 py-10 text-white shadow-[0_30px_90px_rgba(15,23,42,0.28)]">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <div className="mb-4 inline-flex rounded-2xl bg-white/10 p-3">
                <Settings2 className="h-7 w-7 text-amber-300" />
              </div>
              <h1 className="text-4xl font-bold tracking-tight">Settings</h1>
              <p className="mt-3 max-w-2xl text-sm text-slate-300">
                Manage your account, security, and profile access from one place.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4 text-sm text-slate-200">
              Signed in as <span className="font-semibold text-white">{profile.name || "User"}</span>
            </div>
          </div>
        </div>

        {error && (
          <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <section className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-semibold text-slate-900">Account Info</h2>
            <p className="mt-1 text-sm text-slate-500">
              Core details associated with your account.
            </p>

            <div className="mt-6 grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl bg-slate-50 p-4">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <UserRound className="h-5 w-5" />
                </div>
                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Name</p>
                <p className="mt-2 font-semibold text-slate-900">
                  {loading ? "Loading..." : profile.name || "Not available"}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                  <Mail className="h-5 w-5" />
                </div>
                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Email</p>
                <p className="mt-2 font-semibold text-slate-900">
                  {loading ? "Loading..." : profile.email || "Not available"}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Phone className="h-5 w-5" />
                </div>
                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Mobile</p>
                <p className="mt-2 font-semibold text-slate-900">
                  {loading ? "Loading..." : profile.mobile || "Not available"}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Last Login</p>
                <p className="mt-2 font-semibold text-slate-900">
                  {loading
                    ? "Loading..."
                    : profile.lastLogin
                      ? new Date(profile.lastLogin).toLocaleString()
                      : "Not available"}
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-semibold text-slate-900">Security</h2>
            <p className="mt-1 text-sm text-slate-500">
              Quick access to your password and profile controls.
            </p>

            <div className="mt-6 space-y-4">
              {securityRows.map((row) => (
                <div
                  key={row.title}
                  className="rounded-2xl border border-slate-200 bg-gradient-to-r from-white to-slate-50 p-4"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
                        <KeyRound className="h-5 w-5" />
                      </div>
                      <h3 className="font-semibold text-slate-900">{row.title}</h3>
                      <p className="mt-1 text-sm text-slate-500">{row.description}</p>
                    </div>
                    <Link
                      to={row.to}
                      className="rounded-xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
                    >
                      {row.actionLabel}
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default Settings;
