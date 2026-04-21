import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, BadgeCheck, Languages, Star, UserCheck } from "lucide-react";
import { toast } from "react-toastify";
import api from "../utils/api";
import {
  getStoredRentCheckout,
  setStoredRentCheckout,
} from "../utils/rentCheckout";

function formatLanguages(languages = []) {
  return languages.filter(Boolean).join(", ");
}

export default function DriverSelection() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [drivers, setDrivers] = useState([]);
  const [selectedDriverId, setSelectedDriverId] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const rentCheckout = useMemo(() => getStoredRentCheckout(), []);

  useEffect(() => {
    if (
      !rentCheckout ||
      String(rentCheckout.listingId || "") !== String(id) ||
      rentCheckout.driverOption !== "with_driver"
    ) {
      navigate(`/rent-car/${id}`, { replace: true });
      return;
    }

    let mounted = true;

    const loadDrivers = async () => {
      try {
        setLoading(true);
        const response = await api.get("/api/drivers");
        const nextDrivers = response.data?.drivers || [];

        if (!mounted) {
          return;
        }

        setDrivers(nextDrivers);

        const storedDriverId =
          rentCheckout.selectedDriver?.driverId ||
          rentCheckout.selectedDriver?._id ||
          "";

        if (storedDriverId) {
          setSelectedDriverId(String(storedDriverId));
        }

        setError("");
      } catch (loadError) {
        if (mounted) {
          setError(
            loadError.response?.data?.message ||
              "Unable to fetch available drivers right now.",
          );
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    loadDrivers();

    return () => {
      mounted = false;
    };
  }, [id, navigate, rentCheckout]);

  const handleConfirmDriver = () => {
    const selectedDriver = drivers.find(
      (driver) => String(driver._id) === String(selectedDriverId),
    );

    if (!selectedDriver) {
      toast.error("Please select one driver to continue.");
      return;
    }

    setSubmitting(true);

    setStoredRentCheckout({
      ...rentCheckout,
      driverOption: "with_driver",
      driverRequired: true,
      selectedDriver: {
        driverId: selectedDriver._id,
        name: selectedDriver.name,
        age: selectedDriver.age,
        experience: selectedDriver.experience,
        language: selectedDriver.language || [],
        rating: selectedDriver.rating,
        extraCharge: Number(selectedDriver.extraCharge || 0),
        availabilityStatus: selectedDriver.availabilityStatus,
        photoUrl: selectedDriver.photoUrl || "",
      },
      selectedDriverName: selectedDriver.name,
      extraDriverCharge: Number(selectedDriver.extraCharge || 0),
    });

    toast.success(`${selectedDriver.name} selected for your rental.`);
    navigate(`/payment/${id}`);
  };

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#f8fafc_0%,#eef2ff_100%)] px-4 py-10">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 flex flex-col gap-4 rounded-[28px] border border-white/70 bg-white/90 p-6 shadow-[0_30px_80px_rgba(15,23,42,0.08)] backdrop-blur md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.3em] text-slate-500">
              Driver Selection
            </p>
            <h1 className="mt-2 text-3xl font-bold text-slate-900">
              Choose your driver for this rental
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Pick one of our 5 available professional drivers and continue to checkout.
            </p>
          </div>

          <Link
            to={`/rent-car/${id}`}
            className="inline-flex items-center gap-2 self-start rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to rental
          </Link>
        </div>

        {loading ? (
          <div className="rounded-[28px] bg-white p-12 text-center shadow-lg">
            <p className="text-slate-600">Loading available drivers...</p>
          </div>
        ) : error ? (
          <div className="rounded-[28px] border border-red-200 bg-red-50 p-8 text-center text-red-600 shadow-lg">
            <p>{error}</p>
          </div>
        ) : drivers.length === 0 ? (
          <div className="rounded-[28px] bg-white p-12 text-center shadow-lg">
            <p className="text-slate-800">No drivers are available right now.</p>
            <p className="mt-2 text-sm text-slate-500">
              You can still continue the rental without a driver.
            </p>
            <button
              type="button"
              onClick={() => navigate(`/rent-car/${id}`)}
              className="mt-6 rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              Back to rent page
            </button>
          </div>
        ) : (
          <>
            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {drivers.map((driver) => {
                const isSelected =
                  String(driver._id) === String(selectedDriverId);

                return (
                  <button
                    key={driver._id}
                    type="button"
                    onClick={() => setSelectedDriverId(String(driver._id))}
                    className={`group rounded-[28px] border p-5 text-left transition duration-200 ${
                      isSelected
                        ? "border-emerald-400 bg-emerald-50 shadow-[0_20px_45px_rgba(16,185,129,0.18)]"
                        : "border-slate-200 bg-white shadow-[0_18px_40px_rgba(15,23,42,0.06)] hover:-translate-y-1 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-start gap-4">
                      <img
                        src={driver.photoUrl}
                        alt={driver.name}
                        className="h-20 w-20 rounded-2xl object-cover"
                      />
                      <div className="flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h2 className="text-lg font-semibold text-slate-900">
                              {driver.name}
                            </h2>
                            <p className="mt-1 text-sm text-slate-500">
                              {driver.age} years old
                            </p>
                          </div>
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              driver.availabilityStatus === "available"
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-red-100 text-red-700"
                            }`}
                          >
                            {driver.availabilityStatus}
                          </span>
                        </div>

                        <div className="mt-4 grid gap-3 text-sm text-slate-600">
                          <div className="flex items-center gap-2">
                            <UserCheck className="h-4 w-4 text-slate-400" />
                            {driver.experience} years experience
                          </div>
                          <div className="flex items-center gap-2">
                            <Languages className="h-4 w-4 text-slate-400" />
                            {formatLanguages(driver.language)}
                          </div>
                          <div className="flex items-center gap-2">
                            <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                            {Number(driver.rating || 0).toFixed(1)} rating
                          </div>
                          <div className="flex items-center gap-2">
                            <BadgeCheck className="h-4 w-4 text-slate-400" />
                            Extra charge: NPR {Number(driver.extraCharge || 0).toLocaleString()}
                          </div>
                        </div>
                      </div>
                    </div>

                    {driver.bio ? (
                      <p className="mt-4 text-sm leading-6 text-slate-600">
                        {driver.bio}
                      </p>
                    ) : null}

                    <div className="mt-5 flex items-center justify-between">
                      <span className="text-sm font-medium text-slate-500">
                        Select this driver
                      </span>
                      <span
                        className={`h-5 w-5 rounded-full border-2 ${
                          isSelected
                            ? "border-emerald-500 bg-emerald-500"
                            : "border-slate-300 bg-white"
                        }`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-8 rounded-[28px] border border-slate-200 bg-white p-6 shadow-[0_20px_60px_rgba(15,23,42,0.06)]">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="text-sm text-slate-500">Selected driver</p>
                  <p className="mt-1 text-xl font-semibold text-slate-900">
                    {drivers.find((driver) => String(driver._id) === String(selectedDriverId))
                      ?.name || "No driver selected"}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleConfirmDriver}
                  disabled={!selectedDriverId || submitting}
                  className="rounded-full bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? "Saving selection..." : "Confirm Driver and Continue"}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
