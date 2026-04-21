import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Car,
  Clock3,
  CreditCard,
  Heart,
  Key,
  LogOut,
  Receipt,
  Settings2,
  ShieldCheck,
  Sparkles,
  User,
  Wrench,
} from "lucide-react";
import api from "../utils/api";
import { fetchMyFavorites } from "../utils/favorites";
import { getStoredUser } from "../utils/auth";
import logout from "../utils/logout";

const parseAmount = (value) => {
  if (value === null || value === undefined || value === "") return 0;

  if (typeof value === "object" && "$numberDecimal" in value) {
    return Number(value.$numberDecimal) || 0;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const normalizeArray = (payload) => (Array.isArray(payload) ? payload : []);

const toTitleCase = (value = "") =>
  String(value)
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());

const formatCurrency = (amount) =>
  `NPR ${parseAmount(amount).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;

const formatDate = (value, options = {}) => {
  if (!value) return "Not available";

  const parsedDate = new Date(value);

  if (Number.isNaN(parsedDate.getTime())) {
    return "Not available";
  }

  return parsedDate.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    ...options,
  });
};

const resolvePurpose = (booking = {}) => {
  const purposeValue = String(
    booking.purpose ||
      booking.mode ||
      booking.booking_type ||
      booking.type ||
      booking.category ||
      "",
  ).toLowerCase();

  if (purposeValue.includes("rent")) return "rent";
  if (
    purposeValue.includes("buy") ||
    purposeValue.includes("sale") ||
    purposeValue.includes("purchase")
  ) {
    return "buy";
  }

  const startDate = booking.booking_start_date
    ? new Date(booking.booking_start_date)
    : null;
  const endDate = booking.booking_end_date
    ? new Date(booking.booking_end_date)
    : null;

  if (
    startDate &&
    endDate &&
    !Number.isNaN(startDate.getTime()) &&
    !Number.isNaN(endDate.getTime()) &&
    endDate.getTime() > startDate.getTime()
  ) {
    return "rent";
  }

  return "buy";
};

const getStatusClasses = (status = "") => {
  const normalized = String(status).toLowerCase();

  if (
    ["success", "paid", "completed", "confirmed", "active"].some((value) =>
      normalized.includes(value)
    )
  ) {
    return "bg-emerald-100 text-emerald-700";
  }

  if (
    ["pending", "processing", "review"].some((value) =>
      normalized.includes(value)
    )
  ) {
    return "bg-amber-100 text-amber-700";
  }

  if (
    ["failed", "cancelled", "canceled", "rejected"].some((value) =>
      normalized.includes(value)
    )
  ) {
    return "bg-rose-100 text-rose-700";
  }

  return "bg-[#efe4d6] text-[#7a5a40]";
};

function Dashboard() {
  const navigate = useNavigate();
  const [dashboardData, setDashboardData] = useState({
    bookings: [],
    payments: [],
    serviceBookings: [],
    favorites: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const storedUser = getStoredUser();
  const userId = storedUser?.id || storedUser?.user_id || "";
  const userName = toTitleCase(storedUser?.name || "User");

  useEffect(() => {
    let isMounted = true;

    const loadDashboard = async () => {
      if (!userId) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");

      const requests = await Promise.allSettled([
        api.get("/api/bookings/uid/booking", { params: { user_id: userId } }),
        api.get("/payments/userID", { params: { user_id: userId } }),
        api.get(`/api/bookings/ViewServiceBookings/user/${userId}`),
        fetchMyFavorites(),
      ]);

      if (!isMounted) return;

      const bookings =
        requests[0].status === "fulfilled"
          ? normalizeArray(requests[0].value.data).map((booking) => ({
              ...booking,
              total_price: parseAmount(booking.total_price),
              paid_price: parseAmount(booking.paid_price),
              purpose: resolvePurpose(booking),
            }))
          : [];

      const payments =
        requests[1].status === "fulfilled"
          ? normalizeArray(requests[1].value.data).map((payment) => ({
              ...payment,
              amount: parseAmount(payment.amount),
            }))
          : [];

      const serviceBookings =
        requests[2].status === "fulfilled"
          ? normalizeArray(requests[2].value.data)
          : [];

      const favorites =
        requests[3].status === "fulfilled"
          ? normalizeArray(requests[3].value)
          : [];

      const hasAnySuccess = requests.some(
        (request) => request.status === "fulfilled"
      );

      if (!hasAnySuccess) {
        setError("We could not load your dashboard right now.");
      }

      setDashboardData({
        bookings,
        payments,
        serviceBookings,
        favorites,
      });
      setLoading(false);
    };

    loadDashboard();

    return () => {
      isMounted = false;
    };
  }, [userId]);

  const stats = useMemo(() => {
    const bookings = dashboardData.bookings;
    const payments = dashboardData.payments;
    const serviceBookings = dashboardData.serviceBookings;
    const favorites = dashboardData.favorites;

    const boughtCars = bookings.filter((booking) => booking.purpose === "buy");
    const rentedCars = bookings.filter((booking) => booking.purpose === "rent");

    const totalPaidFromPayments = payments
      .filter((payment) =>
        ["success", "paid", "completed"].includes(
          String(payment.payment_status || payment.status || "").toLowerCase()
        )
      )
      .reduce((sum, payment) => sum + parseAmount(payment.amount), 0);

    const totalPaidFromBookings = bookings.reduce(
      (sum, booking) => sum + parseAmount(booking.paid_price),
      0
    );

    const totalPaid =
      totalPaidFromPayments > 0 ? totalPaidFromPayments : totalPaidFromBookings;

    const totalDue = bookings.reduce((sum, booking) => {
      const due =
        parseAmount(booking.total_price) - parseAmount(booking.paid_price);
      return sum + (due > 0 ? due : 0);
    }, 0);

    const activeRentals = rentedCars.filter((booking) =>
      ["pending", "confirmed", "active"].some((status) =>
        String(booking.booking_status || "").toLowerCase().includes(status)
      )
    ).length;

    const fullyPaidBookings = bookings.filter((booking) => {
      const totalPrice = parseAmount(booking.total_price);
      const paidPrice = parseAmount(booking.paid_price);
      return totalPrice > 0 && paidPrice >= totalPrice;
    }).length;

    const servicePending = serviceBookings.filter((booking) =>
      String(booking.status || "").toLowerCase().includes("pending")
    ).length;

    const favoriteBreakdown = favorites.reduce(
      (accumulator, favorite) => {
        if (favorite.category === "rent") {
          accumulator.rent += 1;
        } else {
          accumulator.buy += 1;
        }

        return accumulator;
      },
      { buy: 0, rent: 0 }
    );

    const paymentMethodMap = payments.reduce((accumulator, payment) => {
      const label = payment.payment_method || "Unknown";
      accumulator[label] = (accumulator[label] || 0) + 1;
      return accumulator;
    }, {});

    const preferredPaymentMethod =
      Object.entries(paymentMethodMap).sort((a, b) => b[1] - a[1])[0]?.[0] ||
      "Not enough data";

    const recentActivity = [...bookings]
      .sort((first, second) => {
        const secondTime = new Date(
          second.booking_start_date || second.createdAt || 0
        ).getTime();
        const firstTime = new Date(
          first.booking_start_date || first.createdAt || 0
        ).getTime();
        return secondTime - firstTime;
      })
      .slice(0, 4);

    const upcomingRental = rentedCars
      .filter((booking) => {
        const startDate = new Date(booking.booking_start_date || 0);
        return (
          !Number.isNaN(startDate.getTime()) &&
          startDate.getTime() >= Date.now()
        );
      })
      .sort(
        (first, second) =>
          new Date(first.booking_start_date).getTime() -
          new Date(second.booking_start_date).getTime()
      )[0];

    return {
      totalPaid,
      totalDue,
      totalBookings: bookings.length,
      boughtCars: boughtCars.length,
      rentedCars: rentedCars.length,
      activeRentals,
      fullyPaidBookings,
      servicePending,
      serviceBookings: serviceBookings.length,
      favorites: favorites.length,
      favoriteBreakdown,
      preferredPaymentMethod,
      recentActivity,
      upcomingRental,
    };
  }, [dashboardData]);

  const handleLogout = async () => {
    await logout({ navigate, redirectTo: "/login" });
  };

  const primaryCards = [
    {
      label: "Payments Done",
      value: formatCurrency(stats.totalPaid),
      icon: CreditCard,
      accent: "from-[#1f9d74] to-[#42b883]",
      helper: `${stats.fullyPaidBookings} bookings fully paid`,
    },
    {
      label: "Cars Bought",
      value: stats.boughtCars,
      icon: Car,
      accent: "from-[#4c8bf5] to-[#2d6cdf]",
      helper: `${stats.totalBookings} total bookings tracked`,
    },
    {
      label: "Cars Rented",
      value: stats.rentedCars,
      icon: Receipt,
      accent: "from-[#f2a541] to-[#f08c00]",
      helper: `${stats.activeRentals} active or upcoming rentals`,
    },
    {
      label: "Pending Balance",
      value: formatCurrency(stats.totalDue),
      icon: ShieldCheck,
      accent: "from-[#d977c8] to-[#e056b5]",
      helper: "Outstanding amount across your bookings",
    },
  ];

  const highlightCards = [
    {
      title: "Saved Garage",
      value: `${stats.favorites} favorites`,
      note: `${stats.favoriteBreakdown.buy} buy picks and ${stats.favoriteBreakdown.rent} rent picks`,
      link: "/favorites",
      icon: Heart,
    },
    {
      title: "Service Desk",
      value: `${stats.serviceBookings} requests`,
      note: `${stats.servicePending} waiting for confirmation`,
      link: "/ViewServiceBookings",
      icon: Wrench,
    },
    {
      title: "Preferred Payment",
      value: stats.preferredPaymentMethod,
      note: "Most used method from your payment history",
      link: "/Profile",
      icon: Sparkles,
    },
  ];

  if (loading) {
    return (
      <div className="min-h-screen bg-[linear-gradient(180deg,#f7eddc_0%,#f4e2c9_100%)] px-4 py-10 text-[#6d4c2f]">
        <div className="mx-auto flex min-h-[70vh] max-w-6xl items-center justify-center">
          <div className="flex items-center gap-3 rounded-full border border-[#e6d2b6] bg-white/70 px-6 py-3 shadow-sm">
            <div className="h-3 w-3 animate-pulse rounded-full bg-[#d18b1f]" />
            <span className="text-sm font-medium text-[#6d4c2f]">
              Loading RENTGO dashboard...
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#fbf4e7_0%,#f7e8cf_45%,#fdfaf5_100%)] px-4 py-8">
      <div className="mx-auto max-w-6xl space-y-8">
        <section className="overflow-hidden rounded-[34px] border border-[#ead8bc] bg-[linear-gradient(135deg,#fff8ef_0%,#f7e8cf_48%,#f3dcc0_100%)] shadow-[0_24px_60px_rgba(161,117,72,0.18)]">
          <div className="grid gap-8 px-6 py-8 md:px-8 lg:grid-cols-[1.3fr_0.7fr]">
            <div className="space-y-5">
              <div className="space-y-3">
                <h1 className="max-w-2xl text-4xl font-black tracking-tight text-[#7a3d12] md:text-5xl">
                  {userName}, your complete garage snapshot is here.
                </h1>
                <p className="max-w-2xl text-base leading-7 text-[#6e5b48]">
                  See how much payment is done, how many cars you bought, how
                  many you rented, and the personal activity that matters most
                  to your account.
                </p>
              </div>
            </div>

            <div className="rounded-[28px] border border-[#ead9c2] bg-white/55 p-5 shadow-sm">
              <p className="text-sm font-semibold uppercase tracking-[0.25em] text-[#9c7c5a]">
                Next Focus
              </p>
              <div className="mt-4 rounded-3xl bg-[linear-gradient(135deg,#ecd3af_0%,#e8c69b_45%,#d9ab73_100%)] p-5">
                <h2 className="text-xl font-bold text-[#4b2e1e]">
                  {stats.upcomingRental
                    ? "Upcoming rental plan"
                    : "Account momentum"}
                </h2>
                <p className="mt-3 text-sm leading-6 text-[#5f4633]">
                  {stats.upcomingRental
                    ? `Your next rental starts on ${formatDate(
                        stats.upcomingRental.booking_start_date
                      )}. Keep your payment and service records ready for a smooth ride.`
                    : `You have ${stats.totalBookings} booking records, ${stats.favorites} favorites, and ${stats.serviceBookings} service requests connected to this account.`}
                </p>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <Link
                  to="/favorites"
                  className="rounded-2xl border border-[#e4ceb0] bg-[#fff9f1] px-4 py-3 text-sm font-medium text-[#6e4b2b] transition hover:border-[#d6b48a] hover:bg-[#fff4e3]"
                >
                  Open Favorites
                </Link>
                <Link
                  to="/ViewServiceBookings"
                  className="rounded-2xl border border-[#e4ceb0] bg-[#fff9f1] px-4 py-3 text-sm font-medium text-[#6e4b2b] transition hover:border-[#d6b48a] hover:bg-[#fff4e3]"
                >
                  Service Updates
                </Link>
              </div>
            </div>
          </div>
        </section>

        {error ? (
          <div className="rounded-3xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {primaryCards.map((card) => {
            const Icon = card.icon;

            return (
              <div
                key={card.label}
                className="overflow-hidden rounded-[28px] border border-[#ecdcc7] bg-white/95 shadow-[0_16px_35px_rgba(179,140,98,0.16)]"
              >
                <div className={`h-2 bg-gradient-to-r ${card.accent}`} />
                <div className="space-y-4 p-5">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold uppercase tracking-[0.22em] text-[#8d7258]">
                      {card.label}
                    </p>
                    <div
                      className={`rounded-2xl bg-gradient-to-br p-3 text-white ${card.accent}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                  </div>
                  <h2 className="text-3xl font-black text-[#3f2a1e]">
                    {card.value}
                  </h2>
                  <p className="text-sm leading-6 text-[#76624f]">
                    {card.helper}
                  </p>
                </div>
              </div>
            );
          })}
        </section>

        <section className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-[30px] border border-[#ecdcc7] bg-white/95 p-6 shadow-[0_18px_40px_rgba(179,140,98,0.14)]">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[#9a7f63]">
                  Recent Activity
                </p>
                <h2 className="mt-2 text-2xl font-black text-[#3f2a1e]">
                  Your latest booking journey
                </h2>
              </div>
              <Clock3 className="h-8 w-8 text-[#cfb08f]" />
            </div>

            <div className="mt-6 space-y-4">
              {stats.recentActivity.length > 0 ? (
                stats.recentActivity.map((booking) => (
                  <div
                    key={booking.booking_id || booking._id || booking.transaction_id}
                    className="rounded-3xl border border-[#f0e4d4] bg-[#fffaf4] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[#3f2a1e]">
                          {booking.purpose === "rent"
                            ? "Rental booking"
                            : "Purchase booking"}
                        </p>
                        <p className="mt-1 text-sm text-[#8a7057]">
                          Booking ID: {booking.booking_id || "Not available"}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${getStatusClasses(
                          booking.booking_status || booking.payment_status
                        )}`}
                      >
                        {booking.booking_status ||
                          booking.payment_status ||
                          "Status pending"}
                      </span>
                    </div>

                    <div className="mt-4">
                      {booking.carDetails?.make || booking.carDetails?.model ? (
                        <div className="mb-3 rounded-2xl bg-white px-4 py-3">
                          <p className="text-xs uppercase tracking-[0.2em] text-[#b39a83]">
                            Car Details
                          </p>
                          <p className="mt-1 text-sm font-semibold text-[#3f2a1e]">
                            {[
                              booking.carDetails?.year,
                              booking.carDetails?.make,
                              booking.carDetails?.model,
                            ]
                              .filter(Boolean)
                              .join(" ")}
                          </p>
                          <p className="mt-1 text-sm text-[#8a7057]">
                            {[
                              booking.carDetails?.carType,
                              booking.carDetails?.fuelType,
                              booking.carDetails?.transmission,
                            ]
                              .filter(Boolean)
                              .join(" • ")}
                          </p>
                          {booking.carDetails?.location ? (
                            <p className="mt-1 text-sm text-[#8a7057]">
                              Location: {booking.carDetails.location}
                            </p>
                          ) : null}
                        </div>
                      ) : null}

                      <div className="grid gap-3 md:grid-cols-3">
                        <div className="rounded-2xl bg-white px-4 py-3">
                          <p className="text-xs uppercase tracking-[0.2em] text-[#b39a83]">
                            Paid
                          </p>
                          <p className="mt-1 text-sm font-semibold text-[#3f2a1e]">
                            {formatCurrency(booking.paid_price)}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-white px-4 py-3">
                          <p className="text-xs uppercase tracking-[0.2em] text-[#b39a83]">
                            Total
                          </p>
                          <p className="mt-1 text-sm font-semibold text-[#3f2a1e]">
                            {formatCurrency(booking.total_price)}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-white px-4 py-3">
                          <p className="text-xs uppercase tracking-[0.2em] text-[#b39a83]">
                            Start Date
                          </p>
                          <p className="mt-1 text-sm font-semibold text-[#3f2a1e]">
                            {formatDate(booking.booking_start_date)}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-3xl border border-dashed border-[#e7d7c2] bg-[#fffaf4] px-5 py-8 text-center text-[#8a7057]">
                  No booking activity yet. Once you buy or rent a car, your
                  updates will appear here.
                </div>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-[30px] border border-[#ecdcc7] bg-white/95 p-6 shadow-[0_18px_40px_rgba(179,140,98,0.14)]">
              <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[#9a7f63]">
                User Highlights
              </p>
              <div className="mt-5 space-y-4">
                {highlightCards.map((card) => {
                  const Icon = card.icon;

                  return (
                    <Link
                      key={card.title}
                      to={card.link}
                      className="flex items-start justify-between rounded-3xl border border-[#f0e4d4] bg-[#fffaf4] p-4 transition hover:border-[#e0c6a4] hover:bg-white"
                    >
                      <div className="flex gap-4">
                        <div className="rounded-2xl bg-[#7a3d12] p-3 text-white">
                          <Icon className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-[#3f2a1e]">
                            {card.title}
                          </p>
                          <p className="mt-1 text-lg font-black text-[#3f2a1e]">
                            {card.value}
                          </p>
                          <p className="mt-1 text-sm leading-6 text-[#8a7057]">
                            {card.note}
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="mt-1 h-5 w-5 text-[#c6ab8d]" />
                    </Link>
                  );
                })}
              </div>
            </div>

            <div className="rounded-[30px] border border-[#ecdcc7] bg-white/95 p-6 shadow-[0_18px_40px_rgba(179,140,98,0.14)]">
              <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[#9a7f63]">
                Quick Actions
              </p>
              <div className="mt-5 grid gap-3">
                <Link
                  to="/Profile"
                  className="flex items-center justify-between rounded-2xl bg-[#7a3d12] px-4 py-4 text-white transition hover:bg-[#8d4c1b]"
                >
                  <span className="flex items-center gap-3">
                    <User className="h-5 w-5" />
                    Your Profile
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </Link>

                <Link
                  to="/ChangePassword"
                  className="flex items-center justify-between rounded-2xl bg-[#f7efe4] px-4 py-4 text-[#3f2a1e] transition hover:bg-[#f1e3d1]"
                >
                  <span className="flex items-center gap-3">
                    <Key className="h-5 w-5" />
                    Change Password
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </Link>

                <Link
                  to="/settings"
                  className="flex items-center justify-between rounded-2xl bg-[#f7efe4] px-4 py-4 text-[#3f2a1e] transition hover:bg-[#f1e3d1]"
                >
                  <span className="flex items-center gap-3">
                    <Settings2 className="h-5 w-5" />
                    Settings
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </Link>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center justify-between rounded-2xl bg-rose-50 px-4 py-4 text-rose-700 transition hover:bg-rose-100"
                >
                  <span className="flex items-center gap-3">
                    <LogOut className="h-5 w-5" />
                    Logout
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

export default Dashboard;