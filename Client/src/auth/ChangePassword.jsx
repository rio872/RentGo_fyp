import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import api from "../utils/api";
import {
  clearAuthSession,
  getAccessToken,
  getStoredUser,
  setAuthSession,
} from "../utils/auth";

function ChangePassword() {
  const [formData, setFormData] = useState({
    oldPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  const [userInfo, setUserInfo] = useState({
    id: "",
    name: "",
    email: "",
  });

  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [showPasswords, setShowPasswords] = useState({
    oldPassword: false,
    newPassword: false,
    confirmPassword: false,
  });

  const navigate = useNavigate();

  useEffect(() => {
    const storedUser = getStoredUser();
    const storedId = storedUser?.id || storedUser?.user_id || "";

    if (!storedUser || !storedId) {
      navigate("/login", { replace: true });
      return;
    }

    setUserInfo({
      id: storedId,
      name: storedUser.name || "",
      email: storedUser.email || "",
    });

    const syncAccessToken = async () => {
      if (getAccessToken()) return;

      try {
        const refreshResponse = await api.post("/auth/refresh");
        const nextAccessToken =
          refreshResponse.data?.accessToken ||
          refreshResponse.data?.token ||
          refreshResponse.data?.data?.accessToken ||
          "";

        if (nextAccessToken) {
          setAuthSession({
            accessToken: nextAccessToken,
            user: storedUser,
          });
        }
      } catch (error) {
        setServerError("Your session expired. Please log in again.");
        navigate("/login", { replace: true });
      }
    };

    syncAccessToken();
  }, [navigate]);

  const onChange = (event) => {
    const { name, value } = event.target;

    setFormData((prevData) => ({
      ...prevData,
      [name]: value,
    }));

    setErrors((prevErrors) => ({
      ...prevErrors,
      [name]: "",
    }));

    setServerError("");
    setSuccessMessage("");
  };

  const togglePasswordVisibility = (fieldName) => {
    setShowPasswords((prevData) => ({
      ...prevData,
      [fieldName]: !prevData[fieldName],
    }));
  };

  const validateForm = () => {
    const nextErrors = {};

    if (!formData.oldPassword) {
      nextErrors.oldPassword = "Old password is required";
    }

    if (!formData.newPassword) {
      nextErrors.newPassword = "New password is required";
    } else if (formData.newPassword.length < 6) {
      nextErrors.newPassword = "New password must be at least 6 characters";
    } else if (formData.newPassword === formData.oldPassword) {
      nextErrors.newPassword =
        "New password must be different from old password";
    }

    if (!formData.confirmPassword) {
      nextErrors.confirmPassword = "Please confirm your new password";
    } else if (formData.confirmPassword !== formData.newPassword) {
      nextErrors.confirmPassword = "Passwords do not match";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const submitValue = async (event) => {
    event.preventDefault();

    if (!validateForm()) return;

    setIsSubmitting(true);
    setServerError("");
    setSuccessMessage("");

    const data = {
      id: userInfo.id,
      opass: formData.oldPassword,
      npass: formData.newPassword,
      cpass: formData.confirmPassword,
    };

    try {
      const response = await api.post("/change-password", data);

      if (response.data.flag === "1") {
        setSuccessMessage(
          response.data.message || "Password changed successfully."
        );

        setFormData({
          oldPassword: "",
          newPassword: "",
          confirmPassword: "",
        });

        setTimeout(() => {
          clearAuthSession();
          sessionStorage.clear();
          navigate("/login", { replace: true });
        }, 1200);

        return;
      }

      setServerError(response.data.message || "Unable to change password.");
    } catch (error) {
      const statusCode = error.response?.status;
      const backendMessage =
        error.response?.data?.message || error.response?.data?.error;

      if (statusCode === 401) {
        setServerError(
          backendMessage || "Your session expired. Please log in again."
        );

        setTimeout(() => {
          navigate("/login", { replace: true });
        }, 1500);
      } else {
        setServerError(
          backendMessage || "Something went wrong. Please try again."
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderPasswordField = (fieldName, placeholder, label) => (
    <div className="space-y-2">
      <label className="block text-sm font-semibold text-[#6f4e37]">
        {label}
      </label>

      <div className="relative">
        <input
          type={showPasswords[fieldName] ? "text" : "password"}
          name={fieldName}
          placeholder={placeholder}
          value={formData[fieldName]}
          onChange={onChange}
          className={`w-full rounded-2xl border bg-[#fffdf9] px-4 py-3 pr-12 text-[#4b3425] outline-none transition ${
            errors[fieldName]
              ? "border-red-400 focus:ring-4 focus:ring-red-100"
              : "border-[#e6d1bb] focus:border-[#c78d5f] focus:ring-4 focus:ring-[#f2dfc7]"
          }`}
        />

        <button
          type="button"
          onClick={() => togglePasswordVisibility(fieldName)}
          className="absolute inset-y-0 right-0 flex items-center pr-4 text-[#7a5235]"
        >
          {showPasswords[fieldName] ? (
            <EyeOff className="h-5 w-5" />
          ) : (
            <Eye className="h-5 w-5" />
          )}
        </button>
      </div>

      {errors[fieldName] && (
        <small className="text-red-500">{errors[fieldName]}</small>
      )}
    </div>
  );

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-b from-[#fbf4ea] via-[#f7ead7] to-[#fffaf4] px-4 py-10">
      <div className="absolute left-[-80px] top-16 h-56 w-56 rounded-full bg-[#f0cf9f] opacity-30 blur-3xl" />
      <div className="absolute bottom-10 right-[-60px] h-64 w-64 rounded-full bg-[#ddb184] opacity-25 blur-3xl" />

      <div className="relative mx-auto w-full max-w-xl">
        <div className="overflow-hidden rounded-[32px] border border-[#ead9c7] bg-white/75 shadow-[0_20px_60px_rgba(111,78,55,0.16)] backdrop-blur-md">
          <div className="bg-gradient-to-r from-[#f3dfc4] via-[#f7ead8] to-[#f3dfc4] px-8 py-8 text-center">
            <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-[24px] bg-[#fff8ef] shadow-lg">
              <span className="text-2xl font-extrabold tracking-wide text-[#7a5235]">
                R
              </span>
            </div>

            <h1 className="text-3xl font-bold text-[#6f4e37]">
              Change Password
            </h1>
            <p className="mt-2 text-sm font-medium tracking-wide text-[#b27b52]">
              Update your account password securely
            </p>
          </div>

          <form onSubmit={submitValue} className="space-y-6 px-6 py-8 sm:px-8">
            {serverError && (
              <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                {serverError}
              </div>
            )}

            {successMessage && (
              <div className="rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
                {successMessage}
              </div>
            )}

            {renderPasswordField(
              "oldPassword",
              "Enter old password",
              "Old Password"
            )}

            {renderPasswordField(
              "newPassword",
              "Enter new password",
              "New Password"
            )}

            {renderPasswordField(
              "confirmPassword",
              "Enter confirm password",
              "Confirm Password"
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-2xl bg-gradient-to-r from-[#7a5235] via-[#9c6a44] to-[#b98355] px-5 py-3 font-semibold text-white shadow-lg transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {isSubmitting ? "Updating..." : "Change Password"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default ChangePassword;