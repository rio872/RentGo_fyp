import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../utils/api";
import { getStoredUser, setAuthSession } from "../utils/auth";
import API_BASE_URL from "../config/apiConfig";

const PROFILE_IMAGE_UPLOAD_ENDPOINT = "/upload-profile-image";
const PROFILE_UPDATE_ENDPOINT = "/update-profile";
const PROFILE_IMAGE_FIELD_CANDIDATES = ["image", "profileImage", "avatar", "file"];

const getProfileImageValue = (userData = {}) =>
  userData.profileImage ||
  userData.profileImageUrl ||
  userData.avatar ||
  userData.avatarUrl ||
  userData.image ||
  userData.imageUrl ||
  "";

const toAbsoluteImageUrl = (imagePath = "") => {
  if (!imagePath) return "";
  if (/^https?:\/\//i.test(imagePath) || imagePath.startsWith("data:")) {
    return imagePath;
  }

  return `${API_BASE_URL}${imagePath.startsWith("/") ? imagePath : `/${imagePath}`}`;
};

const uploadProfileImageWithFallbacks = async ({
  endpoint,
  userId,
  file,
  extraFields = {},
}) => {
  let lastError = null;

  for (const fieldName of PROFILE_IMAGE_FIELD_CANDIDATES) {
    try {
      const formData = new FormData();
      formData.append("id", userId);

      Object.entries(extraFields).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          formData.append(key, value);
        }
      });

      formData.append(fieldName, file);

      const response = await api.post(endpoint, formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      return response;
    } catch (error) {
      lastError = error;

      const message =
        error.response?.data?.message ||
        error.response?.data?.error ||
        error.message ||
        "";

      if (!/unexpected field/i.test(message)) {
        throw error;
      }
    }
  }

  throw lastError;
};

function Profile() {
  const [mydata, setData] = useState({
    name: "",
    email: "",
    mobile: "",
    profileImage: "",
  });

  const [id, setId] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewImage, setPreviewImage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const storedUser = getStoredUser();
    const storedId = storedUser?.id || storedUser?.user_id || "";

    if (storedId) {
      setId(storedId);

      api
        .get("/get-profile", {
          params: { id: storedId },
        })
        .then((response) => {
          const userData = response.data;

          if (userData) {
            const resolvedImage = toAbsoluteImageUrl(getProfileImageValue(userData));

            setData({
              name: userData.name || "",
              email: userData.email || "",
              mobile: userData.mobile || "",
              profileImage: resolvedImage,
            });

            setPreviewImage(resolvedImage);

            setAuthSession({
              accessToken: localStorage.getItem("accessToken"),
              user: {
                ...storedUser,
                ...userData,
                id: storedId,
                profileImage: resolvedImage,
              },
            });
          }
        })
        .catch((error) => {
          console.error("Error fetching profile data", error);
        });
    }
  }, []);

  useEffect(() => {
    if (!selectedFile) return undefined;

    const objectUrl = URL.createObjectURL(selectedFile);
    setPreviewImage(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [selectedFile]);

  const onChange = (event) => {
    setData((prevData) => ({
      ...prevData,
      [event.target.name]: event.target.value,
    }));
    setSuccessMessage("");
    setErrorMessage("");
  };

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    setSelectedFile(file || null);
    setSuccessMessage("");
    setErrorMessage("");
  };

  const submitValue = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setSuccessMessage("");
    setErrorMessage("");

    const data = {
      id: id,
      name: mydata.name,
      email: mydata.email,
      mobile: mydata.mobile,
    };

    try {
      const response = await api.post(PROFILE_UPDATE_ENDPOINT, data);

      if (response.data.flag === "1") {
        let nextProfileImage = mydata.profileImage;
        let uploadFailedMessage = "";

        if (selectedFile) {
          try {
            const uploadResponse = await uploadProfileImageWithFallbacks({
              endpoint: PROFILE_IMAGE_UPLOAD_ENDPOINT,
              userId: id,
              file: selectedFile,
            });

            nextProfileImage = toAbsoluteImageUrl(
              getProfileImageValue(uploadResponse.data) ||
                getProfileImageValue(uploadResponse.data?.user) ||
                mydata.profileImage
            );
          } catch (uploadError) {
            console.error("Profile image upload failed:", uploadError);

            if (uploadError.response?.status === 404) {
              try {
                const fallbackUploadResponse = await uploadProfileImageWithFallbacks({
                  endpoint: PROFILE_UPDATE_ENDPOINT,
                  userId: id,
                  file: selectedFile,
                  extraFields: {
                    name: mydata.name,
                    email: mydata.email,
                    mobile: mydata.mobile,
                  },
                });

                nextProfileImage = toAbsoluteImageUrl(
                  getProfileImageValue(fallbackUploadResponse.data) ||
                    getProfileImageValue(fallbackUploadResponse.data?.user) ||
                    mydata.profileImage
                );
              } catch (fallbackError) {
                console.error("Fallback profile image upload failed:", fallbackError);

                const fallbackMessage =
                  fallbackError.response?.data?.message ||
                  fallbackError.response?.data?.error ||
                  fallbackError.message;

                uploadFailedMessage = `Profile details updated, but image upload failed. Checked both ${PROFILE_IMAGE_UPLOAD_ENDPOINT} and ${PROFILE_UPDATE_ENDPOINT}${
                  fallbackMessage ? `: ${fallbackMessage}` : "."
                }`;
              }
            } else {
              const backendMessage =
                uploadError.response?.data?.message ||
                uploadError.response?.data?.error ||
                uploadError.message;

              uploadFailedMessage = `Profile details updated, but image upload failed${
                backendMessage ? `: ${backendMessage}` : "."
              }`;
            }
          }
        }

        const updatedUser = {
          ...(getStoredUser() || {}),
          id,
          user_id: id,
          name: mydata.name,
          email: mydata.email,
          mobile: mydata.mobile,
          profileImage: nextProfileImage,
        };

        setAuthSession({
          accessToken: localStorage.getItem("accessToken"),
          user: updatedUser,
        });

        setData((prevData) => ({
          ...prevData,
          profileImage: nextProfileImage,
        }));

        setPreviewImage(nextProfileImage);
        setSelectedFile(null);
        setSuccessMessage(response.data.message || "Profile updated successfully.");

        if (uploadFailedMessage) {
          setErrorMessage(uploadFailedMessage);
        }
      } else {
        setErrorMessage(response.data.message || "Unable to update profile.");
      }
    } catch (error) {
      console.error("There was an error!", error);
      setErrorMessage(
        error.response?.data?.message || "Something went wrong while updating your profile."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const displayedImage = previewImage || mydata.profileImage;

  const defaultAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(
    mydata.name || "User"
  )}&background=D6B48A&color=5C3B28&size=160`;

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

            <h1 className="text-3xl font-bold text-[#6f4e37]">My Profile</h1>
            <p className="mt-2 text-sm font-medium tracking-wide text-[#b27b52]">
              RENT • RIDE • GO!
            </p>
          </div>

          <form onSubmit={submitValue} className="space-y-6 px-6 py-8 sm:px-8">
            <div className="flex flex-col items-center">
              <div className="relative">
                <div className="absolute inset-0 rounded-full bg-[#f2d2a8] blur-xl opacity-40" />
                <img
                  src={displayedImage || defaultAvatar}
                  alt={mydata.name || "Profile"}
                  onError={(event) => {
                    event.currentTarget.src = defaultAvatar;
                  }}
                  className="relative h-28 w-28 rounded-full border-4 border-[#f4e2cd] object-cover shadow-md"
                />
              </div>

              <label className="mt-5 mb-2 block text-sm font-semibold text-[#6f4e37]">
                Profile Image
              </label>

              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="w-full rounded-2xl border border-[#e6d1bb] bg-[#fffdf9] px-4 py-3 text-sm text-[#6f4e37] file:mr-4 file:rounded-xl file:border-0 file:bg-[#ecd4b6] file:px-4 file:py-2 file:font-medium file:text-[#6f4e37] hover:file:bg-[#e3c39f] focus:outline-none"
              />
            </div>

            {successMessage && (
              <div className="rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
                {successMessage}
              </div>
            )}

            {errorMessage && (
              <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {errorMessage}
              </div>
            )}

            <div className="grid gap-5">
              <div>
                <label className="mb-2 block text-sm font-semibold text-[#6f4e37]">
                  Full Name
                </label>
                <input
                  type="text"
                  name="name"
                  placeholder="Enter your name"
                  onChange={onChange}
                  value={mydata.name}
                  className="w-full rounded-2xl border border-[#e6d1bb] bg-[#fffdf9] px-4 py-3 text-[#4b3425] outline-none transition focus:border-[#c78d5f] focus:ring-4 focus:ring-[#f2dfc7]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-[#6f4e37]">
                  Email Address
                </label>
                <input
                  type="email"
                  name="email"
                  placeholder="Enter your email"
                  onChange={onChange}
                  value={mydata.email}
                  className="w-full rounded-2xl border border-[#e6d1bb] bg-[#fffdf9] px-4 py-3 text-[#4b3425] outline-none transition focus:border-[#c78d5f] focus:ring-4 focus:ring-[#f2dfc7]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-[#6f4e37]">
                  Mobile Number
                </label>
                <input
                  type="tel"
                  name="mobile"
                  placeholder="Enter your mobile number"
                  onChange={onChange}
                  value={mydata.mobile}
                  className="w-full rounded-2xl border border-[#e6d1bb] bg-[#fffdf9] px-4 py-3 text-[#4b3425] outline-none transition focus:border-[#c78d5f] focus:ring-4 focus:ring-[#f2dfc7]"
                />
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-2xl bg-gradient-to-r from-[#7a5235] via-[#9c6a44] to-[#b98355] px-5 py-3 font-semibold text-white shadow-lg transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isSubmitting ? "Saving..." : "Update Profile"}
              </button>

              <Link
                to="/ChangePassword"
                className="block w-full rounded-2xl border border-[#e2c9ad] bg-[#f8ebdc] px-5 py-3 text-center font-semibold text-[#6f4e37] transition hover:bg-[#f1dfc8]"
              >
                Change Password
              </Link>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export default Profile;