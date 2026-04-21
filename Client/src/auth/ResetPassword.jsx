import React, { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff, Lock, MailCheck } from "lucide-react";
import api from "../utils/api";

function ResetPassword() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const email = useMemo(() => searchParams.get("email") || "", [searchParams]);
  const token = useMemo(() => searchParams.get("token") || "", [searchParams]);

  const [formData, setFormData] = useState({
    password: "",
    confirmPassword: "",
  });

  const [errors, setErrors] = useState({});
  const [serverMessage, setServerMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));

    setErrors((prev) => ({
      ...prev,
      [name]: "",
    }));

    setServerMessage("");
    setSuccessMessage("");
  };

  const validateForm = () => {
    const nextErrors = {};

    if (!email) {
      nextErrors.email = "Email is missing from the reset link.";
    }

    if (!token) {
      nextErrors.token = "Reset token is missing from the reset link.";
    }

    if (!formData.password) {
      nextErrors.password = "New password is required.";
    } else if (formData.password.length < 6) {
      nextErrors.password = "Password must be at least 6 characters.";
    }

    if (!formData.confirmPassword) {
      nextErrors.confirmPassword = "Please confirm your password.";
    } else if (formData.confirmPassword !== formData.password) {
      nextErrors.confirmPassword = "Passwords do not match.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!validateForm()) return;

    setIsSubmitting(true);
    setServerMessage("");
    setSuccessMessage("");

    try {
      const payload = {
        email,
        token,
        password: formData.password,
        confirmPassword: formData.confirmPassword,
      };

      const response = await api.post("/reset-password", payload);

      const message =
        response.data?.message || "Password reset successfully.";

      setSuccessMessage(message);

      setFormData({
        password: "",
        confirmPassword: "",
      });

      setTimeout(() => {
        navigate("/login");
      }, 1500);
    } catch (error) {
      setServerMessage(
        error.response?.data?.message ||
          error.response?.data?.error ||
          "Unable to reset password. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#faf6ef] via-[#f7eddc] to-[#fffaf4] px-4 py-10">
      <div className="mx-auto max-w-3xl">
        <div className="overflow-hidden rounded-[36px] border border-[#ecd9b7] bg-white/70 shadow-[0_20px_60px_rgba(111,78,55,0.15)] backdrop-blur-md">
          <div className="px-6 py-10 sm:px-10">
            <div className="mb-8 text-center">
              <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-[24px] bg-gradient-to-br from-[#ffcc33] to-[#f2a900] shadow-lg">
                <Lock className="h-9 w-9 text-white" />
              </div>

              <h1 className="text-4xl font-bold text-[#14213d]">
                Reset Password
              </h1>
              <p className="mt-3 text-lg text-[#5c6b86]">
                Set a new password for your RENTGO account.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-7">
              {serverMessage ? (
                <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                  {serverMessage}
                </div>
              ) : null}

              {successMessage ? (
                <div className="rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
                  {successMessage}
                </div>
              ) : null}

              {(errors.email || errors.token) && !serverMessage ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
                  {errors.email || errors.token}
                </div>
              ) : null}

              <div>
                <label className="mb-3 block text-sm font-semibold text-[#42526b]">
                  Email
                </label>

                <div className="flex items-center rounded-[22px] border border-[#d9e0ea] bg-[#f8fbff] px-4 py-4">
                  <MailCheck className="mr-3 h-5 w-5 text-[#8ea0b8]" />
                  <input
                    type="email"
                    value={email}
                    readOnly
                    className="w-full bg-transparent text-xl text-[#222] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-3 block text-sm font-semibold text-[#42526b]">
                  New Password
                </label>

                <div className="flex items-center rounded-[22px] border border-[#d9e0ea] bg-[#f8fbff] px-4 py-4">
                  <input
                    type={showPassword ? "text" : "password"}
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="Enter your new password"
                    className="w-full bg-transparent text-xl text-[#222] outline-none placeholder:text-[#98a3b3]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="ml-3 text-[#607089]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-6 w-6" />
                    ) : (
                      <Eye className="h-6 w-6" />
                    )}
                  </button>
                </div>

                {errors.password ? (
                  <p className="mt-2 text-sm text-red-500">{errors.password}</p>
                ) : null}
              </div>

              <div>
                <label className="mb-3 block text-sm font-semibold text-[#42526b]">
                  Confirm Password
                </label>

                <div className="flex items-center rounded-[22px] border border-[#d9e0ea] bg-[#f8fbff] px-4 py-4">
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    name="confirmPassword"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    placeholder="Confirm your new password"
                    className="w-full bg-transparent text-xl text-[#222] outline-none placeholder:text-[#98a3b3]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setShowConfirmPassword((prev) => !prev)
                    }
                    className="ml-3 text-[#607089]"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-6 w-6" />
                    ) : (
                      <Eye className="h-6 w-6" />
                    )}
                  </button>
                </div>

                {errors.confirmPassword ? (
                  <p className="mt-2 text-sm text-red-500">
                    {errors.confirmPassword}
                  </p>
                ) : null}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-[22px] bg-[#020b34] px-6 py-4 text-xl font-semibold text-white transition hover:bg-[#0a143f] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isSubmitting ? "Resetting..." : "Reset Password"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ResetPassword;